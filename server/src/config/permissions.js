// Every area of the billing software that can be protected
const AREAS = [
  'dashboard',
  'customers',
  'items',
  'invoices',
  'payments',
  'reports',
  'users',
  'roles',
  'settings',
];

// What a role can do in an area
const ACTIONS = ['view', 'create', 'edit', 'delete', 'export'];

module.exports = { AREAS, ACTIONS };