import { Prisma } from "../generated/prisma/client";

export const KG_PER_MT = new Prisma.Decimal(1000);

export function toDecimal(value: Prisma.Decimal | string | number) {
  return new Prisma.Decimal(value);
}

export function normalizeBagWeight(value: string | Prisma.Decimal) {
  return toDecimal(value).toDecimalPlaces(3);
}

export function lineKg(bagWeightKg: string | Prisma.Decimal, bags: number) {
  return normalizeBagWeight(bagWeightKg).mul(bags).toDecimalPlaces(3);
}

export function mtToKg(capacityMt: string | number | Prisma.Decimal) {
  return toDecimal(capacityMt).mul(KG_PER_MT).toDecimalPlaces(3);
}

export function kgToMt(kg: string | number | Prisma.Decimal) {
  return toDecimal(kg).div(KG_PER_MT).toDecimalPlaces(3);
}

export function formatKg(value: Prisma.Decimal | string | number) {
  return `${toDecimal(value).toFixed(3)} kg`;
}

export function formatMt(value: Prisma.Decimal | string | number) {
  return `${toDecimal(value).toFixed(3)} MT`;
}

export function formatKgAsMt(kg: Prisma.Decimal | string | number) {
  return formatMt(kgToMt(kg));
}

export function decimalString(value: Prisma.Decimal | string | number) {
  return toDecimal(value).toFixed(3);
}
