const { Op, fn, col } = require('sequelize');
const bcrypt = require('bcryptjs');

const {
  sequelize, User, Workspace, Role, WorkspaceMember,
  BusinessProfile, TaxRate, NumberSeries, Customer, Item, Invoice, InvoiceItem, Payment, Branch, InvoiceTemplate,
  Quotation, QuotationItem, CreditNote, CreditNoteItem, Option, AuditLog, CustomField, CustomValue,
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

// ---------- Workspace admins (Super Admin adds / removes the admins of a company) ----------

// GET /api/v1/platform/workspaces/:id/admins
async function listAdmins(req, res) {
  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) return res.status(404).json({ success: false, message: 'Workspace not found' });

  const members = await WorkspaceMember.findAll({
    where: { workspaceId: workspace.id },
    include: [
      { model: User, attributes: ['id', 'name', 'email', 'isActive'] },
      { model: Role, attributes: ['id', 'name', 'isAdmin'], where: { isAdmin: true } }, // only admin roles
    ],
    order: [['id', 'ASC']],
  });

  res.json({
    success: true,
    data: members.map((m) => ({
      memberId: m.id,
      userId: m.User.id,
      name: m.User.name,
      email: m.User.email,
      isActive: m.User.isActive && m.status === 'active',
    })),
  });
}

// POST /api/v1/platform/workspaces/:id/admins   body: { email, name?, password? }
// Existing login → only the email is needed. New person → name and password too.
async function addAdmin(req, res) {
  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) return res.status(404).json({ success: false, message: 'Workspace not found' });

  const body = req.body || {};
  const email = String(body.email || '').trim();
  const name = String(body.name || '').trim();
  const password = String(body.password || '');

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'A valid email is required' });
  }

  // The role that can do everything in this company (made if it is missing)
  let adminRole = await Role.findOne({ where: { workspaceId: workspace.id, isAdmin: true } });
  if (!adminRole) {
    adminRole = await Role.create({ workspaceId: workspace.id, name: 'Admin', isAdmin: true, permissions: {} });
  }

  let user = await User.findOne({ where: { email } });
  if (user && user.isSuperAdmin) {
    return res.status(400).json({ success: false, message: 'The Super Admin cannot be a workspace admin' });
  }

  if (!user) {
    if (!name) return res.status(400).json({ success: false, message: 'Name is required for a new person' });
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters with letters and numbers' });
    }
    user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  }

  const member = await WorkspaceMember.findOne({ where: { workspaceId: workspace.id, userId: user.id } });
  if (member) {
    if (member.roleId === adminRole.id && member.status === 'active') {
      return res.status(400).json({ success: false, message: `${user.name} is already an admin of this company` });
    }
    // Already in the company with another role → make them an admin
    await member.update({ roleId: adminRole.id, status: 'active', branchId: null });
  } else {
    await WorkspaceMember.create({ workspaceId: workspace.id, userId: user.id, roleId: adminRole.id });
  }

  res.status(201).json({ success: true, message: `${user.name} is now an admin of ${workspace.name}` });
}

// DELETE /api/v1/platform/workspaces/:id/admins/:memberId
async function removeAdmin(req, res) {
  const workspace = await Workspace.findByPk(req.params.id);
  if (!workspace) return res.status(404).json({ success: false, message: 'Workspace not found' });

  const member = await WorkspaceMember.findOne({
    where: { id: req.params.memberId, workspaceId: workspace.id },
    include: [{ model: Role, attributes: ['id', 'isAdmin'] }, { model: User, attributes: ['id', 'name'] }],
  });
  if (!member || !member.Role || !member.Role.isAdmin) {
    return res.status(404).json({ success: false, message: 'Admin not found' });
  }

  // At least one active admin must remain
  const others = await WorkspaceMember.count({
    where: { workspaceId: workspace.id, status: 'active', id: { [Op.ne]: member.id } },
    include: [{ model: Role, attributes: [], where: { isAdmin: true } }],
  });
  if (others === 0) {
    return res.status(400).json({ success: false, message: 'At least one admin must remain. Add another admin first.' });
  }

  await member.destroy();
  res.json({ success: true, message: `${member.User.name} was removed from this company` });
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

    // Quotations and their lines
    const quotations = await Quotation.findAll({ where: { workspaceId }, attributes: ['id'], transaction: t });
    const quotationIds = quotations.map((q) => q.id);
    if (quotationIds.length) await QuotationItem.destroy({ where: { quotationId: quotationIds }, transaction: t });
    await Quotation.destroy({ where: { workspaceId }, transaction: t });

    // Credit notes and their lines
    const creditNotes = await CreditNote.findAll({ where: { workspaceId }, attributes: ['id'], transaction: t });
    const creditNoteIds = creditNotes.map((c) => c.id);
    if (creditNoteIds.length) await CreditNoteItem.destroy({ where: { creditNoteId: creditNoteIds }, transaction: t });
    await CreditNote.destroy({ where: { workspaceId }, transaction: t });

    await Item.destroy({ where: { workspaceId }, transaction: t });
    await Customer.destroy({ where: { workspaceId }, transaction: t });
    await TaxRate.destroy({ where: { workspaceId }, transaction: t });
    await NumberSeries.destroy({ where: { workspaceId }, transaction: t });
    await BusinessProfile.destroy({ where: { workspaceId }, transaction: t });
    await InvoiceTemplate.destroy({ where: { workspaceId }, transaction: t });
    await Option.destroy({ where: { workspaceId }, transaction: t });
    await AuditLog.destroy({ where: { workspaceId }, transaction: t });
    await CustomValue.destroy({ where: { workspaceId }, transaction: t });
    await CustomField.destroy({ where: { workspaceId }, transaction: t });
    await Branch.destroy({ where: { workspaceId }, transaction: t });
    await WorkspaceMember.destroy({ where: { workspaceId }, transaction: t });
    await Role.destroy({ where: { workspaceId }, transaction: t });
    await workspace.destroy({ transaction: t });
  });

  res.json({ success: true, message: `Workspace "${workspace.name}" deleted` });
}

