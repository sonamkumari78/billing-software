const { Op } = require('sequelize');
const { sequelize, Payment, Invoice, NumberSeries, CreditNote, Option } = require('../models');
const { ensureDefaults } = require('./settingsController');
const { ensureOptionDefaults } = require('./optionController');
const { round2 } = require('../utils/gst');
const { clean } = require('../utils/validate');
const { logAudit } = require('../utils/audit');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Error with an HTTP status, e.g. fail('Not found', 404)
function fail(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function handleError(err, res) {
  if (err.status) return res.status(err.status).json({ success: false, message: err.message });
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      success: false,
      message: 'This receipt number already exists. Increase "Next number" for Payment receipt in Settings → Numbering.',
    });
  }
  throw err; // anything else → 500
}

// Next receipt number (locked so two people can't get the same number)
async function takeNextNumber(workspaceId, docType, t) {
  const series = await NumberSeries.findOne({
    where: { workspaceId, docType },
    transaction: t,
    lock: t.LOCK.UPDATE,
  });
  const number = series.prefix + String(series.nextNumber).padStart(series.padding, '0');
  await series.update({ nextNumber: series.nextNumber + 1 }, { transaction: t });
  return number;
}

// Total of credit notes made on this invoice
async function creditOf(invoiceId, t) {
  return round2(Number(await CreditNote.sum('grandTotal', { where: { invoiceId }, transaction: t })) || 0);
}

// How much is paid (after credit notes) → which status
function statusFor(invoice, amountPaid, credit = 0) {
  const net = round2(Number(invoice.grandTotal) - credit);
  if (amountPaid <= 0) return 'issued';
  if (amountPaid >= net) return 'paid';
  return 'partially_paid';
}

// ---------- GET /w/:slug/payments?q=ravi ----------
async function listPayments(req, res) {
  const q = clean(req.query.q);
  const where = { workspaceId: req.workspace.id };

  if (q) {
    const like = { [Op.like]: `%${q}%` };
    // invoices whose number or customer name matches
    const invoices = await Invoice.findAll({
      where: { workspaceId: req.workspace.id, [Op.or]: [{ number: like }, { customerName: like }] },
      attributes: ['id'],
    });
    where[Op.or] = [
      { number: like },
      { reference: like },
      { invoiceId: invoices.map((i) => i.id) },
    ];
  }

  const payments = await Payment.findAll({
    where,
    include: [{ model: Invoice, attributes: ['id', 'number', 'customerName'] }],
    order: [['paymentDate', 'DESC'], ['id', 'DESC']],
    limit: 500,
  });
  res.json({ success: true, data: payments });
}

