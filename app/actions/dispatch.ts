"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertWarehouseAccess, requireAppUser } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import { toDecimal } from "@/lib/decimal";
import { getUploadFile, validateImageUpload } from "@/lib/image-uploads";
import { resolveQuantityEntry } from "@/lib/quantity-entry";
import {
  applyStockChanges,
  deltasForQuantityOut,
  lockWarehouse,
  quantityToStoredLine,
  runStockTransaction,
} from "@/lib/stock";
import { saveErrorMessage } from "@/lib/save-error";
import { saveUploads } from "@/lib/uploads";
import { dispatchSchema } from "@/lib/validations/dispatch";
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

export async function createDispatchAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireAppUser();
  const parsed = dispatchSchema.safeParse({
    warehouseId: formData.get("warehouseId"),
    wheatType: formData.get("wheatType"),
    requestedUnit: formData.get("requestedUnit"),
    requestedQuantity: formData.get("requestedQuantity") || undefined,
    requestedBagWeightKg: formData.get("requestedBagWeightKg") || undefined,
    requestedBags: formData.get("requestedBags") || undefined,
    requestReference: formData.get("requestReference") || undefined,
    requestDate: formData.get("requestDate") || undefined,
    overReleaseRemark: formData.get("overReleaseRemark") || undefined,
    destinationPlace: formData.get("destinationPlace"),
    destinationProvince: formData.get("destinationProvince"),
    destinationDistrict: formData.get("destinationDistrict"),
    destinationAddress: formData.get("destinationAddress"),
    receiverName: formData.get("receiverName"),
    receiverPhone: formData.get("receiverPhone"),
    vehicleRegistration: formData.get("vehicleRegistration"),
    vehicleType: formData.get("vehicleType"),
    transporter: formData.get("transporter"),
    driverName: formData.get("driverName"),
    driverCnic: formData.get("driverCnic"),
    driverPhone: formData.get("driverPhone"),
    licenceNumber: formData.get("licenceNumber"),
    licenceExpiry: formData.get("licenceExpiry"),
    plateVisibleConfirmed: formData.get("plateVisibleConfirmed"),
    releasedUnit: formData.get("releasedUnit"),
    releasedQuantity: formData.get("releasedQuantity") || undefined,
    releasedBagWeightKg: formData.get("releasedBagWeightKg") || undefined,
    releasedBags: formData.get("releasedBags") || undefined,
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const requested = resolveQuantityEntry(
    {
      unit: parsed.data.requestedUnit,
      quantity: parsed.data.requestedQuantity ?? "",
      bagWeightKg: parsed.data.requestedBagWeightKg ?? "",
      bags: parsed.data.requestedBags ?? "",
    },
    { label: "Requested quantity" },
  );
  if (!requested.ok) {
    return { errors: { [`requested${requested.field === "unit" ? "Unit" : requested.field === "quantity" ? "Quantity" : requested.field === "bagWeightKg" ? "BagWeightKg" : "Bags"}`]: [requested.message] } };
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
    return { errors: { [`released${released.field === "unit" ? "Unit" : released.field === "quantity" ? "Quantity" : released.field === "bagWeightKg" ? "BagWeightKg" : "Bags"}`]: [released.message] } };
  }

  if (released.kg > requested.kg && !parsed.data.overReleaseRemark) {
    return {
      errors: {
        overReleaseRemark: ["Add a remark when released quantity is more than requested."],
      },
    };
  }

  if (parsed.data.licenceExpiry < todayInKarachi()) {
    return { errors: { licenceExpiry: ["Expired licences cannot be used."] } };
  }

  try {
    assertWarehouseAccess(user, parsed.data.warehouseId);
  } catch {
    return { message: "You do not have access to this warehouse." };
  }

  const images: Array<{ file: File; kind: (typeof REQUIRED_IMAGES)[number]["kind"] }> = [];
  for (const item of REQUIRED_IMAGES) {
    const file = getUploadFile(formData, item.field);
    const error = await validateImageUpload(file, item.label);
    if (error || !file) {
      return { message: error ?? `${item.label} is required.` };
    }
    images.push({ file, kind: item.kind });
  }

  const releasedKg = toDecimal(released.kg);
  const requestedKg = toDecimal(requested.kg);
  const differenceKg = releasedKg.sub(requestedKg).toDecimalPlaces(3);
  const storedLine = quantityToStoredLine({
    kg: releasedKg,
    unit: released.unit,
    bagWeightKg: released.bagWeightKg,
    bags: released.bags,
  });
  const totalBags = storedLine.numberOfBags;

  let dispatchId = "";

  try {
    const saved: Array<{
      storedPath: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      kind: (typeof REQUIRED_IMAGES)[number]["kind"];
    }> = [];
    for (const image of images) {
      const [stored] = await saveUploads([image.file], "dispatch");
      saved.push({ ...stored, kind: image.kind });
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
          requestedKg,
          releasedKg,
          differenceKg,
          requestedUnit: requested.unit,
          releasedUnit: released.unit,
          requestedBagWeightKg: requested.bagWeightKg,
          requestedBags: requested.bags,
          releasedBagWeightKg: released.bagWeightKg,
          releasedBags: released.bags,
          requestReference: parsed.data.requestReference,
          requestDate: parsed.data.requestDate
            ? dateOnlyUtc(parsed.data.requestDate)
            : undefined,
          overReleaseRemark: parsed.data.overReleaseRemark,
          destinationPlace: parsed.data.destinationPlace,
          destinationProvince: parsed.data.destinationProvince,
          destinationDistrict: parsed.data.destinationDistrict,
          destinationAddress: parsed.data.destinationAddress,
          receiverName: parsed.data.receiverName,
          receiverPhone: parsed.data.receiverPhone,
          vehicleRegistration: parsed.data.vehicleRegistration,
          vehicleType: parsed.data.vehicleType,
          transporter: parsed.data.transporter,
          driverName: parsed.data.driverName,
          driverCnic: parsed.data.driverCnic,
          driverPhone: parsed.data.driverPhone,
          licenceNumber: parsed.data.licenceNumber,
          licenceExpiry: dateOnlyUtc(parsed.data.licenceExpiry),
          plateVisibleConfirmed: true,
          totalBags,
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
        },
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
          entityType: "DISPATCH" as const,
          entityId: dispatch.id,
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
            requestedKg: requestedKg.toFixed(3),
            releasedKg: releasedKg.toFixed(3),
            differenceKg: differenceKg.toFixed(3),
            requestedUnit: requested.unit,
            releasedUnit: released.unit,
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
