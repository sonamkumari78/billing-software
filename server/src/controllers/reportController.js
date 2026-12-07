const { Op } = require('sequelize');
const { Invoice, InvoiceItem, Branch } = require('../models');
const { branchFilter } = require('../utils/branchScope');
const { clean } = require('../utils/validate');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BILLED = ['issued', 'partially_paid', 'paid']; // real sales (no drafts, no cancelled)
const OPEN = ['issued', 'partially_paid'];           // customer still owes money

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// A bucket that adds up invoices
function bucket() {
  return { invoices: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, total: 0, paid: 0 };
}

function addInvoice(b, inv) {
  b.invoices += 1;
  b.taxable += Number(inv.subtotal);
  b.cgst += Number(inv.cgstTotal);
  b.sgst += Number(inv.sgstTotal);
  b.igst += Number(inv.igstTotal);
  b.tax += Number(inv.taxTotal);
  b.total += Number(inv.grandTotal);
  b.paid += Number(inv.amountPaid);
}

// Round only the money fields (keep names, codes and ids as they are) and add the balance
const MONEY_KEYS = ['taxable', 'cgst', 'sgst', 'igst', 'tax', 'total', 'paid'];

function finish(b) {
  const out = { ...b };
  for (const key of MONEY_KEYS) out[key] = round2(b[key]);
  out.balance = round2(out.total - out.paid);
  return out;
}

// ---------- GET /w/:slug/reports?from=2026-12-01&to=2026-12-31&branchId=2 ----------
async function getReports(req, res) {
  const workspaceId = req.workspace.id;
  const now = new Date();

  // Dates (default = this month until today)
  const from = clean(req.query.from) || localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = clean(req.query.to) || localDate(now);
  if (!DATE_REGEX.test(from) || !DATE_REGEX.test(to)) {
    return res.status(400).json({ success: false, message: 'Dates must look like 2026-12-31' });
  }
  if (from > to) {
    return res.status(400).json({ success: false, message: 'From date cannot be after To date' });
  }

  // One branch (staff, or picked by admin) or all branches
  const branchId = branchFilter(req);
  const scope = branchId ? { branchId } : {};

  // ----- Invoices of the period -----
  const invoices = await Invoice.findAll({
    where: { workspaceId, ...scope, status: BILLED, invoiceDate: { [Op.between]: [from, to] } },
    attributes: ['id', 'branchId', 'customerId', 'customerName', 'subtotal', 'cgstTotal', 'sgstTotal', 'igstTotal', 'taxTotal', 'grandTotal', 'amountPaid'],
    raw: true,
  });

  // ----- 1. Branch-wise + company total -----
  const branches = await Branch.findAll({ where: { workspaceId }, attributes: ['id', 'name', 'code', 'isActive'], raw: true });
  const branchMap = new Map();
  for (const b of branches) {
    if (branchId && b.id !== branchId) continue;
    if (b.isActive) branchMap.set(String(b.id), { branchId: b.id, name: b.name, code: b.code, ...bucket() });
  }
  const totals = bucket();

  for (const inv of invoices) {
    const key = inv.branchId ? String(inv.branchId) : 'none';
    if (!branchMap.has(key)) {
      const b = branches.find((x) => x.id === inv.branchId);
      branchMap.set(key, {
        branchId: inv.branchId || null,
        name: b ? b.name : 'No branch (head office)',
        code: b ? b.code : '-',
        ...bucket(),
      });
    }
    addInvoice(branchMap.get(key), inv);
    addInvoice(totals, inv);
  }
  const byBranch = [...branchMap.values()].map(finish).sort((a, b) => b.total - a.total);

  // ----- 2. Sales by customer -----
  const customerMap = new Map();
  for (const inv of invoices) {
    if (!customerMap.has(inv.customerId)) {
      customerMap.set(inv.customerId, { customerId: inv.customerId, name: inv.customerName, ...bucket() });
    }
    addInvoice(customerMap.get(inv.customerId), inv);
  }
  const byCustomer = [...customerMap.values()].map(finish).sort((a, b) => b.total - a.total).slice(0, 50);

  // ----- 3. GST summary by rate (from the invoice lines) -----
  const rateMap = new Map();
  if (invoices.length > 0) {
    const lines = await InvoiceItem.findAll({
      where: { invoiceId: invoices.map((i) => i.id) },
      attributes: ['taxRate', 'taxableAmount', 'cgst', 'sgst', 'igst'],
      raw: true,
    });
    for (const l of lines) {
      const rate = Number(l.taxRate);
      if (!rateMap.has(rate)) rateMap.set(rate, { rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 });
      const r = rateMap.get(rate);
      r.taxable += Number(l.taxableAmount);
      r.cgst += Number(l.cgst);
      r.sgst += Number(l.sgst);
      r.igst += Number(l.igst);
    }
  }
  const byRate = [...rateMap.values()]
    .map((r) => ({
      rate: r.rate,
      taxable: round2(r.taxable),
      cgst: round2(r.cgst),
      sgst: round2(r.sgst),
      igst: round2(r.igst),
      tax: round2(r.cgst + r.sgst + r.igst),
    }))
    .sort((a, b) => a.rate - b.rate);

  // ----- 4. Outstanding (all unpaid invoices, any date) -----
  const open = await Invoice.findAll({
    where: { workspaceId, ...scope, status: OPEN },
    attributes: ['customerId', 'customerName', 'dueDate', 'grandTotal', 'amountPaid'],
    raw: true,
  });
  const todayStr = localDate(now);
  const owe = new Map();
  let oweTotal = 0;
  let oweOverdue = 0;
  for (const inv of open) {
    const balance = Number(inv.grandTotal) - Number(inv.amountPaid);
    const late = inv.dueDate && inv.dueDate < todayStr;
    if (!owe.has(inv.customerId)) {
      owe.set(inv.customerId, { customerId: inv.customerId, name: inv.customerName, invoices: 0, balance: 0, overdue: 0 });
    }
    const o = owe.get(inv.customerId);
    o.invoices += 1;
    o.balance += balance;
    if (late) o.overdue += balance;
    oweTotal += balance;
    if (late) oweOverdue += balance;
  }
  const outstanding = [...owe.values()]
    .map((o) => ({ ...o, balance: round2(o.balance), overdue: round2(o.overdue) }))
    .sort((a, b) => b.balance - a.balance);

  res.json({
    success: true,
    data: {
      from,
      to,
      branchId,
      totals: finish(totals),
      byBranch,
      byCustomer,
      byRate,
      outstanding,
      outstandingTotal: round2(oweTotal),
      outstandingOverdue: round2(oweOverdue),
    },
  });
}

module.exports = { getReports };