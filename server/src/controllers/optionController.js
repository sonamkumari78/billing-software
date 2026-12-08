const { Option } = require('../models');
const { clean } = require('../utils/validate');

const KINDS = ['payment_mode', 'unit'];
const MAX_LENGTH = { payment_mode: 30, unit: 20 };

const DEFAULT_MODES = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];
const DEFAULT_UNITS = ['pcs', 'nos', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'dozen', 'metre', 'hour', 'job']
  .map((u) => ({ value: u, label: u }));

// First time a company needs the lists → fill them with the usual choices
async function ensureOptionDefaults(workspace) {
  const lists = [['payment_mode', DEFAULT_MODES], ['unit', DEFAULT_UNITS]];
  for (const [kind, list] of lists) {
    const count = await Option.count({ where: { workspaceId: workspace.id, kind } });
    if (count === 0) {
      await Option.bulkCreate(
        list.map((o) => ({ workspaceId: workspace.id, kind, ...o })),
        { ignoreDuplicates: true }
      );
    }
  }
}

// "Net Banking" → "net_banking"   (units keep the name as typed)
function makeValue(kind, label) {
  if (kind === 'unit') return label;
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// ---------- GET /w/:slug/options   (any member — used by the payment and item forms) ----------
async function listActive(req, res) {
  await ensureOptionDefaults(req.workspace);
  const rows = await Option.findAll({
    where: { workspaceId: req.workspace.id, isActive: true },
    order: [['id', 'ASC']],
  });
  res.json({
    success: true,
    data: {
      paymentModes: rows.filter((r) => r.kind === 'payment_mode').map((r) => ({ value: r.value, label: r.label })),
      units: rows.filter((r) => r.kind === 'unit').map((r) => r.value),
    },
  });
}

// ---------- GET /w/:slug/settings/options   (Settings page: all, including turned-off ones) ----------
async function listAll(req, res) {
  await ensureOptionDefaults(req.workspace);
  const rows = await Option.findAll({
    where: { workspaceId: req.workspace.id },
    order: [['id', 'ASC']],
  });
  res.json({
    success: true,
    data: {
      paymentModes: rows.filter((r) => r.kind === 'payment_mode'),
      units: rows.filter((r) => r.kind === 'unit'),
    },
  });
}

// ---------- POST /w/:slug/settings/options   body: { kind, label } ----------
async function createOption(req, res) {
  const kind = clean(req.body?.kind);
  const label = clean(req.body?.label);

  if (!KINDS.includes(kind)) return res.status(400).json({ success: false, message: 'Kind must be payment_mode or unit' });
  if (!label) return res.status(400).json({ success: false, message: 'Name is required' });
  if (label.length > MAX_LENGTH[kind]) {
    return res.status(400).json({ success: false, message: `Name is too long (max ${MAX_LENGTH[kind]})` });
  }

  const value = makeValue(kind, label);
  if (!value) return res.status(400).json({ success: false, message: 'Use letters or numbers in the name' });

  await ensureOptionDefaults(req.workspace);
  const exists = await Option.findOne({ where: { workspaceId: req.workspace.id, kind, value } });
  if (exists) return res.status(400).json({ success: false, message: `"${label}" already exists` });

  const option = await Option.create({ workspaceId: req.workspace.id, kind, value, label });
  res.status(201).json({ success: true, message: 'Added', data: option });
}

// Is this the last ON choice of its list? (a list must never be empty)
async function isLastActive(option) {
  const others = await Option.count({
    where: { workspaceId: option.workspaceId, kind: option.kind, isActive: true, id: { [require('sequelize').Op.ne]: option.id } },
  });
  return others === 0;
}

// ---------- PUT /w/:slug/settings/options/:id   body: { isActive } ----------
async function updateOption(req, res) {
  const option = await Option.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!option) return res.status(404).json({ success: false, message: 'Not found' });

  const isActive = Boolean(req.body?.isActive);
  if (!isActive && option.isActive && await isLastActive(option)) {
    return res.status(400).json({ success: false, message: 'At least one choice must stay on' });
  }

  await option.update({ isActive });
  res.json({ success: true, message: isActive ? 'Turned on' : 'Turned off', data: option });
}

// ---------- DELETE /w/:slug/settings/options/:id ----------
async function deleteOption(req, res) {
  const option = await Option.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!option) return res.status(404).json({ success: false, message: 'Not found' });

  if (option.isActive && await isLastActive(option)) {
    return res.status(400).json({ success: false, message: 'At least one choice must stay on' });
  }

  await option.destroy();
  res.json({ success: true, message: 'Deleted' });
}

module.exports = {
  ensureOptionDefaults, listActive, listAll, createOption, updateOption, deleteOption,
};