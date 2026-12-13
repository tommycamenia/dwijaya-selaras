export const pilotParts = [
  { sku: 'DEMO-HH-LS05', name: 'Limit switch', type: 'Wire Rope Hoist', capacity: '5 ton', model: 'WH-5T-DEMO', stock: 8, leadDays: 7 },
  { sku: 'DEMO-HH-WR10', name: 'Wire rope assembly', type: 'Wire Rope Hoist', capacity: '10 ton', model: 'WH-10T-DEMO', stock: 0, leadDays: 14 },
];

export function resolvePilotPart(record) {
  const input = record.part.trim().toLowerCase();
  return pilotParts.find((part) => part.type === record.type && part.capacity === record.capacity
    && [part.sku.toLowerCase(), part.name.toLowerCase()].includes(input));
}

export function availableStock(part, records) {
  const reserved = records.reduce((total, record) => (
    record.stock?.kind === 'reserved' && record.stock.sku === part.sku && record.outcome !== 'lost'
      ? total + record.stock.quantity : total
  ), 0);
  return Math.max(0, part.stock - reserved);
}

export function nextStock(record, records, action, today) {
  const part = resolvePilotPart(record);
  if (!part || record.outcome || !Number.isSafeInteger(record.quantity) || record.quantity < 1) return undefined;
  if (record.stock) return action === 'clear' ? null : undefined;
  const ready = availableStock(part, records) >= record.quantity;
  if (action === 'reserve' && ready) {
    return { kind: 'reserved', sku: part.sku, quantity: record.quantity };
  }
  if (action === 'procure' && !ready) {
    const eta = new Date(`${today}T00:00:00Z`);
    eta.setUTCDate(eta.getUTCDate() + part.leadDays);
    return { kind: 'procurement', sku: part.sku, quantity: record.quantity, eta: eta.toISOString().slice(0, 10) };
  }
  return undefined;
}

export function relatedRequests(record, records) {
  const companyKey = (company) => company.trim().replace(/\s+/g, ' ').toLowerCase();
  const customer = companyKey(record.company);
  return records.filter((entry) => entry.id !== record.id && companyKey(entry.company) === customer);
}
