const { Op } = require('sequelize');
const { Invoice, InvoiceItem, Payment, Customer, CreditNote } = require('../models');
const { branchFilter } = require('../utils/branchScope');

// Today's date as "2026-12-04"
function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// SUM gives null when there are no rows → make it 0
function money(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

// Credit notes added up per invoice → { invoiceId: total }
async function creditTotals(workspaceId, invoiceIds) {
  const map = {};
  if (invoiceIds.length === 0) return map;
  const rows = await CreditNote.findAll({
    where: { workspaceId, invoiceId: invoiceIds },
    attributes: ['invoiceId', 'grandTotal'],
    raw: true,
  });
  for (const r of rows) map[r.invoiceId] = (map[r.invoiceId] || 0) + Number(r.grandTotal);
  return map;
}

// ---------- GET /w/:slug/dashboard?branchId=2 ----------
async function getDashboard(req, res) {
  const workspaceId = req.workspace.id;

  // One branch, or all branches (null)
  const branchId = branchFilter(req);
  const scope = branchId ? { branchId } : {};

  const now = new Date();
  const today = localDate(now);
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const nextMonthStart = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const thisMonth = { [Op.gte]: monthStart, [Op.lt]: nextMonthStart };

  const BILLED = ['issued', 'partially_paid', 'paid']; // real sales
  const OPEN = ['issued', 'partially_paid'];           // customer still owes money
  const overdueWhere = { workspaceId, ...scope, status: OPEN, dueDate: { [Op.lt]: today } };

  // The last 12 months, oldest first (for the chart)
  const pad = (n) => String(n).padStart(2, '0');
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
      label: d.toLocaleString('en-IN', { month: 'short' }),
      title: d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
    });
  }
  const yearAgo = `${months[0].key}-01`;

  // Payments of a branch = payments made on that branch's invoices
  const paymentWhere = { workspaceId, paymentDate: thisMonth };
  if (branchId) {
    const rows = await Invoice.findAll({ where: { workspaceId, branchId }, attributes: ['id'] });
    paymentWhere.invoiceId = rows.map((r) => r.id);
  }

  // Payments of the last 12 months (for sales vs collections)
  const yearPayWhere = { workspaceId, paymentDate: { [Op.gte]: yearAgo } };
  if (paymentWhere.invoiceId) yearPayWhere.invoiceId = paymentWhere.invoiceId;
  const yearPayments = await Payment.findAll({ where: yearPayWhere, attributes: ['paymentDate', 'amount'], raw: true });

  const [
    receivedMonth,
    openInvoices, overdueRows,
    draftCount, customerCount,
    recentInvoices, overdueInvoices,
    soldRows,
  ] = await Promise.all([
    Payment.sum('amount', { where: paymentWhere }),

    Invoice.findAll({
      where: { workspaceId, ...scope, status: OPEN },
      attributes: ['id', 'grandTotal', 'amountPaid'],
      raw: true,
    }),
    Invoice.findAll({
      where: overdueWhere,
      attributes: ['id', 'grandTotal', 'amountPaid'],
      raw: true,
    }),

    Invoice.count({ where: { workspaceId, ...scope, status: 'draft' } }),
    Customer.count({ where: { workspaceId } }), // customers are shared by all branches

    Invoice.findAll({
      where: { workspaceId, ...scope },
      attributes: ['id', 'number', 'status', 'customerName', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
      order: [['id', 'DESC']],
      limit: 5,
    }),
    Invoice.findAll({
      where: overdueWhere,
      attributes: ['id', 'number', 'status', 'customerName', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
      order: [['dueDate', 'ASC']],
      limit: 5,
    }),

    // Every sale of the last 12 months (we add them up below, after taking credit notes off)
    Invoice.findAll({
      where: { workspaceId, ...scope, status: BILLED, invoiceDate: { [Op.gte]: yearAgo } },
      attributes: ['id', 'invoiceDate', 'grandTotal', 'customerId', 'customerName'],
      raw: true,
    }),
  ]);

  // Credit notes of the invoices we need
  const credit = await creditTotals(workspaceId, [
    ...soldRows.map((r) => r.id),
    ...openInvoices.map((r) => r.id),
    ...overdueRows.map((r) => r.id),
  ]);

  // Net amount still owed on a list of invoices (total - credit notes - paid)
  function owed(rows) {
    let total = 0;
    let count = 0;
    for (const r of rows) {
      const balance = Number(r.grandTotal) - (credit[r.id] || 0) - Number(r.amountPaid);
      if (balance > 0.005) {
        total += balance;
        count += 1;
      }
    }
    return { total: money(total), count };
  }
  const open = owed(openInvoices);
  const late = owed(overdueRows);

  // Sales per month = invoices - credit notes (months with no sales = 0)
  // Also: sales per customer (for the Top 5 customers list)
  const perMonth = {};
  const perCustomer = {};
  let salesMonth = 0;
  for (const r of soldRows) {
    const net = Number(r.grandTotal) - (credit[r.id] || 0);
    const ym = String(r.invoiceDate).slice(0, 7); // "2026-12"
    perMonth[ym] = (perMonth[ym] || 0) + net;
    if (r.invoiceDate >= monthStart && r.invoiceDate < nextMonthStart) salesMonth += net;

    if (!perCustomer[r.customerId]) {
      perCustomer[r.customerId] = { customerId: r.customerId, name: r.customerName, invoices: 0, total: 0 };
    }
    perCustomer[r.customerId].invoices += 1;
    perCustomer[r.customerId].total += net;
  }
  const receivedPerMonth = {};
  for (const p of yearPayments) {
    const ym = String(p.paymentDate).slice(0, 7);
    receivedPerMonth[ym] = (receivedPerMonth[ym] || 0) + Number(p.amount);
  }
  const monthly = months.map((m) => ({
    label: m.label,
    title: m.title,
    total: money(perMonth[m.key]),
    received: money(receivedPerMonth[m.key]),
  }));

  // Top 5 customers (last 12 months)
  const topCustomers = Object.values(perCustomer)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)
    .map((c) => ({ ...c, total: money(c.total) }));

  // Top 5 items = the lines of those same invoices, added up per item NAME
  // (the same product typed by hand or picked from the list is one row)
  const lineRows = soldRows.length === 0 ? [] : await InvoiceItem.findAll({
    where: { invoiceId: soldRows.map((r) => r.id) },
    attributes: ['itemId', 'description', 'unit', 'quantity', 'taxableAmount'],
    raw: true,
  });
  const perItem = {};
  for (const l of lineRows) {
    const name = String(l.description || '').trim();
    const key = name.toLowerCase();
    if (!perItem[key]) perItem[key] = { name, unit: l.unit, quantity: 0, total: 0 };
    if (!perItem[key].unit && l.unit) perItem[key].unit = l.unit;
    perItem[key].quantity += Number(l.quantity);
    perItem[key].total += Number(l.taxableAmount);
  }
  const topItems = Object.values(perItem)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)
    .map((i) => ({ ...i, quantity: Math.round(i.quantity * 1000) / 1000, total: money(i.total) }));

  res.json({
    success: true,
    data: {
      branchId,
      monthLabel: now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      salesMonth: money(salesMonth),
      receivedMonth: money(receivedMonth),
      outstanding: open.total,
      openCount: open.count,
      overdue: late.total,
      overdueCount: late.count,
      draftCount,
      customerCount,
      monthly,
      topCustomers,
      topItems,
      recentInvoices,
      overdueInvoices,
    },
  });
}

module.exports = { getDashboard };
