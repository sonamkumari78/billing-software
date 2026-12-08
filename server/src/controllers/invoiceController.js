const { Op, fn, col } = require('sequelize');
const {
  sequelize, Invoice, InvoiceItem, Customer, Item, BusinessProfile, NumberSeries, Payment, Branch, CreditNote, AuditLog,
} = require('../models');
const { logAudit } = require('../utils/audit');
const { ensureDefaults } = require('./settingsController');
const { calculateInvoice, round2 } = require('../utils/gst');
const { clean } = require('../utils/validate');
const { branchFilter, pickBranch } = require('../utils/branchScope');
const { getTemplateFor } = require('./invoiceTemplateController');
const { STATES } = require('../config/states');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/; // 2026-12-04

function stateName(code) {
  return STATES.find((s) => s.code === code)?.name || '';
}

// ---------- Read + check the form. Returns { data, lines } or { error } ----------
async function readInvoice(body, workspace, member) {
  const customerId = Number(body.customerId);
  const invoiceDate = clean(body.invoiceDate);
  const dueDate = clean(body.dueDate);
  const notes = clean(body.notes);
  const rawLines = Array.isArray(body.lines) ? body.lines : [];

  if (!customerId) return { error: 'Please select a customer' };
  if (!DATE_REGEX.test(invoiceDate)) return { error: 'Invoice date is required' };
  if (dueDate && !DATE_REGEX.test(dueDate)) return { error: 'Due date is not valid' };
  if (dueDate && dueDate < invoiceDate) return { error: 'Due date cannot be before the invoice date' };
  if (rawLines.length === 0) return { error: 'Add at least one item' };
  if (rawLines.length > 100) return { error: 'Too many lines (max 100)' };

  const customer = await Customer.findOne({ where: { id: customerId, workspaceId: workspace.id } });
  if (!customer) return { error: 'Customer not found' };
  if (!customer.stateCode) return { error: 'This customer has no state. Edit the customer first.' };

  const profile = await BusinessProfile.findOne({ where: { workspaceId: workspace.id } });
  if (!profile?.stateCode) return { error: 'Set your business state in Settings → Business profile first' };

  // Which branch is this invoice for?
  const picked = await pickBranch(workspace.id, member, body.branchId);
  if (picked.error) return { error: picked.error };

  // Check every line
  const lines = [];
  for (const [index, l] of rawLines.entries()) {
    const row = index + 1;
    const description = clean(l.description);
    const quantity = Number(l.quantity);
    const rate = Number(l.rate);
    const taxRate = Number(l.taxRate || 0);
    const discountPercent = Number(l.discountPercent || 0);

    if (!description) return { error: `Line ${row}: item name is required` };
    if (!(quantity > 0)) return { error: `Line ${row}: quantity must be more than 0` };
    if (Number.isNaN(rate) || rate < 0) return { error: `Line ${row}: price must be 0 or more` };
    if (Number.isNaN(taxRate) || taxRate < 0 || taxRate > 100) return { error: `Line ${row}: GST % is not valid` };
    if (Number.isNaN(discountPercent) || discountPercent < 0 || discountPercent > 100) return { error: `Line ${row}: discount % must be between 0 and 100` };

    lines.push({
      itemId: l.itemId ? Number(l.itemId) : null,
      description: description.slice(0, 255),
      hsnCode: clean(l.hsnCode).slice(0, 8) || null,
      unit: clean(l.unit).slice(0, 20) || null,
      quantity: Math.round(quantity * 1000) / 1000,
      rate: round2(rate),
      taxRate: round2(taxRate),
      discountPercent: round2(discountPercent),
    });
  }

  // Items used on lines must belong to THIS shop
  const itemIds = [...new Set(lines.map((l) => l.itemId).filter(Boolean))];
  if (itemIds.length) {
    const found = await Item.count({ where: { id: itemIds, workspaceId: workspace.id } });
    if (found !== itemIds.length) return { error: 'Some items were not found' };
  }

  // Same state → CGST + SGST, different state → IGST
  const isInterState = customer.stateCode !== profile.stateCode;
  const calc = calculateInvoice(lines, isInterState);

  return {
    data: {
      customerId: customer.id,
      branchId: picked.branchId,
      customerName: customer.name,
      customerGstin: customer.gstin,
      customerAddress: [customer.address, customer.city, customer.pincode].filter(Boolean).join(', ') || null,
      placeOfSupply: customer.stateCode,
      isInterState,
      invoiceDate,
      dueDate: dueDate || null,
      notes: notes || null,
      ...calc.totals,
    },
    lines: calc.lines,
  };
}

// ---------- Helpers ----------
// Find an invoice ONLY inside this shop (and, for branch staff, only inside their branch)
function findInvoice(req, withLines = false) {
  const where = { id: req.params.id, workspaceId: req.workspace.id };
  if (req.member.branchId) where.branchId = req.member.branchId;

  return Invoice.findOne({
    where,
    include: withLines ? [{ model: InvoiceItem, as: 'lines' }] : [],
    order: withLines ? [[{ model: InvoiceItem, as: 'lines' }, 'id', 'ASC']] : undefined,
  });
}

