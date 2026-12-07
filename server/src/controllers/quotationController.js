const { Op } = require('sequelize');
const {
  sequelize, Quotation, QuotationItem, Invoice, InvoiceItem, NumberSeries, BusinessProfile, Branch,
} = require('../models');
const { ensureDefaults } = require('./settingsController');
const { readInvoice } = require('./invoiceController');
const { getTemplateFor } = require('./invoiceTemplateController');
const { clean } = require('../utils/validate');
const { branchFilter } = require('../utils/branchScope');
const { STATES } = require('../config/states');

function stateName(code) {
  return STATES.find((s) => s.code === code)?.name || '';
}

// Same checks and GST maths as an invoice. Only the two date names differ.
async function readQuotation(body, workspace, member) {
  const result = await readInvoice(
    { ...body, invoiceDate: body.quotationDate, dueDate: body.validUntil },
    workspace,
    member
  );
  if (result.error) return result;

  const { invoiceDate, dueDate, ...rest } = result.data;
  return { data: { ...rest, quotationDate: invoiceDate, validUntil: dueDate }, lines: result.lines };
}

// Find a quotation ONLY inside this shop (branch staff: only their branch)
function findQuotation(req, withLines = false) {
  const where = { id: req.params.id, workspaceId: req.workspace.id };
  if (req.member.branchId) where.branchId = req.member.branchId;

  return Quotation.findOne({
    where,
    include: withLines ? [{ model: QuotationItem, as: 'lines' }] : [],
    order: withLines ? [[{ model: QuotationItem, as: 'lines' }, 'id', 'ASC']] : undefined,
  });
}

// QT-0001, QT-0002 ... (locked so two people never get the same number)
async function takeNextNumber(workspaceId, t) {
  const series = await NumberSeries.findOne({
    where: { workspaceId, docType: 'quotation' },
    transaction: t,
    lock: t.LOCK.UPDATE,
  });
  const number = series.prefix + String(series.nextNumber).padStart(series.padding, '0');
  await series.update({ nextNumber: series.nextNumber + 1 }, { transaction: t });
  return number;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- GET /w/:slug/quotations?status=sent&q=ravi ----------
async function listQuotations(req, res) {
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

  const quotations = await Quotation.findAll({
    where,
    attributes: ['id', 'number', 'status', 'branchId', 'customerName', 'quotationDate', 'validUntil', 'grandTotal', 'invoiceId'],
    order: [['id', 'DESC']],
    limit: 500,
  });

  res.json({ success: true, data: quotations });
}

// ---------- GET /w/:slug/quotations/:id ----------
async function getQuotation(req, res) {
  const quotation = await findQuotation(req, true);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });
  const branch = quotation.branchId
    ? await Branch.findOne({ where: { id: quotation.branchId, workspaceId: req.workspace.id } })
    : null;
  const template = await getTemplateFor(req.workspace.id);

  res.json({
    success: true,
    data: {
      quotation,
      branch: branch ? { ...branch.toJSON(), stateName: stateName(branch.stateCode) } : null,
      template,
      business: profile ? { ...profile.toJSON(), stateName: stateName(profile.stateCode) } : null,
      placeOfSupplyName: stateName(quotation.placeOfSupply),
    },
  });
}

// ---------- POST /w/:slug/quotations ----------
async function createQuotation(req, res) {
  const result = await readQuotation(req.body || {}, req.workspace, req.member);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  await ensureDefaults(req.workspace); // makes sure the QT- series exists

  const quotation = await sequelize.transaction(async (t) => {
    const q = await Quotation.create({
      ...result.data,
      workspaceId: req.workspace.id,
      createdBy: req.user.id,
      status: 'draft',
      number: await takeNextNumber(req.workspace.id, t),
    }, { transaction: t });

    await QuotationItem.bulkCreate(
      result.lines.map((l) => ({ ...l, quotationId: q.id })),
      { transaction: t }
    );
    return q;
  });

  res.status(201).json({ success: true, message: `Quotation ${quotation.number} created`, data: quotation });
}

