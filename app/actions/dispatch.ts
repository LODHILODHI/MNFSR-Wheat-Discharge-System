"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertWarehouseAccess, requireAppUser, requireSuperAdmin } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import { toDecimal } from "@/lib/decimal";
import { getUploadFile, validateImageUpload } from "@/lib/image-uploads";
import { prisma } from "@/lib/prisma";
import { resolveQuantityEntry, type ResolvedQuantityEntry } from "@/lib/quantity-entry";
import {
  applyStockChanges,
  deltasForQuantityOut,
  lockWarehouse,
  quantityToStoredLine,
  reverseSourceStock,
  runStockTransaction,
} from "@/lib/stock";
import { saveErrorMessage } from "@/lib/save-error";
import { saveUploads } from "@/lib/uploads";
import { dispatchSchemaFor, type DispatchVehicleInput } from "@/lib/validations/dispatch";
import { type StockFormState } from "@/lib/validations/stock";

const REQUIRED_IMAGES = [
  { field: "cnicImage", kind: "CNIC" as const, label: "Driver CNIC image" },
  { field: "licenceImage", kind: "LICENCE" as const, label: "Driver licence image" },
  { field: "vehicleFront", kind: "VEHICLE_FRONT" as const, label: "Vehicle front photo" },
  { field: "vehicleBack", kind: "VEHICLE_BACK" as const, label: "Vehicle back photo" },
  { field: "vehicleLeft", kind: "VEHICLE_LEFT" as const, label: "Vehicle left photo" },
  { field: "vehicleRight", kind: "VEHICLE_RIGHT" as const, label: "Vehicle right photo" },
];

function karachiStamp(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .replaceAll("-", "");
}

function vehicleQuantityBlank(vehicle: {
  quantityUnit: string;
  quantity?: string;
  bagWeightKg?: string;
  bags?: string;
}) {
  if (vehicle.quantityUnit === "BAGS") {
    return !(vehicle.bagWeightKg ?? "").trim() && !(vehicle.bags ?? "").trim();
  }
  return !(vehicle.quantity ?? "").trim();
}

