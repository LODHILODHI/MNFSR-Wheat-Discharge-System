export function normalizePakistanPhone(value: string) {
  const digits = value.replace(/\D/g, "");

  if (digits.startsWith("92") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }

  return digits;
}

export function isPakistanMobile(value: string) {
  return /^03\d{9}$/.test(normalizePakistanPhone(value));
}
