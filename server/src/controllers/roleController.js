const { Role, WorkspaceMember } = require('../models');
const { AREAS, ACTIONS } = require('../config/permissions');

// Keep only valid areas/actions, e.g. removes "abc": ["fly"]
function cleanPermissions(input) {
  const result = {};
  if (!input || typeof input !== 'object') return result;

  for (const area of AREAS) {
    if (Array.isArray(input[area])) {
      const actions = input[area].filter((a) => ACTIONS.includes(a));
      if (actions.length) result[area] = [...new Set(actions)];
    }
  }
  return result;
}

// GET /w/:slug/roles/meta  → lists for the permission grid on the screen
function getMeta(req, res) {
  res.json({ success: true, data: { areas: AREAS, actions: ACTIONS } });
}

// GET /w/:slug/roles
async function listRoles(req, res) {
  const roles = await Role.findAll({
    where: { workspaceId: req.workspace.id },
    order: [['id', 'ASC']],
  });
  res.json({ success: true, data: roles });
}

// POST /w/:slug/roles
async function createRole(req, res) {
  const { name, permissions } = req.body || {};

  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'Role name is required' });
  }

  // Same name not allowed twice in one shop
  const exists = await Role.findOne({ where: { workspaceId: req.workspace.id, name: name.trim() } });
  if (exists) {
    return res.status(400).json({ success: false, message: 'A role with this name already exists' });
  }

  const role = await Role.create({
    workspaceId: req.workspace.id,   // always THIS shop, never from the body
    name: name.trim(),
    isAdmin: false,
    permissions: cleanPermissions(permissions),
  });

  res.status(201).json({ success: true, message: 'Role created', data: role });
}

// PUT /w/:slug/roles/:id
async function updateRole(req, res) {
  const { name, permissions } = req.body || {};

  // Find the role ONLY inside this shop
  const role = await Role.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!role) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }
  if (role.isAdmin) {
    return res.status(400).json({ success: false, message: 'The Admin role cannot be changed' });
  }

  if (name && name.trim()) role.name = name.trim();
  if (permissions) role.permissions = cleanPermissions(permissions);
  await role.save();

  res.json({ success: true, message: 'Role updated', data: role });
}

// DELETE /w/:slug/roles/:id
async function deleteRole(req, res) {
  const role = await Role.findOne({ where: { id: req.params.id, workspaceId: req.workspace.id } });
  if (!role) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }
  if (role.isAdmin) {
    return res.status(400).json({ success: false, message: 'The Admin role cannot be deleted' });
  }

  const inUse = await WorkspaceMember.count({ where: { roleId: role.id } });
  if (inUse > 0) {
    return res.status(400).json({ success: false, message: `This role is used by ${inUse} user(s)` });
  }

  await role.destroy();
  res.json({ success: true, message: 'Role deleted' });
}

module.exports = { getMeta, listRoles, createRole, updateRole, deleteRole };