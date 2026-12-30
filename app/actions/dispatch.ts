"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertWarehouseAccess, requireAppUser } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import { toDecimal } from "@/lib/decimal";
import { getUploadFile, validateImageUpload } from "@/lib/image-uploads";
import { resolveQuantityEntry, type ResolvedQuantityEntry } from "@/lib/quantity-entry";
import {
  applyStockChanges,
  deltasForQuantityOut,
  lockWarehouse,
  quantityToStoredLine,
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

export async function createDispatchAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireAppUser();
  const requireAllFields = user.role !== "SUPER_ADMIN";
  const parsed = dispatchSchemaFor(requireAllFields).safeParse({
    warehouseId: formData.get("warehouseId"),
    wheatType: formData.get("wheatType"),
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
    return { errors: parsed.error.flatten().fieldErrors };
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
      errors: {
        [`released${released.field === "unit" ? "Unit" : released.field === "quantity" ? "Quantity" : released.field === "bagWeightKg" ? "BagWeightKg" : "Bags"}`]:
          [released.message],
      },
    };
  }

  const vehicles: Array<
    Omit<DispatchVehicleInput, "quantity" | "bagWeightKg" | "bags"> & {
      quantity: ResolvedQuantityEntry;
    }
  > = [];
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
      return { errors: { vehicles: [quantity.message] } };
    }
    if (vehicle.licenceExpiry && vehicle.licenceExpiry < todayInKarachi()) {
      return { errors: { vehicles: [`Vehicle ${index + 1} licence has expired.`] } };
    }
    vehicleKgTotal += quantity.kg;
    vehicles.push({ ...vehicle, quantity });
  }

  if (vehicleKgTotal !== released.kg) {
    return {
      errors: {
        vehicles: [
          `Vehicle quantities must add up to the released quantity of ${released.kg.toFixed(3)} kg.`,
        ],
      },
    };
  }

  try {
    assertWarehouseAccess(user, parsed.data.warehouseId);
  } catch {
    return { message: "You do not have access to this warehouse." };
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
        if (requireAllFields) {
          return { message: `Vehicle ${index + 1} ${item.label} is required.` };
        }
        continue;
      }
      const error = await validateImageUpload(file, `Vehicle ${index + 1} ${item.label}`);
      if (error) {
        return { message: error };
      }
      vehicleImages.push({ vehicleIndex: index, file, kind: item.kind });
    }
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
      const warehouse = await lockWarehouse(tx, parsed.data.warehouseId);

      if (!warehouse.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      if (!warehouse.setupCompletedAt) {
        throw new Error("Complete warehouse setup before recording Stock Out.");
      }

      const deltas = await deltasForQuantityOut(tx, {
        warehouseId: warehouse.id,
        wheatType: parsed.data.wheatType,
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
          wheatType: parsed.data.wheatType,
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
          destinationPlace: parsed.data.destinationPlace,
          destinationProvince: parsed.data.destinationProvince,
          destinationDistrict: parsed.data.destinationDistrict,
          destinationAddress: parsed.data.destinationAddress,
          receiverName: parsed.data.receiverName,
          receiverPhone: parsed.data.receiverPhone,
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
            wheatType: parsed.data.wheatType,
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

  revalidatePath("/stock-out");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  redirect(`/stock-out/${dispatchId}`);
}
