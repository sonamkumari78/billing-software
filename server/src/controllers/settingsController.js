const { Op } = require('sequelize');
const { BusinessProfile, TaxRate, NumberSeries } = require('../models');
const { STATES } = require('../config/states');

// GSTIN = 15 characters, e.g. 33ABCDE1234F1Z5
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const DEFAULT_TAXES = [0, 5, 12, 18, 28];
const DEFAULT_SERIES = [
  { docType: 'invoice', prefix: 'INV-' },
  { docType: 'quotation', prefix: 'QT-' },
  { docType: 'payment', prefix: 'PAY-' },
  { docType: 'credit_note', prefix: 'CN-' },
];

// First time a shop opens Settings → create default profile, GST rates and number series.
// ignoreDuplicates = if two requests come at the same time, the second one is skipped safely.
async function ensureDefaults(workspace) {
  const where = { workspaceId: workspace.id };

  if ((await TaxRate.count({ where })) === 0) {
    await TaxRate.bulkCreate(
      DEFAULT_TAXES.map((r) => ({ workspaceId: workspace.id, name: `GST ${r}%`, rate: r })),
      { ignoreDuplicates: true }
    );
  }
  if ((await NumberSeries.count({ where })) < DEFAULT_SERIES.length) {
    await NumberSeries.bulkCreate(
      DEFAULT_SERIES.map((s) => ({ workspaceId: workspace.id, ...s })),
      { ignoreDuplicates: true }
    );
  }
  if ((await BusinessProfile.count({ where })) === 0) {
    await BusinessProfile.bulkCreate(
      [{ workspaceId: workspace.id, legalName: workspace.name }],
      { ignoreDuplicates: true }
    );
  }
}

// GET /w/:slug/settings → everything the Settings page needs
async function getSettings(req, res) {
  await ensureDefaults(req.workspace);
  const where = { workspaceId: req.workspace.id };

  const [profile, taxRates, series] = await Promise.all([
    BusinessProfile.findOne({ where }),
    TaxRate.findAll({ where, order: [['rate', 'ASC']] }),
    NumberSeries.findAll({ where, order: [['id', 'ASC']] }),
  ]);

  res.json({ success: true, data: { profile, taxRates, series, states: STATES } });
}

// PUT /w/:slug/settings/profile
async function updateProfile(req, res) {
  const b = req.body || {};
  const legalName = String(b.legalName || '').trim();
  const gstin = String(b.gstin || '').trim().toUpperCase();
  const stateCode = String(b.stateCode || '');
  const pincode = String(b.pincode || '').trim();
  const email = String(b.email || '').trim();

  if (!legalName) return res.status(400).json({ success: false, message: 'Business name is required' });
  if (!STATES.some((s) => s.code === stateCode)) {
    return res.status(400).json({ success: false, message: 'Please select your state' });
  }
  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) {
      return res.status(400).json({ success: false, message: 'GSTIN format is wrong (15 characters, e.g. 33ABCDE1234F1Z5)' });
    }
    if (gstin.slice(0, 2) !== stateCode) {
      return res.status(400).json({ success: false, message: `GSTIN must start with your state code (${stateCode})` });
    }
  }
  if (pincode && !/^[1-9][0-9]{5}$/.test(pincode)) {
    return res.status(400).json({ success: false, message: 'Pincode must be 6 digits' });
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Email is not valid' });
  }

  await ensureDefaults(req.workspace);
  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });

  await profile.update({
    legalName,
    gstin: gstin || null,
    address: String(b.address || '').trim() || null,
    city: String(b.city || '').trim() || null,
    stateCode,
    pincode: pincode || null,
    phone: String(b.phone || '').trim() || null,
    email: email || null,
    invoiceTerms: String(b.invoiceTerms || '').trim() || null,
  });

  res.json({ success: true, message: 'Business profile saved', data: profile });
}

// Check name + rate from the body
function readTax(body) {
  const name = String(body.name || '').trim();
  const rate = Number(body.rate);
  if (!name) return { error: 'Tax name is required' };
  if (body.rate === '' || body.rate === undefined || Number.isNaN(rate) || rate < 0 || rate > 100) {
    return { error: 'Rate must be a number between 0 and 100' };
  }
  return { name, rate: Math.round(rate * 100) / 100 };
}

// POST /w/:slug/settings/tax-rates
async function createTaxRate(req, res) {
  const t = readTax(req.body || {});
  if (t.error) return res.status(400).json({ success: false, message: t.error });

  const exists = await TaxRate.findOne({ where: { workspaceId: req.workspace.id, name: t.name } });
  if (exists) return res.status(400).json({ success: false, message: 'A tax with this name already exists' });

  const tax = await TaxRate.create({ workspaceId: req.workspace.id, ...t });
  res.status(201).json({ success: true, message: 'Tax rate added', data: tax });
}

// PUT /w/:slug/settings/tax-rates/:id
async function updateTaxRate(req, res) {
  const body = req.body || {};
  const tax = await TaxRate.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!tax) return res.status(404).json({ success: false, message: 'Tax rate not found' });

  const t = readTax(body);
  if (t.error) return res.status(400).json({ success: false, message: t.error });

  const sameName = await TaxRate.findOne({
    where: { workspaceId: req.workspace.id, name: t.name, id: { [Op.ne]: tax.id } },
  });
  if (sameName) return res.status(400).json({ success: false, message: 'A tax with this name already exists' });

  await tax.update({
    ...t,
    isActive: body.isActive === undefined ? tax.isActive : Boolean(body.isActive),
  });
  res.json({ success: true, message: 'Tax rate updated', data: tax });
}

// DELETE /w/:slug/settings/tax-rates/:id
async function deleteTaxRate(req, res) {
  const tax = await TaxRate.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!tax) return res.status(404).json({ success: false, message: 'Tax rate not found' });

  await tax.destroy();
  res.json({ success: true, message: 'Tax rate deleted' });
}

// PUT /w/:slug/settings/series/:id
async function updateSeries(req, res) {
  const b = req.body || {};
  const s = await NumberSeries.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!s) return res.status(404).json({ success: false, message: 'Numbering not found' });

  const prefix = String(b.prefix ?? s.prefix).trim();
  const nextNumber = Number(b.nextNumber ?? s.nextNumber);
  const padding = Number(b.padding ?? s.padding);

  if (prefix.length > 20 || !/^[A-Za-z0-9\-/]*$/.test(prefix)) {
    return res.status(400).json({ success: false, message: 'Prefix can use letters, numbers, - and / (max 20)' });
  }
  if (!Number.isInteger(nextNumber) || nextNumber < 1) {
    return res.status(400).json({ success: false, message: 'Next number must be 1 or more' });
  }
  if (!Number.isInteger(padding) || padding < 1 || padding > 8) {
    return res.status(400).json({ success: false, message: 'Digits must be between 1 and 8' });
  }

  await s.update({ prefix, nextNumber, padding });
  res.json({ success: true, message: 'Numbering saved', data: s });
}

module.exports = {
  getSettings, updateProfile,
  createTaxRate, updateTaxRate, deleteTaxRate,
  updateSeries,
  ensureDefaults,
};