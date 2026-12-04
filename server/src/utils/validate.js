const { STATES } = require('../config/states');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// null / undefined / "  abc " → "abc"
function clean(value) {
  return String(value ?? '').trim();
}

// Checks GSTIN, state, pincode, phone, email. Returns an error message or null.
function checkContact({ gstin, stateCode, pincode, phone, email }) {
  if (stateCode && !STATES.some((s) => s.code === stateCode)) return 'Please select a valid state';
  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) return 'GSTIN format is wrong (15 characters, e.g. 33ABCDE1234F1Z5)';
    if (!stateCode) return 'Please select the state for this GSTIN';
    if (gstin.slice(0, 2) !== stateCode) return `GSTIN must start with the state code (${stateCode})`;
  }
  if (pincode && !/^[1-9][0-9]{5}$/.test(pincode)) return 'Pincode must be 6 digits';
  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) return 'Phone number is not valid';
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return 'Email is not valid';
  return null;
}

module.exports = { clean, checkContact };