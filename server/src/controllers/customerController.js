const { Op } = require('sequelize');
const { Customer, Invoice, Payment, CreditNote } = require('../models');
const { clean, checkContact } = require('../utils/validate');
const { STATES } = require('../config/states');

const BILLED = ['issued', 'partially_paid', 'paid'];
const OPEN = ['issued', 'partially_paid'];

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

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

// GET /w/:slug/customers/:id → the customer + totals + invoices, payments, credit notes
async function getCustomer(req, res) {
  const customer = await findCustomer(req);
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

  // Branch staff only see this customer's documents of their own branch
  const where = { workspaceId: req.workspace.id, customerId: customer.id };
  if (req.member.branchId) where.branchId = req.member.branchId;

  const invoices = await Invoice.findAll({
    where,
    attributes: ['id', 'number', 'status', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
    order: [['id', 'DESC']],
    limit: 200,
    raw: true,
  });
  const ids = invoices.map((i) => i.id);
  const numberOf = Object.fromEntries(invoices.map((i) => [i.id, i.number]));

  let payments = [];
  let creditNotes = [];
  if (ids.length > 0) {
    [payments, creditNotes] = await Promise.all([
      Payment.findAll({
        where: { invoiceId: ids },
        attributes: ['id', 'number', 'invoiceId', 'paymentDate', 'amount', 'mode'],
        order: [['paymentDate', 'DESC'], ['id', 'DESC']],
        raw: true,
      }),
      CreditNote.findAll({
        where: { invoiceId: ids },
        attributes: ['id', 'number', 'invoiceId', 'noteDate', 'grandTotal'],
        order: [['id', 'DESC']],
        raw: true,
      }),
    ]);
  }

  // Credit notes added up per invoice
  const creditOf = {};
  for (const c of creditNotes) creditOf[c.invoiceId] = (creditOf[c.invoiceId] || 0) + Number(c.grandTotal);

  // Totals
  let billed = 0;
  let billedCount = 0;
  let credit = 0;
  let outstanding = 0;
  let refundDue = 0;
  const rows = invoices.map((i) => {
    const cr = creditOf[i.id] || 0;
    const isBilled = BILLED.includes(i.status);
    const net = Number(i.grandTotal) - cr;                      // what the customer must pay after credit notes
    const balance = isBilled ? Math.max(0, net - Number(i.amountPaid)) : 0;       // still to be paid
    const refund = isBilled ? Math.max(0, Number(i.amountPaid) - net) : 0;        // we must give back

    if (isBilled) {
      billed += Number(i.grandTotal);
      billedCount += 1;
      credit += cr;
      refundDue += refund;
    }
    if (OPEN.includes(i.status)) outstanding += balance;
    return { ...i, creditTotal: round2(cr), balance: round2(balance), refund: round2(refund) };
  });
  const received = payments.reduce((sum, p) => sum + Number(p.amount), 0);

  res.json({
    success: true,
    data: {
      customer: {
        ...customer.toJSON(),
        stateName: STATES.find((s) => s.code === customer.stateCode)?.name || '',
      },
      stats: {
        invoiceCount: billedCount,
        billed: round2(billed),
        credit: round2(credit),
        net: round2(billed - credit),
        received: round2(received),
        outstanding: round2(outstanding),
        refundDue: round2(refundDue),
      },
      invoices: rows,
      payments: payments.map((p) => ({ ...p, invoiceNumber: numberOf[p.invoiceId] || '' })),
      creditNotes: creditNotes.map((c) => ({ ...c, invoiceNumber: numberOf[c.invoiceId] || '' })),
    },
  });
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
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

  // A customer with invoices cannot be deleted
  const used = await Invoice.count({ where: { customerId: customer.id } });
  if (used) {
    return res.status(400).json({ success: false, message: `This customer has ${used} invoice(s) and cannot be deleted` });
  }

  await customer.destroy();
  res.json({ success: true, message: 'Customer deleted' });
}

module.exports = { listCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };