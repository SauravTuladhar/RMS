const formatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatNPR(amount: number | null | undefined) {
  return `NPR ${formatter.format(amount ?? 0)}`
}
