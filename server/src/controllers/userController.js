const bcrypt = require('bcryptjs');
const { User, Role, WorkspaceMember, Branch } = require('../models');
const { sendMail } = require('../services/mailer');

// Count active admins in this shop (to never leave a shop without an admin)
async function countActiveAdmins(workspaceId) {
  return WorkspaceMember.count({
    where: { workspaceId, status: 'active' },
    include: [{ model: Role, where: { isAdmin: true } }],
  });
}

// Find a member ONLY inside this shop
async function findMember(req) {
  return WorkspaceMember.findOne({
    where: { id: req.params.memberId, workspaceId: req.workspace.id },
    include: [{ model: Role }, { model: User, attributes: ['id', 'name', 'email'] }],
  });
}

// GET /w/:slug/users
async function listUsers(req, res) {
  const members = await WorkspaceMember.findAll({
    where: { workspaceId: req.workspace.id },
    include: [
      { model: User, attributes: ['id', 'name', 'email'] },
      { model: Role, attributes: ['id', 'name', 'isAdmin'] },
    ],
    order: [['id', 'ASC']],
  });

  const branches = await Branch.findAll({ where: { workspaceId: req.workspace.id }, attributes: ['id', 'name', 'code'] });
  const branchOf = Object.fromEntries(branches.map((b) => [b.id, b]));

  res.json({
    success: true,
    data: members.map((m) => ({
      memberId: m.id,
      userId: m.User.id,
      name: m.User.name,
      email: m.User.email,
      roleId: m.Role.id,
      roleName: m.Role.name,
      isAdmin: m.Role.isAdmin,
      branchId: m.branchId,
      branchName: m.branchId ? branchOf[m.branchId]?.name || '-' : 'All branches',
      status: m.status,
      isMe: m.User.id === req.user.id,
    })),
  });
}

// POST /w/:slug/users
async function addUser(req, res) {
  const { name, email, password, roleId, branchId: wantedBranch } = req.body || {};

  // 1. CHECK
  if (!name || !email || !roleId) {
    return res.status(400).json({ success: false, message: 'name, email and roleId are required' });
  }

  // 2. Role must belong to THIS shop
  const role = await Role.findOne({ where: { id: roleId, workspaceId: req.workspace.id } });
  if (!role) {
    return res.status(400).json({ success: false, message: 'Invalid role' });
  }

  // 2b. Branch (optional). Admins always work in all branches.
  let branchId = null;
  if (!role.isAdmin && wantedBranch) {
    const branch = await Branch.findOne({ where: { id: wantedBranch, workspaceId: req.workspace.id, isActive: true } });
    if (!branch) return res.status(400).json({ success: false, message: 'Invalid branch' });
    branchId = branch.id;
  }

  // 3. Find or create the user account
  let user = await User.findOne({ where: { email } });
  if (!user) {
    if (!password || password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters for a new user' });
    }
    user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  }

  // 4. Not already in this shop?
  const already = await WorkspaceMember.findOne({ where: { workspaceId: req.workspace.id, userId: user.id } });
  if (already) {
    return res.status(400).json({ success: false, message: 'This user is already in this business' });
  }

  // 5. Add to the shop
  const member = await WorkspaceMember.create({
    workspaceId: req.workspace.id, userId: user.id, roleId: role.id, branchId,
  });

  // Invitation email with the company's own login link (a failed email never blocks adding the user)
  let emailed = false;
  try {
    const origin = req.get('origin') || process.env.CLIENT_URL || '';
    const link = `${origin}/login/${req.workspace.slug}`;
    // Wait at most 8 seconds for the email server, so adding a user is never slow
    await Promise.race([sendMail({
      to: user.email,
      subject: `You were added to ${req.workspace.name}`,
      text: `Hello ${user.name},\n\nYou were added to ${req.workspace.name} as ${role.name}.\nLog in here: ${link}\n`,
      html: `<p>Hello ${user.name},</p><p>You were added to <b>${req.workspace.name}</b> as <b>${role.name}</b>.</p><p><a href="${link}">Log in here</a></p><p>Use the email this message was sent to and the password you were given by your admin.</p>`,
    }), new Promise((_, reject) => setTimeout(() => reject(new Error('Email timed out')), 8000))]);
    emailed = true;
  } catch (err) {
    console.error('Invitation email failed:', err.message);
  }

  res.status(201).json({
    success: true,
    message: emailed ? `User added. An invitation email was sent to ${user.email}.` : 'User added',
    data: { memberId: member.id },
  });
}

// PUT /w/:slug/users/:memberId   body: { roleId } and/or { status } and/or { branchId }
async function updateUser(req, res) {
  const { roleId, status, branchId } = req.body || {};
  const member = await findMember(req);
  if (!member) {
    return res.status(404).json({ success: false, message: 'User not found in this business' });
  }

  const isMe = member.userId === req.user.id;
  let newRole = null;

  // Change role
  if (roleId) {
    const role = await Role.findOne({ where: { id: roleId, workspaceId: req.workspace.id } });
    if (!role) return res.status(400).json({ success: false, message: 'Invalid role' });

    // Removing admin rights from the last admin is not allowed
    if (member.Role.isAdmin && !role.isAdmin && (await countActiveAdmins(req.workspace.id)) <= 1) {
      return res.status(400).json({ success: false, message: 'A business must have at least one Admin' });
    }
    member.roleId = role.id;
    newRole = role;
  }

  // Change branch ("" or null = all branches)
  if (branchId !== undefined) {
    if (branchId === null || branchId === '') {
      member.branchId = null;
    } else {
      const branch = await Branch.findOne({ where: { id: branchId, workspaceId: req.workspace.id, isActive: true } });
      if (!branch) return res.status(400).json({ success: false, message: 'Invalid branch' });
      member.branchId = branch.id;
    }
  }

  // Admins always work in every branch
  if ((newRole || member.Role).isAdmin) member.branchId = null;

  // Activate / deactivate
  if (status) {
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be active or inactive' });
    }
    if (isMe && status === 'inactive') {
      return res.status(400).json({ success: false, message: 'You cannot deactivate yourself' });
    }
    if (status === 'inactive' && member.Role.isAdmin && (await countActiveAdmins(req.workspace.id)) <= 1) {
      return res.status(400).json({ success: false, message: 'A business must have at least one Admin' });
    }
    member.status = status;
  }

  await member.save();
  res.json({ success: true, message: 'User updated' });
}

// DELETE /w/:slug/users/:memberId   (removes from THIS shop only; the account stays)
async function removeUser(req, res) {
  const member = await findMember(req);
  if (!member) {
    return res.status(404).json({ success: false, message: 'User not found in this business' });
  }
  if (member.userId === req.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot remove yourself' });
  }
  if (member.Role.isAdmin && (await countActiveAdmins(req.workspace.id)) <= 1) {
    return res.status(400).json({ success: false, message: 'A business must have at least one Admin' });
  }

  await member.destroy();
  res.json({ success: true, message: 'User removed from this business' });
}

module.exports = { listUsers, addUser, updateUser, removeUser };