# Build Plan — Add promo-code endpoint that applies a percentage discount to a cart

## Goal
Expose a POST `/api/cart/apply-promo` endpoint that accepts a cart payload and a promo
code, validates the code against a known list, and returns the cart totals with the
percentage discount applied.

## Acceptance criteria
- POST `/api/cart/apply-promo` accepts `{ items: CartItem[], code: string, region: string }`.
- Known promo codes (WELCOME10 = 10 %, VIP25 = 25 % if subtotal ≥ £100, FREESHIP = £0)
  are already present in `lib/cart.ts`; the endpoint reuses `applyDiscount`.
- An unknown or missing code returns `{ error: "invalid_promo_code" }` with HTTP 422.
- The existing `applyDiscount` function is extended to return an explicit `invalid` signal
  so the route can distinguish between "no discount" (FREESHIP) and "unknown code".
- Input is validated with Zod at the HTTP boundary; malformed payloads return 400.
- All new exported symbols have TSDoc comments.
- Tests cover happy-path (WELCOME10), VIP25 threshold boundary, FREESHIP, and unknown code.

## Tasks
- [ ] Extend `applyDiscount` in `lib/cart.ts` to return `{ cents: number; valid: boolean }` instead of a bare number [in-scope]
- [ ] Update `totalize` in `lib/cart.ts` to use the new `applyDiscount` return shape [in-scope]
- [ ] Create `app/api/cart/apply-promo/route.ts` — POST handler with Zod validation [in-scope]
- [ ] Update `tests/cart.test.ts` — fix existing totalize call if signature changed + add applyDiscount and endpoint tests [in-scope]

## Scope notes (for PR description)
- Persisting promo codes in a database table with expiry / redemption limits requires a
  schema migration and an ADR; noted for human.
- Rate-limiting the promo endpoint to prevent brute-force enumeration of codes is a
  separate infrastructure concern; noted for human.
- AuthN/AuthZ: the endpoint is currently unauthenticated (consistent with the existing
  products endpoint); noted for human to decide whether a session token should be required.

## Branch
feat/promo-code-endpoint