// Take the next invoice number. LOCK = if two people issue at the same moment, one waits.
async function takeNextNumber(workspaceId, t) {
  const series = await NumberSeries.findOne({
    where: { workspaceId, docType: 'invoice' },
    transaction: t,
    lock: t.LOCK.UPDATE,
  });
  const number = series.prefix + String(series.nextNumber).padStart(series.padding, '0');
  await series.update({ nextNumber: series.nextNumber + 1 }, { transaction: t });
  return number;
}

// Re-read the invoice with a lock so a double-click can't issue it twice
async function lockDraft(id, t) {
  const inv = await Invoice.findOne({ where: { id }, transaction: t, lock: t.LOCK.UPDATE });
  if (!inv || inv.status !== 'draft') {
    const err = new Error('Only draft invoices can be changed');
    err.status = 400;
    throw err;
  }
  return inv;
}

function handleSaveError(err, res) {
  if (err.status === 400) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      success: false,
      message: 'This invoice number already exists. Increase "Next number" in Settings → Numbering.',
    });
  }
  throw err; // anything else → error handler (500)
}

// ---------- GET /w/:slug/invoices?status=issued&q=ravi&branchId=2 ----------
async function listInvoices(req, res) {
  const where = { workspaceId: req.workspace.id };
  const status = clean(req.query.status);
  const q = clean(req.query.q);
  const branchId = branchFilter(req);

  if (status) where.status = status;
  if (branchId) where.branchId = branchId;
  if (q) {
    where[Op.or] = [
      { number: { [Op.like]: `%${q}%` } },
      { customerName: { [Op.like]: `%${q}%` } },
    ];
  }

  const invoices = await Invoice.findAll({
    where,
    attributes: ['id', 'number', 'status', 'branchId', 'customerName', 'invoiceDate', 'dueDate', 'grandTotal', 'amountPaid'],
    order: [['id', 'DESC']],
    limit: 500,
  });

  // Show the branch code (AND, OR ...) next to each invoice
  const branches = await Branch.findAll({ where: { workspaceId: req.workspace.id }, attributes: ['id', 'code'] });
  const codeOf = Object.fromEntries(branches.map((b) => [b.id, b.code]));

  // Credit notes per invoice (so the list can show the real balance)
  const creditOf = {};
  if (invoices.length) {
    const creditRows = await CreditNote.findAll({
      where: { workspaceId: req.workspace.id, invoiceId: invoices.map((i) => i.id) },
      attributes: [['invoice_id', 'invoiceId'], [fn('SUM', col('grand_total')), 'total']],
      group: ['invoice_id'],
      raw: true,
    });
    creditRows.forEach((r) => { creditOf[r.invoiceId] = Number(r.total); });
  }

  res.json({
    success: true,
    data: invoices.map((i) => ({
      ...i.toJSON(),
      branchCode: codeOf[i.branchId] || null,
      creditTotal: creditOf[i.id] || 0,
    })),
  });
}

// ---------- GET /w/:slug/invoices/:id  (with lines, payments, credit notes, branch, template + shop details for printing) ----------
async function getInvoice(req, res) {
  const invoice = await findInvoice(req, true);
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });
  const payments = await Payment.findAll({
    where: { invoiceId: invoice.id },
    order: [['paymentDate', 'ASC'], ['id', 'ASC']],
  });
  const branch = invoice.branchId
    ? await Branch.findOne({ where: { id: invoice.branchId, workspaceId: req.workspace.id } })
    : null;
  const template = await getTemplateFor(req.workspace.id);
  const creditNotes = await CreditNote.findAll({
    where: { invoiceId: invoice.id },
    attributes: ['id', 'number', 'noteDate', 'grandTotal'],
    order: [['id', 'ASC']],
  });

  // Why was it cancelled? (saved in the audit log when it was cancelled)
  let cancelReason = null;
  if (invoice.status === 'cancelled') {
    const entry = await AuditLog.findOne({
      where: { workspaceId: req.workspace.id, entity: 'invoice', entityId: invoice.id, action: 'invoice.cancelled' },
      order: [['id', 'DESC']],
    });
    cancelReason = entry ? entry.details : null;
  }

  res.json({
    success: true,
    data: {
      invoice,
      cancelReason,
      payments,
      creditNotes,
      branch: branch ? { ...branch.toJSON(), stateName: stateName(branch.stateCode) } : null,
      template,
      business: profile ? { ...profile.toJSON(), stateName: stateName(profile.stateCode) } : null,
      placeOfSupplyName: stateName(invoice.placeOfSupply),
    },
  });
}

