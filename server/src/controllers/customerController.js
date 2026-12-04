const { Op } = require('sequelize');
const { Customer, Invoice } = require('../models');
const { clean, checkContact } = require('../utils/validate');

// Read + check the form. Returns { data } or { error }
function readCustomer(body) {
  const data = {
    name: clean(body.name),
    gstin: clean(body.gstin).toUpperCase(),
    phone: clean(body.phone),
    email: clean(body.email),
    address: clean(body.address),
    city: clean(body.city),
    stateCode: clean(body.stateCode),
    pincode: clean(body.pincode),
  };

  if (!data.name) return { error: 'Customer name is required' };
  if (!data.stateCode) return { error: 'Please select the state (needed for GST)' };

  const error = checkContact(data);
  if (error) return { error };

  // Empty text → NULL in the database
  for (const key of Object.keys(data)) {
    if (data[key] === '') data[key] = null;
  }
  return { data };
}

// Find a customer ONLY inside this shop
function findCustomer(req) {
  return Customer.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
}

// GET /w/:slug/customers?q=ravi
async function listCustomers(req, res) {
  const q = clean(req.query.q);
  const where = { workspaceId: req.workspace.id };

  if (q) {
    where[Op.or] = [
      { name: { [Op.like]: `%${q}%` } },
      { phone: { [Op.like]: `%${q}%` } },
      { gstin: { [Op.like]: `%${q}%` } },
    ];
  }

  const customers = await Customer.findAll({ where, order: [['name', 'ASC']], limit: 500 });
  res.json({ success: true, data: customers });
}

// POST /w/:slug/customers
async function createCustomer(req, res) {
  const { data, error } = readCustomer(req.body || {});
  if (error) return res.status(400).json({ success: false, message: error });

  const customer = await Customer.create({ ...data, workspaceId: req.workspace.id });
  res.status(201).json({ success: true, message: 'Customer added', data: customer });
}

// PUT /w/:slug/customers/:id
async function updateCustomer(req, res) {
  const customer = await findCustomer(req);
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

  const { data, error } = readCustomer(req.body || {});
  if (error) return res.status(400).json({ success: false, message: error });

  await customer.update(data);
  res.json({ success: true, message: 'Customer updated', data: customer });
}

// DELETE /w/:slug/customers/:id
async function deleteCustomer(req, res) {
  const customer = await findCustomer(req);
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found'});
    const used = await Invoice.count({ where: { customerId: customer.id } });
  if (used) {
    return res.status(400).json({ success: false, message: `This customer has ${used} invoice(s) and cannot be deleted` });
  }

  // Day 4: we will block this if the customer already has invoices
  await customer.destroy();
  res.json({ success: true, message: 'Customer deleted' });
}

module.exports = { listCustomers, createCustomer, updateCustomer, deleteCustomer };