/**
 * Seller fee in base units, rounded half-up to the nearest unit.
 * The UI's `calculateFeeBreakdown` (design/domain/escrow.ts) applies the same
 * rounding so the receipt and the stored order agree.
 */
export function sellerFee(amount: bigint, feeBps: number): bigint {
  if (amount <= 0n || feeBps <= 0) return 0n;
  return (amount * BigInt(feeBps) + 5_000n) / 10_000n;
}