// ---------- GET /api/v1/platform/stats (numbers for the Super Admin dashboard) ----------
const BILLED = ['issued', 'partially_paid', 'paid'];

async function getStats(req, res) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;

  // The last 12 months, oldest first
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
      label: d.toLocaleString('en-IN', { month: 'short' }),
      title: d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
    });
  }
  const yearAgo = `${months[0].key}-01`;
  const monthExpr = fn('DATE_FORMAT', col('invoice_date'), '%Y-%m');

  const [total, active, suspended, users, invoices, salesAll, paidAll, recent, topRows, monthlyRows] = await Promise.all([
    Workspace.count(),
    Workspace.count({ where: { status: 'active' } }),
    Workspace.count({ where: { status: 'suspended' } }),
    User.count({ where: { isSuperAdmin: false } }),
    Invoice.count({ where: { status: BILLED } }),
    Invoice.sum('grandTotal', { where: { status: BILLED } }),
    Invoice.sum('amountPaid', { where: { status: BILLED } }),
    Workspace.findAll({ order: [['id', 'DESC']], limit: 5 }),
    Invoice.findAll({
      where: { status: BILLED },
      attributes: [['workspace_id', 'workspaceId'], [fn('SUM', col('grand_total')), 'total'], [fn('COUNT', col('id')), 'invoices']],
      group: ['workspace_id'],
      order: [[fn('SUM', col('grand_total')), 'DESC']],
      limit: 5,
      raw: true,
    }),
    Invoice.findAll({
      where: { status: BILLED, invoiceDate: { [Op.gte]: yearAgo } },
      attributes: [[monthExpr, 'ym'], [fn('SUM', col('grand_total')), 'total'], [fn('COUNT', col('id')), 'invoices']],
      group: [monthExpr],
      raw: true,
    }),
  ]);

  // Newest companies (with their brand color and logo)
  const recentList = await Promise.all(recent.map(async (w) => {
    const theme = getTheme(w.theme);
    return {
      id: w.id,
      name: w.name,
      slug: w.slug,
      status: w.status,
      createdAt: w.createdAt,
      brandColor: theme.brandColor,
      logoUrl: theme.logoUrl,
      memberCount: await WorkspaceMember.count({ where: { workspaceId: w.id } }),
    };
  }));

  // Top companies by sales
  const found = await Workspace.findAll({ where: { id: topRows.map((r) => r.workspaceId) } });
  const top = topRows.map((r) => {
    const w = found.find((x) => x.id === r.workspaceId);
    const theme = getTheme(w?.theme);
    return {
      workspaceId: r.workspaceId,
      name: w?.name || '-',
      slug: w?.slug || '',
      brandColor: theme.brandColor,
      logoUrl: theme.logoUrl,
      invoices: Number(r.invoices),
      total: r2(r.total),
    };
  });

  // Sales per month (months with no sales = 0)
  const monthly = months.map((m) => {
    const row = monthlyRows.find((x) => x.ym === m.key);
    return { label: m.label, title: m.title, total: r2(row?.total), invoices: Number(row?.invoices || 0) };
  });

  // This month vs last month
  const thisMonth = monthly[11];
  const lastMonth = monthly[10];
  const salesChange = lastMonth.total > 0
    ? Math.round(((thisMonth.total - lastMonth.total) / lastMonth.total) * 100)
    : null;

  res.json({
    success: true,
    data: {
      workspaces: { total, active, suspended },
      users,
      invoices,
      invoicesMonth: thisMonth.invoices,
      salesAll: r2(salesAll),
      paidAll: r2(paidAll),
      salesMonth: thisMonth.total,
      salesChange,
      collectionRate: Number(salesAll) > 0 ? Math.round((Number(paidAll || 0) / Number(salesAll)) * 1000) / 10 : null,
      monthLabel: now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      monthly,
      recent: recentList,
      top,
    },
  });
}

module.exports = {
  createWorkspace, listWorkspaces, updateWorkspace, updateWorkspaceStatus, deleteWorkspace, getStats,
  listAdmins, addAdmin, removeAdmin,
};