function parseVehicles(formData: FormData) {
  const raw = formData.get("vehicles");
  if (typeof raw !== "string" || !raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

type DispatchVehicleDraft = Omit<DispatchVehicleInput, "quantity" | "bagWeightKg" | "bags"> & {
  quantity: ResolvedQuantityEntry;
};

async function readDispatchForm(
  formData: FormData,
  requireAllFields: boolean,
  options?: { allowExpiredLicence?: boolean; requirePhotos?: boolean },
): Promise<
  | { error: StockFormState }
  | {
      data: {
        warehouseId: string;
        wheatType: "LOCAL" | "IMPORTED";
        dispatchDate: string;
        destinationPlace: string;
        destinationProvince: string;
        destinationDistrict: string;
        destinationAddress: string;
        receiverName: string;
        receiverPhone: string;
      };
      released: ResolvedQuantityEntry;
      vehicles: DispatchVehicleDraft[];
      vehicleImages: Array<{
        vehicleIndex: number;
        file: File;
        kind: (typeof REQUIRED_IMAGES)[number]["kind"];
      }>;
    }
> {
  const parsed = dispatchSchemaFor(requireAllFields).safeParse({
    warehouseId: formData.get("warehouseId"),
    wheatType: formData.get("wheatType"),
    dispatchDate: formData.get("dispatchDate"),
    destinationPlace: formData.get("destinationPlace"),
    destinationProvince: formData.get("destinationProvince"),
    destinationDistrict: formData.get("destinationDistrict"),
    destinationAddress: formData.get("destinationAddress"),
    receiverName: formData.get("receiverName"),
    receiverPhone: formData.get("receiverPhone"),
    releasedUnit: formData.get("releasedUnit"),
    releasedQuantity: formData.get("releasedQuantity") || undefined,
    releasedBagWeightKg: formData.get("releasedBagWeightKg") || undefined,
    releasedBags: formData.get("releasedBags") || undefined,
    vehicles: parseVehicles(formData),
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { error: { errors: parsed.error.flatten().fieldErrors } };
  }

  const released = resolveQuantityEntry(
    {
      unit: parsed.data.releasedUnit,
      quantity: parsed.data.releasedQuantity ?? "",
      bagWeightKg: parsed.data.releasedBagWeightKg ?? "",
      bags: parsed.data.releasedBags ?? "",
    },
    { label: "Released quantity" },
  );
  if (!released.ok) {
    return {
      error: {
        errors: {
          [`released${released.field === "unit" ? "Unit" : released.field === "quantity" ? "Quantity" : released.field === "bagWeightKg" ? "BagWeightKg" : "Bags"}`]:
            [released.message],
        },
      },
    };
  }

  const vehicles: DispatchVehicleDraft[] = [];
  let vehicleKgTotal = 0;
  const parsedVehicles =
    !requireAllFields &&
    parsed.data.vehicles.length === 1 &&
    vehicleQuantityBlank(parsed.data.vehicles[0])
      ? [
          {
            ...parsed.data.vehicles[0],
            quantityUnit: parsed.data.releasedUnit,
            quantity: parsed.data.releasedQuantity,
            bagWeightKg: parsed.data.releasedBagWeightKg,
            bags: parsed.data.releasedBags,
          },
        ]
      : parsed.data.vehicles;

  for (const [index, vehicle] of parsedVehicles.entries()) {
    const quantity = resolveQuantityEntry(
      {
        unit: vehicle.quantityUnit,
        quantity: vehicle.quantity ?? "",
        bagWeightKg: vehicle.bagWeightKg ?? "",
        bags: vehicle.bags ?? "",
      },
      { label: `Vehicle ${index + 1} quantity` },
    );
    if (!quantity.ok) {
      return { error: { errors: { vehicles: [quantity.message] } } };
    }
    if (
      !options?.allowExpiredLicence &&
      vehicle.licenceExpiry &&
      vehicle.licenceExpiry < todayInKarachi()
    ) {
      return { error: { errors: { vehicles: [`Vehicle ${index + 1} licence has expired.`] } } };
    }
    vehicleKgTotal += quantity.kg;
    vehicles.push({ ...vehicle, quantity });
  }

  if (vehicleKgTotal !== released.kg) {
    return {
      error: {
        errors: {
          vehicles: [
            `Vehicle quantities must add up to the released quantity of ${released.kg.toFixed(3)} kg.`,
          ],
        },
      },
    };
  }

  if (parsed.data.dispatchDate > todayInKarachi()) {
    return { error: { errors: { dispatchDate: ["Stock Out date cannot be in the future."] } } };
  }

  const vehicleImages: Array<{
    vehicleIndex: number;
    file: File;
    kind: (typeof REQUIRED_IMAGES)[number]["kind"];
  }> = [];

  for (const [index] of vehicles.entries()) {
    for (const item of REQUIRED_IMAGES) {
      const file = getUploadFile(formData, `vehicle-${index}-${item.field}`);
      if (!file) {
        if (options?.requirePhotos ?? requireAllFields) {
          return { error: { message: `Vehicle ${index + 1} ${item.label} is required.` } };
        }
        continue;
      }
      const error = await validateImageUpload(file, `Vehicle ${index + 1} ${item.label}`);
      if (error) {
        return { error: { message: error } };
      }
      vehicleImages.push({ vehicleIndex: index, file, kind: item.kind });
    }
  }

  return {
    data: {
      warehouseId: parsed.data.warehouseId,
      wheatType: parsed.data.wheatType,
      dispatchDate: parsed.data.dispatchDate,
      destinationPlace: parsed.data.destinationPlace,
      destinationProvince: parsed.data.destinationProvince,
      destinationDistrict: parsed.data.destinationDistrict,
      destinationAddress: parsed.data.destinationAddress,
      receiverName: parsed.data.receiverName,
      receiverPhone: parsed.data.receiverPhone,
    },
    released,
    vehicles,
    vehicleImages,
  };
}

function revalidateDispatchPaths(dispatchId?: string, warehouseIds: string[] = []) {
  revalidatePath("/stock-out");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  revalidatePath("/province");
  revalidatePath("/reports");
  for (const warehouseId of warehouseIds) {
    revalidatePath(`/warehouses/${warehouseId}`);
    revalidatePath(`/warehouses/${warehouseId}/stock`);
  }
  if (dispatchId) {
    revalidatePath(`/stock-out/${dispatchId}`);
    revalidatePath(`/stock-out/${dispatchId}/gate-pass`);
    revalidatePath(`/province/${dispatchId}`);
  }
}

export async function createDispatchAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireAppUser();
  const requireAllFields = user.role !== "SUPER_ADMIN";
  const prepared = await readDispatchForm(formData, requireAllFields);
  if ("error" in prepared) {
    return prepared.error;
  }

  const { data, released, vehicles, vehicleImages } = prepared;

  try {
    assertWarehouseAccess(user, data.warehouseId);
  } catch {
    return { message: "You do not have access to this warehouse." };
  }

  const releasedKg = toDecimal(released.kg);
  const storedLine = quantityToStoredLine({
    kg: releasedKg,
    unit: released.unit,
    bagWeightKg: released.bagWeightKg,
    bags: released.bags,
  });
  const firstVehicle = vehicles[0];

  let dispatchId = "";

  try {
    const saved: Array<{
      vehicleIndex: number;
      storedPath: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      kind: (typeof REQUIRED_IMAGES)[number]["kind"];
    }> = [];
    for (const image of vehicleImages) {
      const [stored] = await saveUploads([image.file], "dispatch");
      saved.push({ ...stored, vehicleIndex: image.vehicleIndex, kind: image.kind });
    }

    dispatchId = await runStockTransaction(async (tx) => {
      const warehouse = await lockWarehouse(tx, data.warehouseId);

      if (!warehouse.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      if (!warehouse.setupCompletedAt) {
        throw new Error("Complete warehouse setup before recording Stock Out.");
      }

      const deltas = await deltasForQuantityOut(tx, {
        warehouseId: warehouse.id,
        wheatType: data.wheatType,
        quantityKg: releasedKg,
      });

      const stamp = karachiStamp();
      const todayCount = await tx.dispatch.count({
        where: {
          warehouseId: warehouse.id,
          challanNumber: { startsWith: `GP-${warehouse.code}-${stamp}-` },
        },
      });
      const challanNumber = `GP-${warehouse.code}-${stamp}-${String(todayCount + 1).padStart(4, "0")}`;

      const dispatch = await tx.dispatch.create({
        data: {
          warehouseId: warehouse.id,
          wheatType: data.wheatType,
          dispatchDate: dateOnlyUtc(data.dispatchDate),
          challanNumber,
          requestedKg: releasedKg,
          releasedKg,
          differenceKg: toDecimal(0),
          requestedUnit: released.unit,
          releasedUnit: released.unit,
          requestedBagWeightKg: released.bagWeightKg,
          requestedBags: released.bags,
          releasedBagWeightKg: released.bagWeightKg,
          releasedBags: released.bags,
          destinationPlace: data.destinationPlace,
          destinationProvince: data.destinationProvince,
          destinationDistrict: data.destinationDistrict,
          destinationAddress: data.destinationAddress,
          receiverName: data.receiverName,
          receiverPhone: data.receiverPhone,
          vehicleRegistration: firstVehicle.vehicleRegistration,
          vehicleType: firstVehicle.vehicleType,
          transporter: firstVehicle.transporter,
          driverName: firstVehicle.driverName,
          driverCnic: firstVehicle.driverCnic,
          driverPhone: firstVehicle.driverPhone,
          licenceNumber: firstVehicle.licenceNumber,
          licenceExpiry: firstVehicle.licenceExpiry ? dateOnlyUtc(firstVehicle.licenceExpiry) : null,
          plateVisibleConfirmed: firstVehicle.plateVisibleConfirmed === "yes",
          totalBags: storedLine.numberOfBags,
          createdById: user.id,
          lines: {
            create: [
              {
                bagWeightKg: storedLine.bagWeightKg,
                numberOfBags: storedLine.numberOfBags,
                totalKg: storedLine.totalKg,
              },
            ],
          },
          vehicles: {
            create: vehicles.map((vehicle, index) => ({
              sortOrder: index + 1,
              quantityKg: toDecimal(vehicle.quantity.kg),
              quantityUnit: vehicle.quantity.unit,
              bagWeightKg: vehicle.quantity.bagWeightKg,
              bags: vehicle.quantity.bags,
              vehicleRegistration: vehicle.vehicleRegistration,
              vehicleType: vehicle.vehicleType,
              transporter: vehicle.transporter,
              driverName: vehicle.driverName,
              driverCnic: vehicle.driverCnic,
              driverPhone: vehicle.driverPhone,
              licenceNumber: vehicle.licenceNumber,
              licenceExpiry: vehicle.licenceExpiry ? dateOnlyUtc(vehicle.licenceExpiry) : null,
              plateVisibleConfirmed: vehicle.plateVisibleConfirmed === "yes",
            })),
          },
        },
        include: { vehicles: { orderBy: { sortOrder: "asc" } } },
      });

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "DISPATCH",
        sourceId: dispatch.id,
        deltas,
      });

      await tx.attachment.createMany({
        data: saved.map((file) => ({
          entityType: "DISPATCH_VEHICLE" as const,
          entityId: dispatch.vehicles[file.vehicleIndex].id,
          kind: file.kind,
          storedPath: file.storedPath,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          uploadedById: user.id,
        })),
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entityType: "dispatch",
          entityId: dispatch.id,
          newValues: {
            challanNumber,
            warehouseId: warehouse.id,
            wheatType: data.wheatType,
            dispatchDate: data.dispatchDate,
            releasedKg: releasedKg.toFixed(3),
            releasedUnit: released.unit,
            vehicleCount: vehicles.length,
          },
        },
      });

      return dispatch.id;
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Stock Out could not be saved."),
    };
  }

  revalidateDispatchPaths(dispatchId, [data.warehouseId]);
  redirect(`/stock-out/${dispatchId}`);
}

async function lockWarehouses(
  tx: Parameters<typeof lockWarehouse>[0],
  warehouseIds: string[],
) {
  const unique = [...new Set(warehouseIds)].sort();
  const locked = [];
  for (const warehouseId of unique) {
    locked.push(await lockWarehouse(tx, warehouseId));
  }
  return locked;
}

export async function updateDispatchAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireSuperAdmin();
  const dispatchId = String(formData.get("dispatchId") ?? "");
  if (!dispatchId) {
    return { message: "Stock Out record is missing." };
  }

  const existing = await prisma.dispatch.findUnique({
    where: { id: dispatchId },
    include: {
      vehicles: { orderBy: { sortOrder: "asc" } },
      receipt: { select: { id: true } },
    },
  });

  if (!existing || existing.status !== "ACTIVE") {
    return { message: "This Stock Out cannot be edited." };
  }

  const prepared = await readDispatchForm(formData, false, {
    allowExpiredLicence: true,
    requirePhotos: false,
  });
  if ("error" in prepared) {
    return prepared.error;
  }

  const { data, released, vehicles, vehicleImages } = prepared;
  const releasedKg = toDecimal(released.kg);
  const storedLine = quantityToStoredLine({
    kg: releasedKg,
    unit: released.unit,
    bagWeightKg: released.bagWeightKg,
    bags: released.bags,
  });
  const firstVehicle = vehicles[0];
  const stockChanged =
    existing.warehouseId !== data.warehouseId ||
    existing.wheatType !== data.wheatType ||
    existing.destinationProvince !== data.destinationProvince ||
    !toDecimal(existing.releasedKg).equals(releasedKg) ||
    existing.vehicles.length !== vehicles.length ||
    existing.vehicles.some((vehicle, index) => {
      const next = vehicles[index];
      return (
        !next ||
        !toDecimal(vehicle.quantityKg).equals(toDecimal(next.quantity.kg)) ||
        vehicle.vehicleRegistration !== next.vehicleRegistration
      );
    });

  try {
    const saved: Array<{
      vehicleIndex: number;
      storedPath: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      kind: (typeof REQUIRED_IMAGES)[number]["kind"];
    }> = [];
    for (const image of vehicleImages) {
      const [stored] = await saveUploads([image.file], "dispatch");
      saved.push({ ...stored, vehicleIndex: image.vehicleIndex, kind: image.kind });
    }

    const previousAttachments = await prisma.attachment.findMany({
      where: {
        entityType: "DISPATCH_VEHICLE",
        entityId: { in: existing.vehicles.map((vehicle) => vehicle.id) },
      },
    });

    await runStockTransaction(async (tx) => {
      await lockWarehouses(tx, [existing.warehouseId, data.warehouseId]);
      const warehouse = await tx.warehouse.findUnique({ where: { id: data.warehouseId } });
      if (!warehouse?.isActive) {
        throw new Error("This warehouse is inactive.");
      }
      if (!warehouse.setupCompletedAt) {
        throw new Error("Complete warehouse setup before recording Stock Out.");
      }

      await reverseSourceStock(tx, {
        warehouseId: existing.warehouseId,
        userId: user.id,
        sourceType: "DISPATCH",
        sourceId: existing.id,
      });

      const deltas = await deltasForQuantityOut(tx, {
        warehouseId: warehouse.id,
        wheatType: data.wheatType,
        quantityKg: releasedKg,
      });

      if (existing.receipt && stockChanged) {
        await tx.dispatchReceipt.delete({ where: { id: existing.receipt.id } });
      }

      await tx.dispatchLine.deleteMany({ where: { dispatchId: existing.id } });

      const keepVehicles = existing.vehicles.length === vehicles.length;
      if (!keepVehicles) {
        if (existing.receipt && !stockChanged) {
          await tx.dispatchReceipt.delete({ where: { id: existing.receipt.id } });
        }
        await tx.dispatchVehicle.deleteMany({ where: { dispatchId: existing.id } });
      }

      const header = {
        warehouseId: warehouse.id,
        wheatType: data.wheatType,
        dispatchDate: dateOnlyUtc(data.dispatchDate),
        requestedKg: releasedKg,
        releasedKg,
        differenceKg: toDecimal(0),
        requestedUnit: released.unit,
        releasedUnit: released.unit,
        requestedBagWeightKg: released.bagWeightKg,
        requestedBags: released.bags,
        releasedBagWeightKg: released.bagWeightKg,
        releasedBags: released.bags,
        destinationPlace: data.destinationPlace,
        destinationProvince: data.destinationProvince,
        destinationDistrict: data.destinationDistrict,
        destinationAddress: data.destinationAddress,
        receiverName: data.receiverName,
        receiverPhone: data.receiverPhone,
        vehicleRegistration: firstVehicle.vehicleRegistration,
        vehicleType: firstVehicle.vehicleType,
        transporter: firstVehicle.transporter,
        driverName: firstVehicle.driverName,
        driverCnic: firstVehicle.driverCnic,
        driverPhone: firstVehicle.driverPhone,
        licenceNumber: firstVehicle.licenceNumber,
        licenceExpiry: firstVehicle.licenceExpiry ? dateOnlyUtc(firstVehicle.licenceExpiry) : null,
        plateVisibleConfirmed: firstVehicle.plateVisibleConfirmed === "yes",
        totalBags: storedLine.numberOfBags,
        lines: {
          create: [
            {
              bagWeightKg: storedLine.bagWeightKg,
              numberOfBags: storedLine.numberOfBags,
              totalKg: storedLine.totalKg,
            },
          ],
        },
      };

      const updated = keepVehicles
        ? await tx.dispatch.update({
            where: { id: existing.id },
            data: header,
            include: { vehicles: { orderBy: { sortOrder: "asc" } } },
          })
        : await tx.dispatch.update({
            where: { id: existing.id },
            data: {
              ...header,
              vehicles: {
                create: vehicles.map((vehicle, index) => ({
                  sortOrder: index + 1,
                  quantityKg: toDecimal(vehicle.quantity.kg),
                  quantityUnit: vehicle.quantity.unit,
                  bagWeightKg: vehicle.quantity.bagWeightKg,
                  bags: vehicle.quantity.bags,
                  vehicleRegistration: vehicle.vehicleRegistration,
                  vehicleType: vehicle.vehicleType,
                  transporter: vehicle.transporter,
                  driverName: vehicle.driverName,
                  driverCnic: vehicle.driverCnic,
                  driverPhone: vehicle.driverPhone,
                  licenceNumber: vehicle.licenceNumber,
                  licenceExpiry: vehicle.licenceExpiry ? dateOnlyUtc(vehicle.licenceExpiry) : null,
                  plateVisibleConfirmed: vehicle.plateVisibleConfirmed === "yes",
                })),
              },
            },
            include: { vehicles: { orderBy: { sortOrder: "asc" } } },
          });

      if (keepVehicles) {
        for (const [index, vehicle] of vehicles.entries()) {
          const current = existing.vehicles[index];
          await tx.dispatchVehicle.update({
            where: { id: current.id },
            data: {
              sortOrder: index + 1,
              quantityKg: toDecimal(vehicle.quantity.kg),
              quantityUnit: vehicle.quantity.unit,
              bagWeightKg: vehicle.quantity.bagWeightKg,
              bags: vehicle.quantity.bags,
              vehicleRegistration: vehicle.vehicleRegistration,
              vehicleType: vehicle.vehicleType,
              transporter: vehicle.transporter,
              driverName: vehicle.driverName,
              driverCnic: vehicle.driverCnic,
              driverPhone: vehicle.driverPhone,
              licenceNumber: vehicle.licenceNumber,
              licenceExpiry: vehicle.licenceExpiry ? dateOnlyUtc(vehicle.licenceExpiry) : null,
              plateVisibleConfirmed: vehicle.plateVisibleConfirmed === "yes",
            },
          });
        }
      }

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "DISPATCH",
        sourceId: updated.id,
        deltas,
      });

      if (keepVehicles) {
        for (const file of saved) {
          const vehicleId = existing.vehicles[file.vehicleIndex]?.id;
          if (!vehicleId) continue;
          await tx.attachment.deleteMany({
            where: {
              entityType: "DISPATCH_VEHICLE",
              entityId: vehicleId,
              kind: file.kind,
            },
          });
        }
        if (saved.length > 0) {
          await tx.attachment.createMany({
            data: saved.map((file) => ({
              entityType: "DISPATCH_VEHICLE" as const,
              entityId: existing.vehicles[file.vehicleIndex].id,
              kind: file.kind,
              storedPath: file.storedPath,
              originalName: file.originalName,
              mimeType: file.mimeType,
              sizeBytes: file.sizeBytes,
              uploadedById: user.id,
            })),
          });
        }
      } else {
        const reused = previousAttachments.flatMap((file) => {
          const oldIndex = existing.vehicles.findIndex((vehicle) => vehicle.id === file.entityId);
          const nextVehicle = updated.vehicles[oldIndex];
          const replaced = saved.some(
            (item) => item.vehicleIndex === oldIndex && item.kind === file.kind,
          );
          if (!nextVehicle || replaced || oldIndex < 0) {
            return [];
          }
          return [
            {
              entityType: "DISPATCH_VEHICLE" as const,
              entityId: nextVehicle.id,
              kind: file.kind,
              storedPath: file.storedPath,
              originalName: file.originalName,
              mimeType: file.mimeType,
              sizeBytes: file.sizeBytes,
              uploadedById: file.uploadedById,
            },
          ];
        });

        await tx.attachment.deleteMany({
          where: {
            entityType: "DISPATCH_VEHICLE",
            entityId: { in: existing.vehicles.map((vehicle) => vehicle.id) },
          },
        });

        const createdFiles = [
          ...reused,
          ...saved.map((file) => ({
            entityType: "DISPATCH_VEHICLE" as const,
            entityId: updated.vehicles[file.vehicleIndex].id,
            kind: file.kind,
            storedPath: file.storedPath,
            originalName: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            uploadedById: user.id,
          })),
        ];

        if (createdFiles.length > 0) {
          await tx.attachment.createMany({ data: createdFiles });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entityType: "dispatch",
          entityId: updated.id,
          oldValues: {
            warehouseId: existing.warehouseId,
            wheatType: existing.wheatType,
            releasedKg: existing.releasedKg.toFixed(3),
          },
          newValues: {
            warehouseId: warehouse.id,
            wheatType: data.wheatType,
            dispatchDate: data.dispatchDate,
            releasedKg: releasedKg.toFixed(3),
            receiptCleared: Boolean(existing.receipt && stockChanged),
          },
        },
      });
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Stock Out could not be updated."),
    };
  }

  revalidateDispatchPaths(dispatchId, [existing.warehouseId, data.warehouseId]);
  redirect(`/stock-out/${dispatchId}`);
}

