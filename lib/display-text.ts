import { formatKarachiDate } from "@/lib/datetime";

export function shownText(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text || "—";
}

export function shownJoin(parts: Array<string | null | undefined>, separator = " · ") {
  const filled = parts.map((part) => part?.trim() ?? "").filter(Boolean);
  return filled.length > 0 ? filled.join(separator) : "—";
}

export function shownDate(value: Date | string | null | undefined) {
  return value ? formatKarachiDate(value) : "—";
}
