const bcrypt = require('bcryptjs');
const {
  User, Workspace, Customer, Invoice, InvoiceItem, Payment, Branch, BusinessProfile,
} = require('../models');
const { getTheme } = require('../config/theme');
const { getTemplateFor } = require('./invoiceTemplateController');
const { STATES } = require('../config/states');

// A customer never sees drafts or cancelled invoices
const VISIBLE = ['issued', 'partially_paid', 'paid'];

function stateName(code) {
  return STATES.find((s) => s.code === code)?.name || '';
}

// Finds the company + this logged-in person's customer records in it
async function findMine(req) {
  const workspace = await Workspace.findOne({ where: { slug: req.params.slug, status: 'active' } });
  if (!workspace) return {};

  const customers = await Customer.findAll({
    where: { workspaceId: workspace.id, email: req.user.email, isActive: true },
  });
  if (customers.length === 0) return {};

  return { workspace, customerIds: customers.map((c) => c.id) };
}

function workspaceInfo(w) {
  return { name: w.name, slug: w.slug, theme: getTheme(w.theme) };
}

// ---------- GET /portal/companies : every company this person buys from ----------
async function myCompanies(req, res) {
  const customers = await Customer.findAll({
    where: { email: req.user.email, isActive: true },
    include: [{ model: Workspace, where: { status: 'active' } }],
  });

  const byCompany = new Map();
  customers.forEach((c) => {
    if (!byCompany.has(c.workspaceId)) byCompany.set(c.workspaceId, { workspace: c.Workspace, ids: [] });
    byCompany.get(c.workspaceId).ids.push(c.id);
  });

  const data = [];
  for (const { workspace, ids } of byCompany.values()) {
    const invoices = await Invoice.findAll({
      where: { workspaceId: workspace.id, customerId: ids, status: VISIBLE },
      attributes: ['status', 'grandTotal', 'amountPaid'],
    });
    const outstanding = invoices
      .filter((i) => i.status !== 'paid')
      .reduce((sum, i) => sum + (Number(i.grandTotal) - Number(i.amountPaid)), 0);

    data.push({
      ...workspaceInfo(workspace),
      invoices: invoices.length,
      outstanding: Math.round(outstanding * 100) / 100,
    });
  }

  res.json({ success: true, data });
}

// ---------- GET /portal/:slug/invoices ----------
async function myInvoices(req, res) {
  const { workspace, customerIds } = await findMine(req);
  if (!workspace) return res.status(404).json({ success: false, message: 'Company not found' });

  const invoices = await Invoice.findAll({
    where: { workspaceId: workspace.id, customerId: customerIds, status: VISIBLE },
    attributes: ['id', 'number', 'status', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
    order: [['invoiceDate', 'DESC'], ['id', 'DESC']],
  });

  res.json({ success: true, workspace: workspaceInfo(workspace), data: invoices });
}

// ---------- GET /portal/:slug/invoices/:id : same shape as the shop's invoice view ----------
async function myInvoice(req, res) {
  const { workspace, customerIds } = await findMine(req);
  if (!workspace) return res.status(404).json({ success: false, message: 'Company not found' });

  const invoice = await Invoice.findOne({
    where: { id: req.params.id, workspaceId: workspace.id, customerId: customerIds, status: VISIBLE },
    include: [{ model: InvoiceItem, as: 'lines' }],
    order: [[{ model: InvoiceItem, as: 'lines' }, 'id', 'ASC']],
  });
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const profile = await BusinessProfile.findOne({ where: { workspaceId: workspace.id } });
  const payments = await Payment.findAll({
    where: { invoiceId: invoice.id },
    order: [['paymentDate', 'ASC'], ['id', 'ASC']],
  });
  const branch = invoice.branchId
    ? await Branch.findOne({ where: { id: invoice.branchId, workspaceId: workspace.id } })
    : null;
  const template = await getTemplateFor(workspace.id);

  res.json({
    success: true,
    workspace: workspaceInfo(workspace),
    data: {
      invoice,
      payments,
      branch: branch ? { ...branch.toJSON(), stateName: stateName(branch.stateCode) } : null,
      template,
      business: profile ? { ...profile.toJSON(), stateName: stateName(profile.stateCode) } : null,
      placeOfSupplyName: stateName(invoice.placeOfSupply),
    },
  });
}

// ---------- GET /portal/:slug/payments ----------
async function myPayments(req, res) {
  const { workspace, customerIds } = await findMine(req);
  if (!workspace) return res.status(404).json({ success: false, message: 'Company not found' });

  const payments = await Payment.findAll({
    where: { workspaceId: workspace.id, customerId: customerIds },
    include: [{ model: Invoice, attributes: ['number'] }],
    order: [['paymentDate', 'DESC'], ['id', 'DESC']],
  });

  res.json({
    success: true,
    workspace: workspaceInfo(workspace),
    data: payments.map((p) => ({
      id: p.id,
      number: p.number,
      paymentDate: p.paymentDate,
      amount: p.amount,
      mode: p.mode,
      invoiceNumber: p.Invoice?.number || '',
    })),
  });
}

// ---------- POST /w/:slug/customers/:id/portal-access  (company admin) body: { password } ----------
async function grantAccess(req, res) {
  const customer = await Customer.findOne({
    where: { id: req.params.id, workspaceId: req.workspace.id },
  });
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
  if (!customer.email) {
    return res.status(400).json({ success: false, message: 'This customer has no email. Add an email first.' });
  }

  // One person, one login, even if they buy from many companies
  const existing = await User.findOne({ where: { email: customer.email } });
  if (existing) {
    return res.json({
      success: true,
      existing: true,
      message: `${customer.email} already has a login. The customer can use the same login to see ${req.workspace.name}.`,
    });
  }

  const { password } = req.body || {};
  if (!password || String(password).length < 8) {
    return res.status(400).json({ success: false, message: 'Give a password of at least 8 characters' });
  }

  await User.create({
    name: customer.name,
    email: customer.email,
    passwordHash: await bcrypt.hash(String(password), 10),
  });

  res.status(201).json({
    success: true,
    existing: false,
    message: `Portal login created for ${customer.email}`,
  });
}

module.exports = { myCompanies, myInvoices, myInvoice, myPayments, grantAccess };