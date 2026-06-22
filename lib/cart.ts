import { z } from 'zod';

export const cartItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(99),
  unitPriceCents: z.number().int().nonnegative(),
});

export type CartItem = z.infer<typeof cartItemSchema>;

export interface CartTotals {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

export function addItem(cart: CartItem[], item: CartItem): CartItem[] {
  const existing = cart.findIndex((c) => c.productId === item.productId);
  if (existing === -1) return [...cart, item];
  const merged = { ...cart[existing], quantity: cart[existing].quantity + item.quantity };
  if (merged.quantity > 99) throw new Error('quantity exceeds limit');
  return cart.map((c, i) => (i === existing ? merged : c));
}

export function removeItem(cart: CartItem[], productId: string): CartItem[] {
  return cart.filter((c) => c.productId !== productId);
}

/** Result of evaluating a promo code against a cart subtotal. */
export interface DiscountResult {
  /** Discount amount in pence/cents (≥ 0). */
  cents: number;
  /**
   * `true` when the code is recognised (or absent); `false` when the code is unknown.
   * Use this flag to surface a 422 to the caller rather than silently applying £0.
   */
  valid: boolean;
}

/**
 * Computes the discount for a given promo code.
 *
 * @param subtotalCents - Cart subtotal in pence/cents before any discount.
 * @param code - Promo code string, or `null` when no code was provided.
 * @returns A {@link DiscountResult} containing `cents` (discount amount) and `valid`
 *   (whether the code is recognised). A `null` code is treated as "no code" — valid
 *   with zero discount.
 */
export function applyDiscount(subtotalCents: number, code: string | null): DiscountResult {
  if (!code) return { cents: 0, valid: true };
  const upper = code.toUpperCase();
  if (upper === 'WELCOME10') return { cents: Math.floor(subtotalCents * 0.10), valid: true };
  if (upper === 'VIP25' && subtotalCents >= 10_000) return { cents: Math.floor(subtotalCents * 0.25), valid: true };
  if (upper === 'VIP25') return { cents: 0, valid: true };
  if (upper === 'FREESHIP') return { cents: 0, valid: true };
  return { cents: 0, valid: false };
}

export function computeTax(taxableCents: number, region: string): number {
  switch (region) {
    case 'GB':
      return Math.round(taxableCents * 0.20);
    case 'DE':
      return Math.round(taxableCents * 0.19);
    case 'US-CA':
      return Math.round(taxableCents * 0.0725);
    case 'US-OR':
      return 0;
    default:
      return Math.round(taxableCents * 0.10);
  }
}

/**
 * Computes all cart totals (subtotal, discount, tax, grand total).
 *
 * Unknown promo codes are treated as £0 discount — callers that need to surface
 * an error for unknown codes should call {@link applyDiscount} first and inspect
 * `valid` before calling `totalize`.
 *
 * @param cart - Array of line items in the cart.
 * @param discountCode - Promo code string, or `null` for no discount.
 * @param region - ISO region code used to look up the tax rate.
 * @returns {@link CartTotals} with subtotal, discount, tax, and grand total in cents.
 */
export function totalize(cart: CartItem[], discountCode: string | null, region: string): CartTotals {
  const subtotalCents = cart.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
  const { cents: discountCents } = applyDiscount(subtotalCents, discountCode);
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = computeTax(taxableCents, region);
  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: taxableCents + taxCents,
  };
}
