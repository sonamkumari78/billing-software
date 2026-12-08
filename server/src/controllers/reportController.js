const { Op } = require('sequelize');
const { Invoice, InvoiceItem, Branch, CreditNote, CreditNoteItem, Payment, Option } = require('../models');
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

// Add one invoice, and take away its credit notes (cr) so the numbers are NET
function addInvoice(b, inv, cr) {
  const c = cr || {};
  b.invoices += 1;
  b.taxable += Number(inv.subtotal) - Number(c.subtotal || 0);
  b.cgst += Number(inv.cgstTotal) - Number(c.cgstTotal || 0);
  b.sgst += Number(inv.sgstTotal) - Number(c.sgstTotal || 0);
  b.igst += Number(inv.igstTotal) - Number(c.igstTotal || 0);
  b.tax += Number(inv.taxTotal) - Number(c.taxTotal || 0);
  b.total += Number(inv.grandTotal) - Number(c.grandTotal || 0);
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

// Credit notes of these invoices, added up per invoice → { invoiceId: { subtotal, cgstTotal, ... grandTotal } }
async function creditsOf(workspaceId, invoiceIds) {
  const map = {};
  if (invoiceIds.length === 0) return { map, noteIds: [] };

  const rows = await CreditNote.findAll({
    where: { workspaceId, invoiceId: invoiceIds },
    attributes: ['id', 'invoiceId', 'subtotal', 'cgstTotal', 'sgstTotal', 'igstTotal', 'taxTotal', 'grandTotal'],
    raw: true,
  });
  for (const r of rows) {
    if (!map[r.invoiceId]) map[r.invoiceId] = { subtotal: 0, cgstTotal: 0, sgstTotal: 0, igstTotal: 0, taxTotal: 0, grandTotal: 0 };
    const m = map[r.invoiceId];
    m.subtotal += Number(r.subtotal);
    m.cgstTotal += Number(r.cgstTotal);
    m.sgstTotal += Number(r.sgstTotal);
    m.igstTotal += Number(r.igstTotal);
    m.taxTotal += Number(r.taxTotal);
    m.grandTotal += Number(r.grandTotal);
  }
  return { map, noteIds: rows.map((r) => r.id) };
}

// How many days past the due date? (0 or less = not due yet)
function daysPast(dateStr, todayStr) {
  const a = new Date(`${todayStr}T00:00:00`).getTime();
  const b = new Date(`${dateStr}T00:00:00`).getTime();
  return Math.floor((a - b) / 86400000);
}

// Which ageing column does this invoice go into?
function ageKey(days) {
  if (days <= 0) return 'current';
  if (days <= 30) return 'd30';
  if (days <= 60) return 'd60';
  if (days <= 90) return 'd90';
  return 'd90plus';
}

// "bank_transfer" → "Bank transfer" (when the company's list has no label for it)
function prettyMode(value) {
  const text = String(value || '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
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
    attributes: ['id', 'branchId', 'customerId', 'customerName', 'customerGstin', 'subtotal', 'cgstTotal', 'sgstTotal', 'igstTotal', 'taxTotal', 'grandTotal', 'amountPaid'],
    raw: true,
  });

  // Credit notes of those invoices (taken off the invoice they belong to)
  const credits = await creditsOf(workspaceId, invoices.map((i) => i.id));
  const creditMap = credits.map;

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
    addInvoice(branchMap.get(key), inv, creditMap[inv.id]);
    addInvoice(totals, inv, creditMap[inv.id]);
  }
  const byBranch = [...branchMap.values()].map(finish).sort((a, b) => b.total - a.total);

  // ----- 2. Sales by customer -----
  const customerMap = new Map();
  for (const inv of invoices) {
    if (!customerMap.has(inv.customerId)) {
      customerMap.set(inv.customerId, { customerId: inv.customerId, name: inv.customerName, ...bucket() });
    }
    addInvoice(customerMap.get(inv.customerId), inv, creditMap[inv.id]);
  }
  const byCustomer = [...customerMap.values()].map(finish).sort((a, b) => b.total - a.total).slice(0, 50);

  // ----- 2b. B2B (customer has a GSTIN) and B2C (no GSTIN) -----
  const b2b = bucket();
  const b2c = bucket();
  const b2bMap = new Map();
  for (const inv of invoices) {
    if (inv.customerGstin) {
      addInvoice(b2b, inv, creditMap[inv.id]);
      if (!b2bMap.has(inv.customerId)) {
        b2bMap.set(inv.customerId, { customerId: inv.customerId, name: inv.customerName, gstin: inv.customerGstin, ...bucket() });
      }
      addInvoice(b2bMap.get(inv.customerId), inv, creditMap[inv.id]);
    } else {
      addInvoice(b2c, inv, creditMap[inv.id]);
    }
  }
  const b2bCustomers = [...b2bMap.values()].map(finish).sort((a, b) => b.total - a.total);

  // ----- 3. GST summary by rate (invoice lines minus credit note lines) -----
  const rateMap = new Map();
  function addToRate(l, sign) {
    const rate = Number(l.taxRate);
    if (!rateMap.has(rate)) rateMap.set(rate, { rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 });
    const r = rateMap.get(rate);
    r.taxable += sign * Number(l.taxableAmount);
    r.cgst += sign * Number(l.cgst);
    r.sgst += sign * Number(l.sgst);
    r.igst += sign * Number(l.igst);
  }

  // ----- 3b. Item-wise sales (same invoice lines, added up per item name) -----
  const itemMap = new Map();

  if (invoices.length > 0) {
    const lines = await InvoiceItem.findAll({
      where: { invoiceId: invoices.map((i) => i.id) },
      attributes: ['description', 'unit', 'quantity', 'taxRate', 'taxableAmount', 'cgst', 'sgst', 'igst', 'lineTotal'],
      raw: true,
    });
    for (const l of lines) {
      addToRate(l, 1);

      const name = String(l.description || '').trim();
      const key = name.toLowerCase();
      if (!itemMap.has(key)) itemMap.set(key, { name, unit: l.unit || '', quantity: 0, taxable: 0, tax: 0, total: 0 });
      const it = itemMap.get(key);
      if (!it.unit && l.unit) it.unit = l.unit;
      it.quantity += Number(l.quantity);
      it.taxable += Number(l.taxableAmount);
      it.tax += Number(l.cgst) + Number(l.sgst) + Number(l.igst);
      it.total += Number(l.lineTotal);
    }
  }
  const items = [...itemMap.values()]
    .map((i) => ({
      name: i.name,
      unit: i.unit,
      quantity: Math.round(i.quantity * 1000) / 1000,
      taxable: round2(i.taxable),
      tax: round2(i.tax),
      total: round2(i.total),
    }))
    .sort((a, b) => b.total - a.total);
  if (credits.noteIds.length > 0) {
    const creditLines = await CreditNoteItem.findAll({
      where: { creditNoteId: credits.noteIds },
      attributes: ['taxRate', 'taxableAmount', 'cgst', 'sgst', 'igst'],
      raw: true,
    });
    for (const l of creditLines) addToRate(l, -1);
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

  // ----- 4. Outstanding + ageing (all unpaid invoices, any date) -----
  const open = await Invoice.findAll({
    where: { workspaceId, ...scope, status: OPEN },
    attributes: ['id', 'customerId', 'customerName', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
    raw: true,
  });
  const openCredits = (await creditsOf(workspaceId, open.map((i) => i.id))).map;

  const todayStr = localDate(now);
  const owe = new Map();
  let oweTotal = 0;
  let oweOverdue = 0;
  const ageing = { current: 0, d30: 0, d60: 0, d90: 0, d90plus: 0 };

  for (const inv of open) {
    const credit = openCredits[inv.id] ? openCredits[inv.id].grandTotal : 0;
    const balance = Number(inv.grandTotal) - credit - Number(inv.amountPaid);
    if (balance <= 0.005) continue; // fully credited / nothing owed

    const days = daysPast(inv.dueDate || inv.invoiceDate, todayStr);
    const key = ageKey(days);
    const late = days > 0;

    if (!owe.has(inv.customerId)) {
      owe.set(inv.customerId, {
        customerId: inv.customerId, name: inv.customerName, invoices: 0, balance: 0, overdue: 0,
        current: 0, d30: 0, d60: 0, d90: 0, d90plus: 0,
      });
    }
    const o = owe.get(inv.customerId);
    o.invoices += 1;
    o.balance += balance;
    o[key] += balance;
    if (late) o.overdue += balance;

    ageing[key] += balance;
    oweTotal += balance;
    if (late) oweOverdue += balance;
  }
  const outstanding = [...owe.values()]
    .map((o) => ({
      ...o,
      balance: round2(o.balance),
      overdue: round2(o.overdue),
      current: round2(o.current),
      d30: round2(o.d30),
      d60: round2(o.d60),
      d90: round2(o.d90),
      d90plus: round2(o.d90plus),
    }))
    .sort((a, b) => b.balance - a.balance);

  // ----- 5. Payments received in the period (by payment mode) -----
  const payWhere = { workspaceId, paymentDate: { [Op.between]: [from, to] } };
  if (branchId) {
    const branchInvoices = await Invoice.findAll({ where: { workspaceId, branchId }, attributes: ['id'], raw: true });
    payWhere.invoiceId = branchInvoices.map((r) => r.id);
  }
  const payRows = await Payment.findAll({
    where: payWhere,
    include: [{ model: Invoice, attributes: ['id', 'number', 'customerName'] }],
    order: [['paymentDate', 'DESC'], ['id', 'DESC']],
    limit: 1000,
  });
  const modeOptions = await Option.findAll({
    where: { workspaceId, kind: 'payment_mode' },
    attributes: ['value', 'label'],
    raw: true,
  });
  const labelOf = Object.fromEntries(modeOptions.map((m) => [m.value, m.label]));

  const modeMap = new Map();
  let payTotal = 0;
  for (const p of payRows) {
    const amount = Number(p.amount);
    payTotal += amount;
    if (!modeMap.has(p.mode)) {
      modeMap.set(p.mode, { mode: p.mode, label: labelOf[p.mode] || prettyMode(p.mode), count: 0, amount: 0 });
    }
    const m = modeMap.get(p.mode);
    m.count += 1;
    m.amount += amount;
  }
  const payments = {
    total: round2(payTotal),
    count: payRows.length,
    byMode: [...modeMap.values()].map((m) => ({ ...m, amount: round2(m.amount) })).sort((a, b) => b.amount - a.amount),
    list: payRows.slice(0, 200).map((p) => ({
      id: p.id,
      number: p.number,
      paymentDate: p.paymentDate,
      amount: Number(p.amount),
      mode: p.mode,
      modeLabel: labelOf[p.mode] || prettyMode(p.mode),
      invoiceId: p.invoiceId,
      invoiceNumber: p.Invoice ? p.Invoice.number : '',
      customerName: p.Invoice ? p.Invoice.customerName : '',
    })),
  };

  res.json({
    success: true,
    data: {
      from,
      to,
      branchId,
      totals: finish(totals),
      byBranch,
      byCustomer,
      b2b: finish(b2b),
      b2c: finish(b2c),
      b2bCustomers,
      items,
      byRate,
      outstanding,
      outstandingTotal: round2(oweTotal),
      outstandingOverdue: round2(oweOverdue),
      ageing: {
        current: round2(ageing.current),
        d30: round2(ageing.d30),
        d60: round2(ageing.d60),
        d90: round2(ageing.d90),
        d90plus: round2(ageing.d90plus),
      },
      payments,
    },
  });
}

module.exports = { getReports };