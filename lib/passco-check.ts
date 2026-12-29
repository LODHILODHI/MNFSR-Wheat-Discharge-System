import { decimalString, toDecimal } from "@/lib/decimal";
import type { PasscoPositionRow } from "@/components/passco-stock-panels";

export type PasscoCheckSide = "Local" | "Imported" | "Total";

export type PasscoCheckLine = {
  side: PasscoCheckSide;
  expression: string;
  calculated: string;
  reported: string;
  matches: boolean;
};

export type PasscoCalculationCheckData = {
  losses: PasscoCheckLine[];
  closing: PasscoCheckLine[];
  allMatch: boolean;
};

const SIDES: PasscoCheckSide[] = ["Local", "Imported", "Total"];

function metric(row: PasscoPositionRow, key: string, side: PasscoCheckSide) {
  return toDecimal(row[`${key}${side}` as keyof PasscoPositionRow]);
}

function subtractTerm(value: ReturnType<typeof toDecimal>) {
  const text = decimalString(value);
  return value.isNeg() ? `(${text})` : text;
}

function checkLine(
  side: PasscoCheckSide,
  expression: string,
  calculated: ReturnType<typeof toDecimal>,
  reported: ReturnType<typeof toDecimal>,
): PasscoCheckLine {
  return {
    side,
    expression,
    calculated: decimalString(calculated),
    reported: decimalString(reported),
    matches: calculated.equals(reported),
  };
}

export function buildPasscoCalculationCheck(
  row: PasscoPositionRow,
): PasscoCalculationCheckData {
  const losses = SIDES.map((side) => {
    const shortage = metric(row, "shortageTheft", side);
    const pcsir = metric(row, "damagedPcsirUnfit", side);
    const flood = metric(row, "damagedFlood", side);
    const deteriorated = metric(row, "deteriorated", side);
    const calculated = shortage.add(pcsir).add(flood).add(deteriorated);
    const reported = metric(row, "totalLosses", side);

    return checkLine(
      side,
      `${decimalString(shortage)} + ${decimalString(pcsir)} + ${decimalString(flood)} + ${decimalString(deteriorated)}`,
      calculated,
      reported,
    );
  });

  const closing = SIDES.map((side) => {
    const opening = metric(row, "opening", side);
    const totalLosses = metric(row, "totalLosses", side);
    const dispatch = metric(row, "dispatch", side);
    const calculated = opening.sub(totalLosses).sub(dispatch);
    const reported = metric(row, "closing", side);

    return checkLine(
      side,
      `${decimalString(opening)} − ${subtractTerm(totalLosses)} − ${subtractTerm(dispatch)}`,
      calculated,
      reported,
    );
  });

  return {
    losses,
    closing,
    allMatch: [...losses, ...closing].every((line) => line.matches),
  };
}