// ---------- PUT /w/:slug/quotations/:id  (only draft or sent) ----------
async function updateQuotation(req, res) {
  const quotation = await findQuotation(req);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });
  if (!['draft', 'sent'].includes(quotation.status)) {
    return res.status(400).json({ success: false, message: 'Only draft or sent quotations can be edited' });
  }

  const result = await readQuotation(req.body || {}, req.workspace, req.member);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  await sequelize.transaction(async (t) => {
    await quotation.update(result.data, { transaction: t });
    await QuotationItem.destroy({ where: { quotationId: quotation.id }, transaction: t });
    await QuotationItem.bulkCreate(
      result.lines.map((l) => ({ ...l, quotationId: quotation.id })),
      { transaction: t }
    );
  });

  res.json({ success: true, message: 'Quotation updated', data: quotation });
}

// ---------- POST /w/:slug/quotations/:id/status   body: { status: 'sent' | 'accepted' | 'rejected' } ----------
async function setStatus(req, res) {
  const quotation = await findQuotation(req);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

  const status = clean((req.body || {}).status);
  if (!['sent', 'accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Status must be sent, accepted or rejected' });
  }
  if (quotation.status === 'converted') {
    return res.status(400).json({ success: false, message: 'This quotation is already converted to an invoice' });
  }

  await quotation.update({ status });
  res.json({ success: true, message: `Quotation marked as ${status}`, data: quotation });
}

// ---------- POST /w/:slug/quotations/:id/convert  → makes a DRAFT invoice ----------
async function convertToInvoice(req, res) {
  const quotation = await findQuotation(req, true);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });
  if (quotation.status === 'converted') {
    return res.status(400).json({ success: false, message: 'This quotation is already converted', invoiceId: quotation.invoiceId });
  }
  if (quotation.status === 'rejected') {
    return res.status(400).json({ success: false, message: 'A rejected quotation cannot be converted' });
  }

  const invoice = await sequelize.transaction(async (t) => {
    const date = today();
    const inv = await Invoice.create({
      workspaceId: req.workspace.id,
      createdBy: req.user.id,
      status: 'draft',
      number: null,
      customerId: quotation.customerId,
      branchId: quotation.branchId,
      customerName: quotation.customerName,
      customerGstin: quotation.customerGstin,
      customerAddress: quotation.customerAddress,
      placeOfSupply: quotation.placeOfSupply,
      isInterState: quotation.isInterState,
      invoiceDate: date,
      dueDate: addDays(date, 15),
      subtotal: quotation.subtotal,
      cgstTotal: quotation.cgstTotal,
      sgstTotal: quotation.sgstTotal,
      igstTotal: quotation.igstTotal,
      taxTotal: quotation.taxTotal,
      roundOff: quotation.roundOff,
      grandTotal: quotation.grandTotal,
      notes: quotation.notes,
    }, { transaction: t });

    await InvoiceItem.bulkCreate(
      quotation.lines.map((l) => ({
        invoiceId: inv.id,
        itemId: l.itemId,
        description: l.description,
        hsnCode: l.hsnCode,
        unit: l.unit,
        quantity: l.quantity,
        rate: l.rate,
        taxRate: l.taxRate,
        taxableAmount: l.taxableAmount,
        cgst: l.cgst,
        sgst: l.sgst,
        igst: l.igst,
        lineTotal: l.lineTotal,
      })),
      { transaction: t }
    );

    await quotation.update({ status: 'converted', invoiceId: inv.id }, { transaction: t });
    return inv;
  });

  res.json({
    success: true,
    message: `Quotation ${quotation.number} converted. Review the draft invoice and issue it.`,
    invoiceId: invoice.id,
  });
}

// ---------- DELETE /w/:slug/quotations/:id  (not if converted) ----------
async function deleteQuotation(req, res) {
  const quotation = await findQuotation(req);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });
  if (quotation.status === 'converted') {
    return res.status(400).json({ success: false, message: 'A converted quotation cannot be deleted' });
  }

  await sequelize.transaction(async (t) => {
    await QuotationItem.destroy({ where: { quotationId: quotation.id }, transaction: t });
    await quotation.destroy({ transaction: t });
  });
  res.json({ success: true, message: 'Quotation deleted' });
}

module.exports = {
  listQuotations, getQuotation, createQuotation, updateQuotation, setStatus, convertToInvoice, deleteQuotation,
};