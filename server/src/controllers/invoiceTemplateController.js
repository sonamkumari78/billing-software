const { InvoiceTemplate } = require('../models');
const { clean } = require('../utils/validate');

const LAYOUTS = ['classic', 'modern', 'minimal'];
const IMAGE_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const IMAGES = {
  headerImage: { name: 'Header image', max: 500000 },
  footerImage: { name: 'Footer image', max: 500000 },
  signatureImage: { name: 'Signature image', max: 250000 },
};
const DEFAULT_LABEL = 'Authorised signatory';

// What the screens get (defaults for anything not saved yet)
function view(row) {
  const r = row ? row.toJSON() : {};
  return {
    layout: r.layout || 'classic',
    headerImage: r.headerImage || null,
    footerImage: r.footerImage || null,
    signatureImage: r.signatureImage || null,
    headerNote: r.headerNote || '',
    footerNote: r.footerNote || '',
    bankDetails: r.bankDetails || '',
    signatureLabel: r.signatureLabel || DEFAULT_LABEL,
    showHsn: r.showHsn === undefined || r.showHsn === null ? true : Boolean(r.showHsn),
  };
}

// Used by the invoice page too
async function getTemplateFor(workspaceId) {
  return view(await InvoiceTemplate.findOne({ where: { workspaceId } }));
}

// GET /w/:slug/invoice-template
async function getTemplate(req, res) {
  res.json({ success: true, data: await getTemplateFor(req.workspace.id) });
}

// PUT /w/:slug/invoice-template
async function saveTemplate(req, res) {
  const body = req.body || {};
  const data = {};

  if (body.layout !== undefined) {
    if (!LAYOUTS.includes(body.layout)) {
      return res.status(400).json({ success: false, message: 'Layout must be classic, modern or minimal' });
    }
    data.layout = body.layout;
  }

  // Images: a picture as text, '' or null = remove it
  for (const [key, rule] of Object.entries(IMAGES)) {
    if (body[key] === undefined) continue;
    if (body[key] === null || body[key] === '') {
      data[key] = null;
    } else if (typeof body[key] !== 'string' || !IMAGE_REGEX.test(body[key])) {
      return res.status(400).json({ success: false, message: `${rule.name} must be a PNG, JPG or WEBP picture` });
    } else if (body[key].length > rule.max) {
      return res.status(400).json({ success: false, message: `${rule.name} is too big. Use a smaller picture.` });
    } else {
      data[key] = body[key];
    }
  }

  if (body.headerNote !== undefined) data.headerNote = clean(body.headerNote).slice(0, 255) || null;
  if (body.footerNote !== undefined) data.footerNote = clean(body.footerNote).slice(0, 500) || null;
  if (body.bankDetails !== undefined) data.bankDetails = clean(body.bankDetails).slice(0, 1000) || null;
  if (body.signatureLabel !== undefined) data.signatureLabel = clean(body.signatureLabel).slice(0, 60) || DEFAULT_LABEL;
  if (body.showHsn !== undefined) data.showHsn = Boolean(body.showHsn);

  const workspaceId = req.workspace.id;
  const row = await InvoiceTemplate.findOne({ where: { workspaceId } });
  if (row) await row.update(data);
  else await InvoiceTemplate.create({ ...data, workspaceId });

  res.json({ success: true, message: 'Invoice template saved', data: await getTemplateFor(workspaceId) });
}

module.exports = { getTemplate, saveTemplate, getTemplateFor };