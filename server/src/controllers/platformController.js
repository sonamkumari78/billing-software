const bcrypt = require('bcryptjs');
const {
  sequelize, User, Workspace, Role, WorkspaceMember,
  BusinessProfile, TaxRate, NumberSeries, Customer, Item, Invoice, InvoiceItem, Payment, Branch,
} = require('../models');
const { getTheme, readTheme } = require('../config/theme');

// "Sharma Electronics" -> "sharma-electronics"
function makeSlug(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// POST /api/v1/platform/workspaces
async function createWorkspace(req, res) {
  const body = req.body || {};
  const { name, adminName, adminEmail, adminPassword } = body;

  // 1. CHECK input
  if (!name || !adminName || !adminEmail) {
    return res.status(400).json({ success: false, message: 'name, adminName and adminEmail are required' });
  }
  const result = readTheme(body.theme, null);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  // 2. Make a unique slug (sharma-electronics, sharma-electronics-2 ...)
  const base = makeSlug(name);
  let slug = base;
  let n = 2;
  while (await Workspace.findOne({ where: { slug } })) {
    slug = `${base}-${n++}`;
  }

  // 3. Do everything in ONE transaction (all saved, or nothing saved)
  const t = await sequelize.transaction();
  try {
    // 3a. Create the workspace
    const workspace = await Workspace.create(
      { name, slug, createdBy: req.user.id, theme: result.theme },
      { transaction: t }
    );

    // 3b. Create the "Admin" role for this workspace (can do everything)
    const adminRole = await Role.create(
      { workspaceId: workspace.id, name: 'Admin', isAdmin: true, permissions: {} },
      { transaction: t }
    );

    // 3c. Find or create the admin user
    let adminUser = await User.findOne({ where: { email: adminEmail }, transaction: t });
    if (!adminUser) {
      if (!adminPassword || adminPassword.length < 8) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'adminPassword must be at least 8 characters' });
      }
      adminUser = await User.create(
        { name: adminName, email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 10) },
        { transaction: t }
      );
    }

    // 3d. Add the admin user to the workspace with the Admin role
    await WorkspaceMember.create(
      { workspaceId: workspace.id, userId: adminUser.id, roleId: adminRole.id },
      { transaction: t }
    );

    await t.commit();

    // 4. REPLY
    res.status(201).json({
      success: true,
      message: 'Workspace created',
      data: { workspace, admin: { id: adminUser.id, name: adminUser.name, email: adminUser.email } },
    });
  } catch (err) {
    await t.rollback();
    throw err;
  }
}

// GET /api/v1/platform/workspaces
async function listWorkspaces(req, res) {
  const workspaces = await Workspace.findAll({
    include: [{ model: WorkspaceMember, attributes: ['id'] }],
    order: [['createdAt', 'DESC']],
  });

  res.json({
    success: true,
    data: workspaces.map((w) => ({
      id: w.id,
      name: w.name,
      slug: w.slug,
      status: w.status,
      theme: getTheme(w.theme),
      memberCount: w.WorkspaceMembers.length,
      createdAt: w.createdAt,
    })),
  });
}

// PUT /api/v1/platform/workspaces/:id   body: { name, theme: { brandColor, fontFamily ... } }
async function updateWorkspace(req, res) {
  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) {
    return res.status(404).json({ success: false, message: 'Workspace not found' });
  }

  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) return res.status(400).json({ success: false, message: 'Business name is required' });

  const result = readTheme(body.theme, workspace.theme);
  if (result.error) return res.status(400).json({ success: false, message: result.error });

  // The slug (URL name) never changes, so old links keep working
  await workspace.update({ name, theme: result.theme });
  res.json({ success: true, message: 'Workspace updated', data: workspace });
}

// PATCH /api/v1/platform/workspaces/:id/status
async function updateWorkspaceStatus(req, res) {
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ success: false, message: 'status must be active or suspended' });
  }

  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) {
    return res.status(404).json({ success: false, message: 'Workspace not found' });
  }

  workspace.status = status;
  await workspace.save();
  res.json({ success: true, message: `Workspace ${status}`, data: workspace });
}

// DELETE /api/v1/platform/workspaces/:id   body: { confirmSlug: "derma" }
// Deletes the workspace AND all its data (customers, invoices, payments ...). Cannot be undone.
async function deleteWorkspace(req, res) {
  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) {
    return res.status(404).json({ success: false, message: 'Workspace not found' });
  }

  // Safety: the caller must type the URL name to confirm
  const { confirmSlug } = req.body || {};
  if (confirmSlug !== workspace.slug) {
    return res.status(400).json({ success: false, message: `Type "${workspace.slug}" to confirm deleting` });
  }

  const workspaceId = workspace.id;

  // Delete children first, then parents (the database requires this order)
  await sequelize.transaction(async (t) => {
    const invoices = await Invoice.findAll({ where: { workspaceId }, attributes: ['id'], transaction: t });
    const invoiceIds = invoices.map((i) => i.id);

    await Payment.destroy({ where: { workspaceId }, transaction: t });
    if (invoiceIds.length) await InvoiceItem.destroy({ where: { invoiceId: invoiceIds }, transaction: t });
    await Invoice.destroy({ where: { workspaceId }, transaction: t });
    await Item.destroy({ where: { workspaceId }, transaction: t });
    await Customer.destroy({ where: { workspaceId }, transaction: t });
    await TaxRate.destroy({ where: { workspaceId }, transaction: t });
    await NumberSeries.destroy({ where: { workspaceId }, transaction: t });
    await BusinessProfile.destroy({ where: { workspaceId }, transaction: t });
    await Branch.destroy({ where: { workspaceId }, transaction: t });
    await WorkspaceMember.destroy({ where: { workspaceId }, transaction: t });
    await Role.destroy({ where: { workspaceId }, transaction: t });
    await workspace.destroy({ transaction: t });
  });

  res.json({ success: true, message: `Workspace "${workspace.name}" deleted` });
}

module.exports = { createWorkspace, listWorkspaces, updateWorkspace, updateWorkspaceStatus, deleteWorkspace };