export function previewLineKg(bagWeightKg: string, bags: string) {
  const weight = Number(bagWeightKg);
  const count = Number(bags);
  if (!Number.isFinite(weight) || !Number.isFinite(count) || weight <= 0 || count <= 0) {
    return 0;
  }
  return Math.round(weight * 1000) * count / 1000;
}

export function formatPreviewKg(kg: number) {
  return `${kg.toFixed(3)} kg`;
}

export function formatPreviewMt(kg: number) {
  return `${(kg / 1000).toFixed(3)} MT`;
}
