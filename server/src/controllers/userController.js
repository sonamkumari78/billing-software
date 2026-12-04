const bcrypt = require('bcryptjs');
const { User, Role, WorkspaceMember } = require('../models');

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
      status: m.status,
      isMe: m.User.id === req.user.id,
    })),
  });
}

// POST /w/:slug/users
async function addUser(req, res) {
  const { name, email, password, roleId } = req.body || {};

  // 1. CHECK
  if (!name || !email || !roleId) {
    return res.status(400).json({ success: false, message: 'name, email and roleId are required' });
  }

  // 2. Role must belong to THIS shop
  const role = await Role.findOne({ where: { id: roleId, workspaceId: req.workspace.id } });
  if (!role) {
    return res.status(400).json({ success: false, message: 'Invalid role' });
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
  const member = await WorkspaceMember.create({ workspaceId: req.workspace.id, userId: user.id, roleId: role.id });

  res.status(201).json({ success: true, message: 'User added', data: { memberId: member.id } });
}

// PUT /w/:slug/users/:memberId   body: { roleId } and/or { status }
async function updateUser(req, res) {
  const { roleId, status } = req.body || {};
  const member = await findMember(req);
  if (!member) {
    return res.status(404).json({ success: false, message: 'User not found in this business' });
  }

  const isMe = member.userId === req.user.id;

  // Change role
  if (roleId) {
    const role = await Role.findOne({ where: { id: roleId, workspaceId: req.workspace.id } });
    if (!role) return res.status(400).json({ success: false, message: 'Invalid role' });

    // Removing admin rights from the last admin is not allowed
    if (member.Role.isAdmin && !role.isAdmin && (await countActiveAdmins(req.workspace.id)) <= 1) {
      return res.status(400).json({ success: false, message: 'A business must have at least one Admin' });
    }
    member.roleId = role.id;
  }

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