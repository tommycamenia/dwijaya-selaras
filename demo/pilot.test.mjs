import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availableStock, nextStock, pilotParts, relatedRequests, resolvePilotPart } from './pilot.mjs';

const today = '2026-12-27';
const [available, specialOrder] = pilotParts;
const request = (part, values = {}) => ({
  id: 108, company: 'PT Sentra Baja Logam', part: part.sku,
  type: part.type, capacity: part.capacity, quantity: 1, ...values,
});

test('catalogue resolves existing demo names and rejects incompatible hoists', () => {
  assert.equal(resolvePilotPart(request(available, { part: available.name })), available);
  assert.equal(resolvePilotPart(request(available, { capacity: '10 ton' })), undefined);
});

test('reservations consume shared stock and can be cleared without double allocation', () => {
  const first = request(available, { quantity: available.stock });
  first.stock = nextStock(first, [], 'reserve', today);
  assert.equal(first.stock.kind, 'reserved');
  assert.equal(availableStock(available, [first]), 0);
  const second = request(available, { id: 109 });
  assert.equal(nextStock(second, [first], 'reserve', today), undefined);
  assert.equal(nextStock(second, [first], 'procure', today).kind, 'procurement');
  first.stock = nextStock(first, [first], 'clear', today);
  assert.equal(availableStock(available, [first]), available.stock);
});

test('out-of-stock parts receive a calendar ETA and cancelled RFQs release stock', () => {
  const record = request(specialOrder);
  assert.deepEqual(nextStock(record, [], 'procure', today), {
    kind: 'procurement', sku: specialOrder.sku, quantity: 1, eta: '2027-01-10',
  });
  const cancelled = request(available, {
    outcome: 'lost', stock: { kind: 'reserved', sku: available.sku, quantity: 2 },
  });
  assert.equal(availableStock(available, [cancelled]), available.stock);
  assert.equal(nextStock(cancelled, [], 'reserve', today), undefined);
});

test('CRM request history groups company names independently of case and spacing', () => {
  const record = request(available);
  const related = request(specialOrder, { id: 109, company: ' pt  sentra baja LOGAM ' });
  const unrelated = request(available, { id: 110, company: 'PT Lain' });
  assert.deepEqual(relatedRequests(record, [record, related, unrelated]), [related]);
});
