const { Op, fn, col } = require('sequelize');
const { Invoice, Payment, Customer } = require('../models');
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

  // The last 6 months, oldest first (for the chart)
  const pad = (n) => String(n).padStart(2, '0');
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
      label: d.toLocaleString('en-IN', { month: 'short' }),
      title: d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
    });
  }
  const sixMonthsAgo = `${months[0].key}-01`;
  const monthExpr = fn('DATE_FORMAT', col('invoice_date'), '%Y-%m');

  // Payments of a branch = payments made on that branch's invoices
  const paymentWhere = { workspaceId, paymentDate: thisMonth };
  if (branchId) {
    const rows = await Invoice.findAll({ where: { workspaceId, branchId }, attributes: ['id'] });
    paymentWhere.invoiceId = rows.map((r) => r.id);
  }

  const [
    salesMonth, receivedMonth,
    openTotal, openPaid, openCount,
    overdueTotal, overduePaid, overdueCount,
    draftCount, customerCount,
    recentInvoices, overdueInvoices,
    monthlyRows,
  ] = await Promise.all([
    Invoice.sum('grandTotal', { where: { workspaceId, ...scope, status: BILLED, invoiceDate: thisMonth } }),
    Payment.sum('amount', { where: paymentWhere }),

    Invoice.sum('grandTotal', { where: { workspaceId, ...scope, status: OPEN } }),
    Invoice.sum('amountPaid', { where: { workspaceId, ...scope, status: OPEN } }),
    Invoice.count({ where: { workspaceId, ...scope, status: OPEN } }),

    Invoice.sum('grandTotal', { where: overdueWhere }),
    Invoice.sum('amountPaid', { where: overdueWhere }),
    Invoice.count({ where: overdueWhere }),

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

    Invoice.findAll({
      where: { workspaceId, ...scope, status: BILLED, invoiceDate: { [Op.gte]: sixMonthsAgo } },
      attributes: [[monthExpr, 'ym'], [fn('SUM', col('grand_total')), 'total']],
      group: [monthExpr],
      raw: true,
    }),
  ]);

  // Sales per month (months with no sales = 0)
  const monthly = months.map((m) => {
    const row = monthlyRows.find((r) => r.ym === m.key);
    return { label: m.label, title: m.title, total: money(row?.total) };
  });

  res.json({
    success: true,
    data: {
      branchId,
      monthLabel: now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      salesMonth: money(salesMonth),
      receivedMonth: money(receivedMonth),
      outstanding: money(money(openTotal) - money(openPaid)),
      openCount,
      overdue: money(money(overdueTotal) - money(overduePaid)),
      overdueCount,
      draftCount,
      customerCount,
      monthly,
      recentInvoices,
      overdueInvoices,
    },
  });
}

module.exports = { getDashboard };