import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFeeBreakdown,
  createOrderForHandoff,
  formatMeetupWindow,
  formatUtcDateTime,
  getAssetLabel,
  getHoldWindowHours,
  getShortVerificationCode,
  getStatePresentation,
  isMeetupInPast,
  setAssetLabel,
  setHoldWindowHours,
  validateHandoffDraft,
} from './escrow';

test('asset label defaults to RUSD and only accepts CKB or RUSD', () => {
  setAssetLabel('RUSD');
  assert.equal(getAssetLabel(), 'RUSD');

  setAssetLabel('ckb');
  assert.equal(getAssetLabel(), 'CKB');

  setAssetLabel('DOGE');
  assert.equal(getAssetLabel(), 'RUSD', 'unknown assets fall back to the designed ticker');

  setAssetLabel('RUSD');
});

test('amount labels and hold invoices follow the configured asset', () => {
  const previous = getAssetLabel();
  try {
    setAssetLabel('CKB');
    const ckbOrder = createOrderForHandoff({ id: 'h-asset-ckb', priceRusd: '5' });
    assert.equal(ckbOrder.amountRusd, '5');
    assert.match(ckbOrder.invoice, /^fibt1ckb5q9[0-9a-f]{32}hold$/);

    setAssetLabel('RUSD');
    const rusdOrder = createOrderForHandoff({ id: 'h-asset-rusd', priceRusd: '5' });
    assert.match(rusdOrder.invoice, /^fibt1rusd5q9[0-9a-f]{32}hold$/);

    const heldCkb = getStatePresentation(
      'RESERVED',
      { ...ckbOrder, status: 'HELD', invoiceStatus: 'Received', paymentStatus: 'Inflight' },
      '5'
    );
    assert.equal(heldCkb.primaryActionLabel, 'Release 5 RUSD to seller');
    assert.ok(
      !heldCkb.sellerSummary.includes('CKB'),
      'labels are read at call time, so a RUSD hold does not keep a stale CKB label'
    );
  } finally {
    setAssetLabel(previous);
  }
});

test("hold window copy follows the configured hours", () => {
  const previous = getHoldWindowHours();
  try {
    setHoldWindowHours(48);
    assert.equal(getHoldWindowHours(), 48);
    const order = createOrderForHandoff({ id: "h-hold-window", priceRusd: "5" });
    const copy = JSON.stringify([
      getStatePresentation("OPEN", order, "5", "NONE"),
      getStatePresentation("RESERVED", order, "5", "NONE"),
    ]);
    assert.ok(copy.includes("48h"), "state copy reflects the 48h window");
    assert.ok(!copy.includes("24h"), "no stale 24h string remains");
  } finally {
    setHoldWindowHours(previous);
  }
});


test('calculateFeeBreakdown handles 5 RUSD and 1,000 RUSD accurately', () => {
  const five = calculateFeeBreakdown('5');
  assert.equal(five.valid, true);
  assert.equal(five.amountFormatted, '5');
  assert.equal(five.feeFormatted, '0.05');
  assert.equal(five.netFormatted, '4.95');

  const thousand = calculateFeeBreakdown('1000');
  assert.equal(thousand.valid, true);
  assert.equal(thousand.amountFormatted, '1,000');
  assert.equal(thousand.feeFormatted, '10');
  assert.equal(thousand.netFormatted, '990');
});

test('calculateFeeBreakdown preserves 0.00000001 RUSD precision without NaN', () => {
  const dust = calculateFeeBreakdown('0.00000001');
  assert.equal(dust.valid, true);
  assert.equal(dust.amountFormatted, '0.00000001');
  assert.equal(dust.feeFormatted, '0');
  assert.equal(dust.netFormatted, '0.00000001');

  const invalid = calculateFeeBreakdown('0');
  assert.equal(invalid.valid, false);
});