// ---------- POST /w/:slug/invoices   body.issue = true → issue now, else draft ----------
async function createInvoice(req, res) {
  const body = req.body || {};
  const result = await readInvoice(body, req.workspace, req.member);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  await ensureDefaults(req.workspace); // makes sure the number series exists

  try {
    const invoice = await sequelize.transaction(async (t) => {
      const inv = await Invoice.create({
        ...result.data,
        workspaceId: req.workspace.id,
        createdBy: req.user.id,
        status: body.issue ? 'issued' : 'draft',
        number: body.issue ? await takeNextNumber(req.workspace.id, t) : null,
      }, { transaction: t });

      await InvoiceItem.bulkCreate(
        result.lines.map((l) => ({ ...l, invoiceId: inv.id })),
        { transaction: t }
      );
      return inv;
    });

    await logAudit(req, body.issue ? 'invoice.issued' : 'invoice.created', 'invoice', invoice.id,
      invoice.number || 'Draft', `Total ${invoice.grandTotal}`);

    res.status(201).json({
      success: true,
      message: body.issue ? `Invoice ${invoice.number} issued` : 'Draft saved',
      data: invoice,
    });
  } catch (err) {
    return handleSaveError(err, res);
  }
}

// ---------- PUT /w/:slug/invoices/:id  (drafts only) ----------
async function updateInvoice(req, res) {
  const body = req.body || {};
  const invoice = await findInvoice(req);
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
  if (invoice.status !== 'draft') {
    return res.status(400).json({ success: false, message: 'Only draft invoices can be edited' });
  }

  const result = await readInvoice(body, req.workspace, req.member);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  await ensureDefaults(req.workspace);

  try {
    const saved = await sequelize.transaction(async (t) => {
      const inv = await lockDraft(invoice.id, t);
      const changes = { ...result.data };
      if (body.issue) {
        changes.status = 'issued';
        changes.number = await takeNextNumber(req.workspace.id, t);
      }
      await inv.update(changes, { transaction: t });

      // Replace all lines
      await InvoiceItem.destroy({ where: { invoiceId: inv.id }, transaction: t });
      await InvoiceItem.bulkCreate(
        result.lines.map((l) => ({ ...l, invoiceId: inv.id })),
        { transaction: t }
      );
      return inv;
    });

    res.json({
      success: true,
      message: body.issue ? `Invoice ${saved.number} issued` : 'Draft updated',
      data: saved,
    });
  } catch (err) {
    return handleSaveError(err, res);
  }
}

// ---------- POST /w/:slug/invoices/:id/issue  (draft → issued + number) ----------
async function issueInvoice(req, res) {
  const invoice = await findInvoice(req);
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  await ensureDefaults(req.workspace);

  try {
    const saved = await sequelize.transaction(async (t) => {
      const inv = await lockDraft(invoice.id, t);
      const number = await takeNextNumber(req.workspace.id, t);
      await inv.update({ status: 'issued', number }, { transaction: t });
      return inv;
    });
    await logAudit(req, 'invoice.issued', 'invoice', saved.id, saved.number, `Total ${saved.grandTotal}`);
    res.json({ success: true, message: `Invoice ${saved.number} issued`, data: saved });
  } catch (err) {
    return handleSaveError(err, res);
  }
}

// ---------- POST /w/:slug/invoices/:id/cancel ----------
async function cancelInvoice(req, res) {
  const invoice = await findInvoice(req);
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  // A reason is required, so we always know why an invoice was cancelled
  const reason = clean((req.body || {}).reason);
  if (!reason || reason.length < 3) {
    return res.status(400).json({ success: false, message: 'Please write the reason for cancelling (at least 3 letters)' });
  }

  if (invoice.status === 'draft') {
    return res.status(400).json({ success: false, message: 'A draft can be deleted instead of cancelled' });
  }
  if (invoice.status === 'cancelled') {
    return res.status(400).json({ success: false, message: 'Invoice is already cancelled' });
  }
  if (Number(invoice.amountPaid) > 0) {
    return res.status(400).json({ success: false, message: 'This invoice has payments. Remove them first.' });
  }
  if (await CreditNote.count({ where: { invoiceId: invoice.id } }) > 0) {
    return res.status(400).json({ success: false, message: 'This invoice has credit notes, so it cannot be cancelled.' });
  }

  await invoice.update({ status: 'cancelled' });
  await logAudit(req, 'invoice.cancelled', 'invoice', invoice.id, invoice.number, reason.slice(0, 500));
  res.json({ success: true, message: `Invoice ${invoice.number} cancelled`, data: invoice });
}

// ---------- DELETE /w/:slug/invoices/:id  (drafts only) ----------
async function deleteInvoice(req, res) {
  const invoice = await findInvoice(req);
  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
  if (invoice.status !== 'draft') {
    return res.status(400).json({ success: false, message: 'Only drafts can be deleted. Cancel an issued invoice instead.' });
  }

  await sequelize.transaction(async (t) => {
    await InvoiceItem.destroy({ where: { invoiceId: invoice.id }, transaction: t });
    await invoice.destroy({ transaction: t });
  });
  await logAudit(req, 'invoice.deleted', 'invoice', invoice.id, 'Draft');
  res.json({ success: true, message: 'Draft deleted' });
}

module.exports = {
  listInvoices, getInvoice, createInvoice, updateInvoice,
  issueInvoice, cancelInvoice, deleteInvoice, readInvoice,
};