export async function deleteDispatchAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireSuperAdmin();
  const dispatchId = String(formData.get("dispatchId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!dispatchId) {
    return { message: "Stock Out record is missing." };
  }

  const existing = await prisma.dispatch.findUnique({
    where: { id: dispatchId },
    include: { receipt: { select: { id: true } } },
  });

  if (!existing || existing.status !== "ACTIVE") {
    return { message: "This Stock Out cannot be deleted." };
  }

  try {
    await runStockTransaction(async (tx) => {
      await lockWarehouse(tx, existing.warehouseId);
      await reverseSourceStock(tx, {
        warehouseId: existing.warehouseId,
        userId: user.id,
        sourceType: "DISPATCH",
        sourceId: existing.id,
      });

      if (existing.receipt) {
        await tx.dispatchReceipt.delete({ where: { id: existing.receipt.id } });
      }

      await tx.dispatch.update({
        where: { id: existing.id },
        data: {
          status: "VOIDED",
          voidedById: user.id,
          voidedAt: new Date(),
          voidReason: reason || "Deleted by Super Admin",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "VOID",
          entityType: "dispatch",
          entityId: existing.id,
          newValues: { status: "VOIDED", reason: reason || "Deleted by Super Admin" },
        },
      });
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Stock Out could not be deleted."),
    };
  }

  revalidateDispatchPaths(dispatchId, [existing.warehouseId]);
  redirect("/stock-out");
}
