"use server";

import { requireSuperAdmin } from "@/lib/dal";
import type { StockFormState } from "@/lib/validations/stock";

export async function createStockInAction(
  _prev: StockFormState,
  _formData: FormData,
): Promise<StockFormState> {
  await requireSuperAdmin();
  return {
    message: "Stock is added only through Recovery. Stock In is closed.",
  };
}
