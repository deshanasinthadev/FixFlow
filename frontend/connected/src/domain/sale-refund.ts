export function proportionalRefund(subtotal: number, total: number, offset: number, gross: number) {
  if (subtotal === 0) return 0
  // Difference of cumulative shares preserves every cent when a return is split into several transactions.
  const scale = (position: number) => BigInt(position) * BigInt(total) / BigInt(subtotal)
  return Number(scale(offset + gross) - scale(offset))
}
