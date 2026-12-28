function fixedDecimals(digits: number, signed = false): Intl.NumberFormat {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? "exceptZero" : "auto",
  });
}

export const formatOneDecimal = fixedDecimals(1);
export const formatTwoDecimals = fixedDecimals(2);
export const formatSignedPoints = fixedDecimals(1, true);

export function playerCount(count: number): string {
  return `${count} ${count === 1 ? "jugador" : "jugadores"}`;
}