// ---------- POST /w/:slug/payments ----------
async function createPayment(req, res) {
  const b = req.body || {};
  const invoiceId = Number(b.invoiceId);
  const amount = round2(Number(b.amount));
  const paymentDate = clean(b.paymentDate);
  const mode = clean(b.mode) || 'cash';
  const reference = clean(b.reference).slice(0, 100);
  const notes = clean(b.notes).slice(0, 255);

  if (!invoiceId) return res.status(400).json({ success: false, message: 'Invoice is required' });
  if (!(amount > 0)) return res.status(400).json({ success: false, message: 'Amount must be more than 0' });
  if (!DATE_REGEX.test(paymentDate)) return res.status(400).json({ success: false, message: 'Payment date is required' });

  await ensureDefaults(req.workspace); // makes sure the "payment" number series exists
  await ensureOptionDefaults(req.workspace); // makes sure the payment modes list exists

  // The mode must be one this company has turned on (Settings → Payment modes & units)
  const modeOk = await Option.findOne({
    where: { workspaceId: req.workspace.id, kind: 'payment_mode', value: mode, isActive: true },
  });
  if (!modeOk) return res.status(400).json({ success: false, message: 'Payment mode is not valid' });

  try {
    const payment = await sequelize.transaction(async (t) => {
      // Lock the invoice so two payments at the same time can't overpay it
      const invoice = await Invoice.findOne({
        where: { id: invoiceId, workspaceId: req.workspace.id },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!invoice) throw fail('Invoice not found', 404);
      if (!['issued', 'partially_paid'].includes(invoice.status)) {
        throw fail('Payments can only be recorded for unpaid or partially paid invoices');
      }

      const credit = await creditOf(invoice.id, t);
      const balance = round2(Number(invoice.grandTotal) - credit - Number(invoice.amountPaid));
      if (amount > balance) throw fail(`Amount is more than the balance due (₹${balance.toFixed(2)})`);
      if (paymentDate < invoice.invoiceDate) throw fail('Payment date cannot be before the invoice date');

      const number = await takeNextNumber(req.workspace.id, 'payment', t);
      const created = await Payment.create({
        workspaceId: req.workspace.id,
        number,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        paymentDate,
        amount,
        mode,
        reference: reference || null,
        notes: notes || null,
        createdBy: req.user.id,
      }, { transaction: t });

      // Update the invoice: amount paid + status
      const newPaid = round2(Number(invoice.amountPaid) + amount);
      await invoice.update({ amountPaid: newPaid, status: statusFor(invoice, newPaid, credit) }, { transaction: t });

      return created;
    });

    await logAudit(req, 'payment.created', 'payment', payment.id, payment.number, `Amount ${payment.amount} (${payment.mode})`);
    res.status(201).json({ success: true, message: `Payment ${payment.number} recorded`, data: payment });
  } catch (err) {
    return handleError(err, res);
  }
}

// ---------- POST /w/:slug/payments/customer ----------
// ONE payment from a customer, shared over their unpaid invoices (oldest invoice first).
// body: { customerId, amount, paymentDate, mode, reference, notes }
// It saves one receipt per invoice it pays, all with the same reference, in one transaction.
async function receiveFromCustomer(req, res) {
  const b = req.body || {};
  const customerId = Number(b.customerId);
  const amount = round2(Number(b.amount));
  const paymentDate = clean(b.paymentDate);
  const mode = clean(b.mode) || 'cash';
  const reference = clean(b.reference).slice(0, 100);
  const notes = clean(b.notes).slice(0, 255);

  if (!customerId) return res.status(400).json({ success: false, message: 'Customer is required' });
  if (!(amount > 0)) return res.status(400).json({ success: false, message: 'Amount must be more than 0' });
  if (!DATE_REGEX.test(paymentDate)) return res.status(400).json({ success: false, message: 'Payment date is required' });

  await ensureDefaults(req.workspace);
  await ensureOptionDefaults(req.workspace);

  const modeOk = await Option.findOne({
    where: { workspaceId: req.workspace.id, kind: 'payment_mode', value: mode, isActive: true },
  });
  if (!modeOk) return res.status(400).json({ success: false, message: 'Payment mode is not valid' });

  try {
    const made = await sequelize.transaction(async (t) => {
      // The customer's unpaid invoices of THIS company (branch staff: only their branch), oldest first
      const where = { workspaceId: req.workspace.id, customerId, status: ['issued', 'partially_paid'] };
      if (req.member.branchId) where.branchId = req.member.branchId;

      const invoices = await Invoice.findAll({
        where,
        order: [['invoiceDate', 'ASC'], ['id', 'ASC']],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      // What each invoice still needs (a payment cannot be dated before the invoice)
      const open = [];
      let totalDue = 0;
      for (const inv of invoices) {
        const credit = await creditOf(inv.id, t);
        const balance = round2(Number(inv.grandTotal) - credit - Number(inv.amountPaid));
        if (balance > 0.005 && paymentDate >= inv.invoiceDate) {
          open.push({ inv, credit, balance });
          totalDue = round2(totalDue + balance);
        }
      }
      if (open.length === 0) throw fail('This customer has no unpaid invoices for that payment date');
      if (amount > totalDue) throw fail(`Amount is more than the customer owes (₹${totalDue.toFixed(2)})`);

      // Pay the oldest invoice first, then the next ...
      let left = amount;
      const done = [];
      for (const row of open) {
        if (left <= 0.005) break;
        const part = round2(Math.min(left, row.balance));

        const number = await takeNextNumber(req.workspace.id, 'payment', t);
        const payment = await Payment.create({
          workspaceId: req.workspace.id,
          number,
          invoiceId: row.inv.id,
          customerId,
          paymentDate,
          amount: part,
          mode,
          reference: reference || null,
          notes: notes || null,
          createdBy: req.user.id,
        }, { transaction: t });

        const newPaid = round2(Number(row.inv.amountPaid) + part);
        await row.inv.update({ amountPaid: newPaid, status: statusFor(row.inv, newPaid, row.credit) }, { transaction: t });

        left = round2(left - part);
        done.push({ id: payment.id, number: payment.number, amount: part, invoiceNumber: row.inv.number });
      }
      return done;
    });

    for (const p of made) {
      await logAudit(req, 'payment.created', 'payment', p.id, p.number, `Amount ${p.amount} for ${p.invoiceNumber} (split payment, ${mode})`);
    }
    res.status(201).json({
      success: true,
      message: `₹${amount.toFixed(2)} received and shared over ${made.length} invoice(s)`,
      data: made,
    });
  } catch (err) {
    return handleError(err, res);
  }
}

// ---------- DELETE /w/:slug/payments/:id  (undo a wrong entry) ----------
async function deletePayment(req, res) {
  try {
    let removed = null;
    await sequelize.transaction(async (t) => {
      const payment = await Payment.findOne({
        where: { id: req.params.id, workspaceId: req.workspace.id },
        transaction: t,
      });
      if (!payment) throw fail('Payment not found', 404);

      const invoice = await Invoice.findOne({ where: { id: payment.invoiceId }, transaction: t, lock: t.LOCK.UPDATE });
      const credit = await creditOf(invoice.id, t);
      const newPaid = round2(Math.max(0, Number(invoice.amountPaid) - Number(payment.amount)));
      await invoice.update({
        amountPaid: newPaid,
        status: invoice.status === 'cancelled' ? 'cancelled' : statusFor(invoice, newPaid, credit),
      }, { transaction: t });

      removed = { id: payment.id, number: payment.number, amount: payment.amount };
      await payment.destroy({ transaction: t });
    });
    await logAudit(req, 'payment.deleted', 'payment', removed.id, removed.number, `Amount ${removed.amount}`);
    res.json({ success: true, message: 'Payment deleted — invoice balance updated' });
  } catch (err) {
    return handleError(err, res);
  }
}

module.exports = { listPayments, createPayment, receiveFromCustomer, deletePayment };