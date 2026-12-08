const { Op } = require('sequelize');
const { Customer, Invoice, CreditNote, Payment } = require('../models');
const { branchFilter } = require('../utils/branchScope');
const { clean } = require('../utils/validate');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BILLED = ['issued', 'partially_paid', 'paid'];

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "bank_transfer" → "Bank transfer"
function prettyMode(value) {
  const text = String(value || '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------- GET /w/:slug/reports/statement?customerId=3&from=2026-12-01&to=2026-12-31 ----------
// Statement of account: what we billed (debit), what came off (credit notes + payments) and the running balance.
async function getStatement(req, res) {
  const workspaceId = req.workspace.id;
  const now = new Date();

  const customerId = Number(req.query.customerId);
  if (!customerId) {
    return res.status(400).json({ success: false, message: 'Please choose a customer' });
  }
  const customer = await Customer.findOne({ where: { id: customerId, workspaceId } });
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  const from = clean(req.query.from) || localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = clean(req.query.to) || localDate(now);
  if (!DATE_REGEX.test(from) || !DATE_REGEX.test(to)) {
    return res.status(400).json({ success: false, message: 'Dates must look like 2026-12-31' });
  }
  if (from > to) {
    return res.status(400).json({ success: false, message: 'From date cannot be after To date' });
  }

  // Branch staff only see their own branch
  const branchId = branchFilter(req);
  const scope = branchId ? { branchId } : {};

  // Everything up to the end date (older entries make the opening balance)
  const invoices = await Invoice.findAll({
    where: { workspaceId, customerId, ...scope, status: BILLED, invoiceDate: { [Op.lte]: to } },
    attributes: ['id', 'number', 'invoiceDate', 'dueDate', 'grandTotal'],
    raw: true,
  });
  const invoiceIds = invoices.map((i) => i.id);
  const numberOf = Object.fromEntries(invoices.map((i) => [i.id, i.number]));

  let notes = [];
  let payments = [];
  if (invoiceIds.length > 0) {
    notes = await CreditNote.findAll({
      where: { workspaceId, invoiceId: invoiceIds, noteDate: { [Op.lte]: to } },
      attributes: ['id', 'number', 'noteDate', 'invoiceId', 'grandTotal', 'reason'],
      raw: true,
    });
    payments = await Payment.findAll({
      where: { workspaceId, invoiceId: invoiceIds, paymentDate: { [Op.lte]: to } },
      attributes: ['id', 'number', 'paymentDate', 'invoiceId', 'amount', 'mode', 'reference'],
      raw: true,
    });
  }

  // One list of entries. order = what comes first on the same day
  const entries = [];
  for (const i of invoices) {
    entries.push({
      date: String(i.invoiceDate), order: 0, id: i.id, type: 'invoice', ref: i.number,
      description: `Invoice${i.dueDate ? ` (due ${i.dueDate})` : ''}`,
      debit: Number(i.grandTotal), credit: 0,
    });
  }
  for (const n of notes) {
    entries.push({
      date: String(n.noteDate), order: 1, id: n.id, type: 'credit_note', ref: n.number,
      description: `Credit note against ${numberOf[n.invoiceId] || 'invoice'}${n.reason ? ` - ${n.reason}` : ''}`,
      debit: 0, credit: Number(n.grandTotal),
    });
  }
  for (const p of payments) {
    entries.push({
      date: String(p.paymentDate), order: 2, id: p.id, type: 'payment', ref: p.number,
      description: `Payment for ${numberOf[p.invoiceId] || 'invoice'} (${prettyMode(p.mode)}${p.reference ? `, ${p.reference}` : ''})`,
      debit: 0, credit: Number(p.amount),
    });
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.id - b.id);

  // Opening balance = everything before the From date
  let opening = 0;
  let balance = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = [];

  for (const e of entries) {
    if (e.date < from) {
      opening += e.debit - e.credit;
    }
  }
  balance = opening;

  for (const e of entries) {
    if (e.date < from) continue;
    balance += e.debit - e.credit;
    totalDebit += e.debit;
    totalCredit += e.credit;
    rows.push({
      date: e.date,
      type: e.type,
      ref: e.ref,
      description: e.description,
      debit: round2(e.debit),
      credit: round2(e.credit),
      balance: round2(balance),
    });
  }

  res.json({
    success: true,
    data: {
      customer: { id: customer.id, name: customer.name, gstin: customer.gstin, phone: customer.phone, email: customer.email },
      from,
      to,
      opening: round2(opening),
      totalDebit: round2(totalDebit),
      totalCredit: round2(totalCredit),
      closing: round2(balance),
      rows,
    },
  });
}

module.exports = { getStatement };