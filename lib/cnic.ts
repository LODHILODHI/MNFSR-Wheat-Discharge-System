export function isCnic(value: string) {
  return /^\d{5}-\d{7}-\d$/.test(value.trim());
}
