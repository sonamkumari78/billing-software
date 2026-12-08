const {
  sequelize, CreditNote, CreditNoteItem, Invoice, InvoiceItem, BusinessProfile, Branch, NumberSeries,
} = require('../models');
const { ensureDefaults } = require('./settingsController');
const { getTemplateFor } = require('./invoiceTemplateController');
const { calculateInvoice, round2 } = require('../utils/gst');
const { clean } = require('../utils/validate');
const { logAudit } = require('../utils/audit');
const { branchFilter } = require('../utils/branchScope');
const { STATES } = require('../config/states');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CREDITABLE = ['issued', 'partially_paid', 'paid'];

function stateName(code) {
  return STATES.find((s) => s.code === code)?.name || '';
}

const round3 = (n) => Math.round(n * 1000) / 1000;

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
      message: 'This credit note number already exists. Increase "Next number" for Credit note in Settings → Numbering.',
    });
  }
  throw err;
}

async function takeNextNumber(workspaceId, t) {
  const series = await NumberSeries.findOne({
    where: { workspaceId, docType: 'credit_note' },
    transaction: t,
    lock: t.LOCK.UPDATE,
  });
  const number = series.prefix + String(series.nextNumber).padStart(series.padding, '0');
  await series.update({ nextNumber: series.nextNumber + 1 }, { transaction: t });
  return number;
}

// What was already credited on this invoice: { done: {invoiceItemId: qty}, total: money }
async function creditedSoFar(invoiceId, t) {
  const notes = await CreditNote.findAll({
    where: { invoiceId },
    include: [{ model: CreditNoteItem, as: 'lines' }],
    transaction: t,
  });
  const done = {};
  let total = 0;
  notes.forEach((n) => {
    total += Number(n.grandTotal);
    n.lines.forEach((l) => {
      done[l.invoiceItemId] = (done[l.invoiceItemId] || 0) + Number(l.quantity);
    });
  });
  return { done, total: round2(total) };
}

// Find an invoice ONLY inside this shop (branch staff: only their branch)
function invoiceWhere(req, id) {
  const where = { id, workspaceId: req.workspace.id };
  if (req.member.branchId) where.branchId = req.member.branchId;
  return where;
}

// ---------- GET /w/:slug/credit-notes ----------
async function listCreditNotes(req, res) {
  const where = { workspaceId: req.workspace.id };
  const branchId = branchFilter(req);
  if (branchId) where.branchId = branchId;

  const notes = await CreditNote.findAll({
    where,
    attributes: ['id', 'number', 'invoiceId', 'invoiceNumber', 'customerName', 'noteDate', 'grandTotal'],
    order: [['id', 'DESC']],
    limit: 500,
  });
  res.json({ success: true, data: notes });
}

// ---------- GET /w/:slug/credit-notes/:id ----------
async function getCreditNote(req, res) {
  const where = { id: req.params.id, workspaceId: req.workspace.id };
  if (req.member.branchId) where.branchId = req.member.branchId;

  const note = await CreditNote.findOne({
    where,
    include: [{ model: CreditNoteItem, as: 'lines' }],
    order: [[{ model: CreditNoteItem, as: 'lines' }, 'id', 'ASC']],
  });
  if (!note) return res.status(404).json({ success: false, message: 'Credit note not found' });

  const invoice = await Invoice.findOne({
    where: { id: note.invoiceId, workspaceId: req.workspace.id },
    attributes: ['id', 'number', 'invoiceDate'],
  });
  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });
  const branch = note.branchId
    ? await Branch.findOne({ where: { id: note.branchId, workspaceId: req.workspace.id } })
    : null;
  const template = await getTemplateFor(req.workspace.id);

  res.json({
    success: true,
    data: {
      creditNote: note,
      invoice,
      branch: branch ? { ...branch.toJSON(), stateName: stateName(branch.stateCode) } : null,
      template,
      business: profile ? { ...profile.toJSON(), stateName: stateName(profile.stateCode) } : null,
      placeOfSupplyName: stateName(note.placeOfSupply),
    },
  });
}

// ---------- GET /w/:slug/invoices/:id/creditable : lines + how many units can still be credited ----------
async function creditable(req, res) {
  const invoice = await Invoice.findOne({ where: invoiceWhere(req, req.params.id) });
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const lines = await InvoiceItem.findAll({ where: { invoiceId: invoice.id }, order: [['id', 'ASC']] });
  const { done, total } = await creditedSoFar(invoice.id);

  res.json({
    success: true,
    data: {
      invoice: {
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        customerName: invoice.customerName,
        isInterState: invoice.isInterState,
        invoiceDate: invoice.invoiceDate,
        grandTotal: invoice.grandTotal,
        creditedTotal: total,
      },
      lines: lines.map((l) => ({
        invoiceItemId: l.id,
        description: l.description,
        hsnCode: l.hsnCode,
        unit: l.unit,
        rate: l.rate,
        taxRate: l.taxRate,
        discountPercent: Number(l.discountPercent || 0),
        quantity: Number(l.quantity),
        remaining: round3(Number(l.quantity) - (done[l.id] || 0)),
      })),
    },
  });
}

