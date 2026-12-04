const { Op } = require('sequelize');
const { Invoice, Payment, Customer } = require('../models');

// Today's date as "2026-12-04"
function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// SUM gives null when there are no rows → make it 0
function money(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

// ---------- GET /w/:slug/dashboard ----------
async function getDashboard(req, res) {
  const workspaceId = req.workspace.id;

  const now = new Date();
  const today = localDate(now);
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const nextMonthStart = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const thisMonth = { [Op.gte]: monthStart, [Op.lt]: nextMonthStart };

  const BILLED = ['issued', 'partially_paid', 'paid']; // real sales
  const OPEN = ['issued', 'partially_paid'];           // customer still owes money
  const overdueWhere = { workspaceId, status: OPEN, dueDate: { [Op.lt]: today } };

  const [
    salesMonth, receivedMonth,
    openTotal, openPaid, openCount,
    overdueTotal, overduePaid, overdueCount,
    draftCount, customerCount,
    recentInvoices, overdueInvoices,
  ] = await Promise.all([
    Invoice.sum('grandTotal', { where: { workspaceId, status: BILLED, invoiceDate: thisMonth } }),
    Payment.sum('amount', { where: { workspaceId, paymentDate: thisMonth } }),

    Invoice.sum('grandTotal', { where: { workspaceId, status: OPEN } }),
    Invoice.sum('amountPaid', { where: { workspaceId, status: OPEN } }),
    Invoice.count({ where: { workspaceId, status: OPEN } }),

    Invoice.sum('grandTotal', { where: overdueWhere }),
    Invoice.sum('amountPaid', { where: overdueWhere }),
    Invoice.count({ where: overdueWhere }),

    Invoice.count({ where: { workspaceId, status: 'draft' } }),
    Customer.count({ where: { workspaceId } }),

    Invoice.findAll({
      where: { workspaceId },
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
  ]);

  res.json({
    success: true,
    data: {
      monthLabel: now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      salesMonth: money(salesMonth),
      receivedMonth: money(receivedMonth),
      outstanding: money(money(openTotal) - money(openPaid)),
      openCount,
      overdue: money(money(overdueTotal) - money(overduePaid)),
      overdueCount,
      draftCount,
      customerCount,
      recentInvoices,
      overdueInvoices,
    },
  });
}

module.exports = { getDashboard };