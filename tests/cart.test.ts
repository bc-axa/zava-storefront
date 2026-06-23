import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { addItem, removeItem, totalize, applyDiscount } from '../lib/cart';
import { POST as applyPromoHandler } from '../app/api/cart/apply-promo/route';

describe('cart · happy path', () => {
  it('adds new items', () => {
    const next = addItem([], { productId: 'p1', quantity: 2, unitPriceCents: 500 });
    expect(next).toHaveLength(1);
    expect(next[0].quantity).toBe(2);
  });

  it('merges duplicates', () => {
    const cart = [{ productId: 'p1', quantity: 1, unitPriceCents: 500 }];
    const next = addItem(cart, { productId: 'p1', quantity: 2, unitPriceCents: 500 });
    expect(next[0].quantity).toBe(3);
  });

  it('removes items', () => {
    const cart = [{ productId: 'p1', quantity: 1, unitPriceCents: 500 }];
    expect(removeItem(cart, 'p1')).toHaveLength(0);
  });

  it('computes a basic GB total', () => {
    const totals = totalize(
      [{ productId: 'p1', quantity: 2, unitPriceCents: 1000 }],
      null,
      'GB',
    );
    expect(totals.subtotalCents).toBe(2000);
    expect(totals.taxCents).toBe(400);
    expect(totals.totalCents).toBe(2400);
  });
});

// NOTE (workshop): the following branches have NO tests yet — Track 1 (test-improver)
// should expand coverage for them:
//   - addItem when merged quantity exceeds 99 (throws)
//   - computeTax for DE, US-CA, US-OR, unknown region
//   - totalize when discount > subtotal (taxable should clamp at 0)

describe('applyDiscount', () => {
  it('returns valid:true and 0 for null code', () => {
    const r = applyDiscount(5_000, null);
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(0);
  });

  it('returns valid:true and 10% for WELCOME10', () => {
    const r = applyDiscount(2_000, 'WELCOME10');
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(200);
  });

  it('returns valid:true and 10% for lowercase welcome10', () => {
    const r = applyDiscount(2_000, 'welcome10');
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(200);
  });

  it('returns valid:true and 25% for VIP25 at threshold (£100)', () => {
    const r = applyDiscount(10_000, 'VIP25');
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(2_500);
  });

  it('returns valid:true and 0 for VIP25 below threshold', () => {
    const r = applyDiscount(9_999, 'VIP25');
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(0);
  });

  it('returns valid:true and 0 for FREESHIP', () => {
    const r = applyDiscount(5_000, 'FREESHIP');
    expect(r.valid).toBe(true);
    expect(r.cents).toBe(0);
  });

  it('returns valid:false for unknown code', () => {
    const r = applyDiscount(5_000, 'BOGUS99');
    expect(r.valid).toBe(false);
    expect(r.cents).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// POST /api/cart/apply-promo route handler
// ---------------------------------------------------------------------------

/** Helper: build a NextRequest with a JSON body. */
function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/cart/apply-promo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/cart/apply-promo', () => {
  const baseItems = [{ productId: 'p1', quantity: 2, unitPriceCents: 1_000 }];

  it('returns 400 for malformed JSON', async () => {
    const req = new NextRequest('http://localhost/api/cart/apply-promo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not-json',
    });
    const res = await applyPromoHandler(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('invalid_json');
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await applyPromoHandler(makeRequest({ code: 'WELCOME10' }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('invalid_request');
  });

  it('returns 400 when code is an empty string', async () => {
    const res = await applyPromoHandler(makeRequest({ items: baseItems, code: '', region: 'GB' }));
    expect(res.status).toBe(400);
  });

  it('returns 422 for an unknown promo code', async () => {
    const res = await applyPromoHandler(makeRequest({ items: baseItems, code: 'FAKECODE', region: 'GB' }));
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error).toBe('invalid_promo_code');
  });

  it('applies WELCOME10 and returns correct totals (GB)', async () => {
    // subtotal: 2 × £10 = £20 (2000p) → 10% off = 200p → taxable 1800p → 20% tax = 360p → total 2160p
    const res = await applyPromoHandler(makeRequest({ items: baseItems, code: 'WELCOME10', region: 'GB' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.subtotalCents).toBe(2_000);
    expect(json.discountCents).toBe(200);
    expect(json.taxCents).toBe(360);
    expect(json.totalCents).toBe(2_160);
    expect(json.code).toBe('WELCOME10');
  });

  it('applies FREESHIP (£0 discount, valid code) and returns 200', async () => {
    const res = await applyPromoHandler(makeRequest({ items: baseItems, code: 'FREESHIP', region: 'GB' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.discountCents).toBe(0);
    expect(json.code).toBe('FREESHIP');
  });

  it('normalises code to upper-case in the response', async () => {
    const res = await applyPromoHandler(makeRequest({ items: baseItems, code: 'welcome10', region: 'GB' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.code).toBe('WELCOME10');
  });
});