test('formatUtcDateTime and formatMeetupWindow render explicit UTC timestamps', () => {
  const formatted = formatUtcDateTime('2026-12-03T16:37:00.000Z');
  assert.equal(formatted, 'Dec 3, 4:37 PM UTC');

  const window = formatMeetupWindow(
    '2026-12-03T16:30:00.000Z',
    '2026-12-03T18:00:00.000Z'
  );
  assert.equal(window, 'Dec 3, 4:30 PM – 6:00 PM UTC');
});

test('validateHandoffDraft rejects invalid fields and flags past meetups as warning', () => {
  const now = new Date('2026-12-03T12:00:00.000Z').getTime();
  const bad = validateHandoffDraft(
    {
      title: '',
      priceRusd: '-5',
      meetupPlace: '',
      meetupStartsAt: '2026-12-03T15:00',
      meetupEndsAt: '2026-12-03T14:00',
      description: 'x'.repeat(605),
    },
    now
  );
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.priceRusd);
  assert.ok(bad.errors.meetupPlace);
  assert.ok(bad.errors.meetupEndsAt);
  assert.ok(bad.errors.description);

  const past = validateHandoffDraft(
    {
      title: 'Coldcard Q',
      priceRusd: '5',
      meetupPlace: 'Blue Bottle Coffee',
      meetupStartsAt: '2026-12-01T10:00:00.000Z',
      meetupEndsAt: '2026-12-01T11:00:00.000Z',
      description: 'Sealed box.',
    },
    now
  );
  assert.equal(past.valid, true);
  assert.ok(past.warnings.pastMeetup);
  assert.equal(isMeetupInPast('2026-12-01T11:00:00.000Z', now), true);
});

test('getStatePresentation maps every state and edge case without contradictions', () => {
  const open = getStatePresentation('OPEN', null, '5');
  assert.equal(open.tone, 'amber');
  assert.equal(open.primaryActionLabel, 'Lock 5 RUSD');

  const order = createOrderForHandoff(
    { id: 'h1', priceRusd: '5' },
    new Date('2026-12-03T12:00:00.000Z')
  );
  const awaiting = getStatePresentation('OPEN', order, '5');
  assert.equal(awaiting.tone, 'amber');
  assert.equal(awaiting.primaryActionLabel, 'Pay with demo wallet');

  const held = getStatePresentation(
    'RESERVED',
    { ...order, status: 'HELD', invoiceStatus: 'Received', paymentStatus: 'Inflight' },
    '5'
  );
  assert.equal(held.tone, 'mint');
  assert.match(held.sellerSummary, /Funds secured, not captured/);
  assert.equal(held.primaryActionLabel, 'Release 5 RUSD to seller');
  assert.equal(held.secondaryActionLabel, 'Cancel and refund');

  const released = getStatePresentation(
    'SOLD',
    { ...order, status: 'RELEASED', invoiceStatus: 'Paid', paymentStatus: 'Success' },
    '5'
  );
  assert.equal(released.tone, 'blue');
  assert.equal(released.primaryActionLabel, null);

  const cancelled = getStatePresentation(
    'OPEN',
    { ...order, status: 'CANCELLED', invoiceStatus: 'Cancelled', paymentStatus: 'Failed' },
    '5'
  );
  assert.equal(cancelled.tone, 'neutral');
  assert.equal(cancelled.primaryActionLabel, 'Create a new hold');

  const offline = getStatePresentation('RESERVED', order, '5', 'RAIL_OFFLINE');
  assert.equal(offline.tone, 'red');
  assert.equal(offline.primaryActionLabel, 'Retry connection');
});

test('getShortVerificationCode produces deterministic 6-char uppercase code', () => {
  const c1 = getShortVerificationCode('h-coldcard-5', 'ord_123');
  const c2 = getShortVerificationCode('h-coldcard-5', 'ord_123');
  const c3 = getShortVerificationCode('h-coldcard-5', 'ord_456');
  assert.equal(c1.length, 6);
  assert.equal(c1, c2);
  assert.notEqual(c1, c3);
});