// ---------- POST /w/:slug/credit-notes   body: { invoiceId, noteDate, reason, lines: [{ invoiceItemId, quantity }] } ----------
async function createCreditNote(req, res) {
  const b = req.body || {};
  const invoiceId = Number(b.invoiceId);
  const noteDate = clean(b.noteDate);
  const reason = clean(b.reason).slice(0, 255);
  const wanted = (Array.isArray(b.lines) ? b.lines : []).filter((l) => Number(l.quantity) > 0);

  if (!invoiceId) return res.status(400).json({ success: false, message: 'Invoice is required' });
  if (!DATE_REGEX.test(noteDate)) return res.status(400).json({ success: false, message: 'Date is required' });
  if (wanted.length === 0) return res.status(400).json({ success: false, message: 'Enter the quantity to credit for at least one item' });

  await ensureDefaults(req.workspace); // makes sure the CN- series exists

  try {
    const note = await sequelize.transaction(async (t) => {
      // Lock the invoice so two credit notes at the same time cannot over-credit it
      const invoice = await Invoice.findOne({ where: invoiceWhere(req, invoiceId), transaction: t, lock: t.LOCK.UPDATE });
      if (!invoice) throw fail('Invoice not found', 404);
      if (!CREDITABLE.includes(invoice.status)) throw fail('A credit note can only be made for an issued invoice');
      if (noteDate < invoice.invoiceDate) throw fail('Credit note date cannot be before the invoice date');

      const invoiceLines = await InvoiceItem.findAll({ where: { invoiceId: invoice.id }, transaction: t });
      const { done, total: creditedBefore } = await creditedSoFar(invoice.id, t);

      // Check every line
      const picked = [];
      const seen = new Set();
      for (const l of wanted) {
        const src = invoiceLines.find((x) => x.id === Number(l.invoiceItemId));
        if (!src) throw fail('One of the items is not on this invoice');
        if (seen.has(src.id)) throw fail(`"${src.description}" is repeated`);
        seen.add(src.id);

        const quantity = round3(Number(l.quantity));
        const remaining = round3(Number(src.quantity) - (done[src.id] || 0));
        if (quantity > remaining) throw fail(`"${src.description}": only ${remaining} can still be credited`);

        picked.push({
          invoiceItemId: src.id,
          itemId: src.itemId,
          description: src.description,
          hsnCode: src.hsnCode,
          unit: src.unit,
          quantity,
          rate: Number(src.rate),
          taxRate: Number(src.taxRate),
          discountPercent: Number(src.discountPercent || 0), // credit at the same discounted price
        });
      }

      // Same GST maths as the invoice
      const calc = calculateInvoice(picked, invoice.isInterState);
      const creditedAfter = round2(creditedBefore + calc.totals.grandTotal);
      if (creditedAfter > Number(invoice.grandTotal)) {
        const left = round2(Number(invoice.grandTotal) - creditedBefore);
        throw fail(`Credit is more than the invoice total. You can still credit up to ₹${left.toFixed(2)}`);
      }

      const created = await CreditNote.create({
        ...calc.totals,
        workspaceId: req.workspace.id,
        number: await takeNextNumber(req.workspace.id, t),
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        customerId: invoice.customerId,
        branchId: invoice.branchId,
        customerName: invoice.customerName,
        customerGstin: invoice.customerGstin,
        customerAddress: invoice.customerAddress,
        placeOfSupply: invoice.placeOfSupply,
        isInterState: invoice.isInterState,
        noteDate,
        reason: reason || null,
        createdBy: req.user.id,
      }, { transaction: t });

      await CreditNoteItem.bulkCreate(
        calc.lines.map((l) => ({ ...l, creditNoteId: created.id })),
        { transaction: t }
      );

      // Update the invoice status
      const net = round2(Number(invoice.grandTotal) - creditedAfter);
      const paid = Number(invoice.amountPaid);
      let status = invoice.status;
      if (net <= 0 && paid <= 0) status = 'cancelled';   // everything returned, nothing paid
      else if (paid > 0 && paid >= net) status = 'paid';
      if (status !== invoice.status) await invoice.update({ status }, { transaction: t });

      return created;
    });

    await logAudit(req, 'credit_note.created', 'credit_note', note.id, note.number, `Amount ${note.grandTotal}${reason ? ` - ${reason}` : ''}`);
    res.status(201).json({ success: true, message: `Credit note ${note.number} issued`, data: note });
  } catch (err) {
    return handleError(err, res);
  }
}

module.exports = { listCreditNotes, getCreditNote, creditable, createCreditNote };