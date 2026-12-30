export function receiptStatus(input: {
  status: string;
  destinationProvince?: string | null;
  receipt?: { receivedKg: { toString(): string } | string | number; damagedKg: { toString(): string } | string | number } | null;
  releasedKg: { toString(): string } | string | number;
}) {
  if (input.status !== "ACTIVE") {
    return { label: "Voided", tone: "muted" as const };
  }

  if (!input.destinationProvince?.trim()) {
    return { label: "Province not set", tone: "warn" as const };
  }

  if (!input.receipt) {
    return { label: "In transit", tone: "warn" as const };
  }

  const sent = Number(input.releasedKg.toString());
  const received = Number(input.receipt.receivedKg.toString());
  const damaged = Number(input.receipt.damagedKg.toString());

  if (received === sent && damaged === 0) {
    return { label: "Received", tone: "ok" as const };
  }

  return { label: "Received with difference", tone: "warn" as const };
}
