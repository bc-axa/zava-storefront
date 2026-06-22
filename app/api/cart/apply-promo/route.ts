import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { cartItemSchema, applyDiscount, totalize } from "@/lib/cart";

/** Zod schema for the POST `/api/cart/apply-promo` request body. */
const BodySchema = z.object({
  /** One or more line items currently in the cart. */
  items: z.array(cartItemSchema).min(1),
  /** Promo code to apply (case-insensitive; max 32 chars). */
  code: z.string().min(1).max(32),
  /**
   * ISO region code used to compute the applicable tax rate.
   * Examples: `"GB"`, `"DE"`, `"US-CA"`, `"US-OR"`.
   */
  region: z.string().min(2).max(10),
});

/**
 * POST /api/cart/apply-promo
 *
 * Validates a promo code against the known code list and returns the full
 * cart totals with the percentage discount applied.
 *
 * **Request body** (JSON):
 * ```json
 * { "items": [...], "code": "WELCOME10", "region": "GB" }
 * ```
 *
 * **Responses**:
 * - `200` — `{ subtotalCents, discountCents, taxCents, totalCents, code }`
 * - `400` — `{ error: "invalid_json" | "invalid_request" }` — malformed body or failed schema validation.
 * - `422` — `{ error: "invalid_promo_code" }` — code not recognised.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  // Boundary validation: parse the raw body first
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // Input validation via Zod (security.md §2 — validate all untrusted input at boundary)
  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { items, code, region } = parsed.data;

  // Compute the subtotal to evaluate code validity before building full totals
  const subtotalCents = items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );

  const discountResult = applyDiscount(subtotalCents, code);
  if (!discountResult.valid) {
    return NextResponse.json({ error: "invalid_promo_code" }, { status: 422 });
  }

  const totals = totalize(items, code, region);
  return NextResponse.json({ ...totals, code: code.toUpperCase() });
}
