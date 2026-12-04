// 1234.5 → "₹1,234.50" (Indian style)
const inrFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export function inr(amount) {
  return inrFormat.format(Number(amount) || 0);
}