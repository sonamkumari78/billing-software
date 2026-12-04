const bcrypt = require('bcryptjs');
const { sequelize, User, Workspace, Role, WorkspaceMember } = require('../models');

// "Sharma Electronics" -> "sharma-electronics"
function makeSlug(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// POST /api/v1/platform/workspaces
async function createWorkspace(req, res) {
  const { name, adminName, adminEmail, adminPassword } = req.body;

  // 1. CHECK input
  if (!name || !adminName || !adminEmail) {
    return res.status(400).json({ success: false, message: 'name, adminName and adminEmail are required' });
  }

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
      { name, slug, createdBy: req.user.id },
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
      memberCount: w.WorkspaceMembers.length,
      createdAt: w.createdAt,
    })),
  });
}

// PATCH /api/v1/platform/workspaces/:id/status
async function updateWorkspaceStatus(req, res) {
  const { status } = req.body;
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

module.exports = { createWorkspace, listWorkspaces, updateWorkspaceStatus };