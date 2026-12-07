const { Branch, Invoice, WorkspaceMember } = require('../models');
const { clean } = require('../utils/validate');
const { STATES } = require('../config/states');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CODE_REGEX = /^[A-Z0-9-]{2,20}$/;

// Read + check the form. Returns { data } or { error }
function readBranch(body) {
  const data = {
    name: clean(body.name),
    code: clean(body.code).toUpperCase(),
    address: clean(body.address),
    city: clean(body.city),
    stateCode: clean(body.stateCode),
    gstin: clean(body.gstin).toUpperCase(),
    phone: clean(body.phone),
  };

  if (!data.name) return { error: 'Branch name is required' };
  if (!CODE_REGEX.test(data.code)) return { error: 'Branch code must be 2-20 letters or numbers, like AND or DEL-1' };
  if (data.stateCode && !STATES.some((s) => s.code === data.stateCode)) return { error: 'Invalid state' };
  if (data.gstin && !GSTIN_REGEX.test(data.gstin)) return { error: 'GSTIN is not valid' };
  if (data.gstin && data.stateCode && data.gstin.slice(0, 2) !== data.stateCode) {
    return { error: 'GSTIN must start with the state code of this branch' };
  }
  if (data.phone && !/^[0-9+\- ]{7,15}$/.test(data.phone)) return { error: 'Phone number is not valid' };

  // Empty text → NULL in the database
  for (const key of Object.keys(data)) {
    if (data[key] === '') data[key] = null;
  }
  return { data };
}

// Find a branch ONLY inside this company
function findBranch(req) {
  return Branch.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
}

// GET /w/:slug/branches
async function listBranches(req, res) {
  const workspaceId = req.workspace.id;
  const branches = await Branch.findAll({ where: { workspaceId }, order: [['name', 'ASC']] });

  const data = await Promise.all(branches.map(async (b) => ({
    ...b.toJSON(),
    invoiceCount: await Invoice.count({ where: { workspaceId, branchId: b.id } }),
    userCount: await WorkspaceMember.count({ where: { workspaceId, branchId: b.id } }),
  })));

  res.json({ success: true, data });
}

// POST /w/:slug/branches
async function createBranch(req, res) {
  const { data, error } = readBranch(req.body || {});
  if (error) return res.status(400).json({ success: false, message: error });

  const exists = await Branch.findOne({ where: { workspaceId: req.workspace.id, code: data.code } });
  if (exists) return res.status(400).json({ success: false, message: `Branch code ${data.code} is already used` });

  const branch = await Branch.create({ ...data, workspaceId: req.workspace.id });
  res.status(201).json({ success: true, message: 'Branch added', data: branch });
}

// PUT /w/:slug/branches/:id
async function updateBranch(req, res) {
  const branch = await findBranch(req);
  if (!branch) return res.status(404).json({ success: false, message: 'Branch not found' });

  const { data, error } = readBranch(req.body || {});
  if (error) return res.status(400).json({ success: false, message: error });

  const same = await Branch.findOne({ where: { workspaceId: req.workspace.id, code: data.code } });
  if (same && same.id !== branch.id) {
    return res.status(400).json({ success: false, message: `Branch code ${data.code} is already used` });
  }

  if (req.body.isActive !== undefined) data.isActive = !!req.body.isActive;

  await branch.update(data);
  res.json({ success: true, message: 'Branch updated', data: branch });
}

// DELETE /w/:slug/branches/:id  (only if nothing uses it)
async function deleteBranch(req, res) {
  const branch = await findBranch(req);
  if (!branch) return res.status(404).json({ success: false, message: 'Branch not found' });

  const workspaceId = req.workspace.id;
  const invoices = await Invoice.count({ where: { workspaceId, branchId: branch.id } });
  const users = await WorkspaceMember.count({ where: { workspaceId, branchId: branch.id } });
  if (invoices || users) {
    return res.status(400).json({
      success: false,
      message: `This branch has ${invoices} invoice(s) and ${users} user(s). Mark it inactive instead of deleting.`,
    });
  }

  await branch.destroy();
  res.json({ success: true, message: 'Branch deleted' });
}

module.exports = { listBranches, createBranch, updateBranch, deleteBranch };