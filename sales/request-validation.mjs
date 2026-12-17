// Server-side validation for the public enquiry endpoint. Never trust form-side validation.
const limits = { name: 100, email: 254, phone: 40, topic: 40, message: 4000 };
const topics = new Set(['material-handling', 'water-technology', 'landscape', 'general']);
export function validateRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'invalid_request' };
  const data = {};
  for (const [key, limit] of Object.entries(limits)) {
    if (input[key] != null && typeof input[key] !== 'string') return { error: 'invalid_' + key };
    data[key] = (input[key] ?? '').trim();
    if (data[key].length > limit) return { error: 'invalid_' + key };
  }
  if (!data.name || !data.message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || !topics.has(data.topic)) {
    return { error: 'invalid_fields' };
  }
  data.kind = input.kind === 'parts' ? 'parts' : 'contact';
  if (data.kind === 'parts') {
    for (const [key, limit] of Object.entries({ company: 150, equipment: 100, capacity: 60, serial: 100, part: 150 })) {
      if (typeof input[key] !== 'string' || input[key].trim().length > limit) return { error: 'invalid_' + key };
      data[key] = input[key].trim();
    }
    data.quantity = Number(input.quantity);
    if (!data.company || !data.equipment || !data.capacity || !data.part || !Number.isInteger(data.quantity) || data.quantity < 1 || data.quantity > 100000) return { error: 'invalid_fields' };
    data.topic = 'material-handling';
  }
  return { data };
}
