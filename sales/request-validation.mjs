// Server-side validation for the public enquiry endpoint. Never trust form-side validation.
const limits = { name: 100, email: 254, phone: 40, topic: 40, message: 4000 };
const topics = new Set(['material-handling', 'water-technology', 'general']);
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
  return { data };
}
