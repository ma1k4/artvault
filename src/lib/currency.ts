const mxnFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMXN(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `${mxnFormatter.format(safeAmount)} MXN`;
}
