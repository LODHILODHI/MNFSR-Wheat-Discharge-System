import "server-only";
import { headers } from "next/headers";

export async function getRequestMeta() {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  const ipAddress =
    forwarded?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip") ||
    "unknown";
  const userAgent = headerStore.get("user-agent") ?? undefined;

  return { ipAddress, userAgent };
}
