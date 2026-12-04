const { Workspace, WorkspaceMember, Role } = require('../models');

// Runs before every shop API: /api/v1/w/:slug/...
async function loadWorkspace(req, res, next) {
  const { slug } = req.params;

  // 1. Does the shop exist?
  const workspace = await Workspace.findOne({ where: { slug } });
  if (!workspace) {
    return res.status(404).json({ success: false, message: 'Workspace not found' });
  }

  // 2. Is it active?
  if (workspace.status !== 'active') {
    return res.status(403).json({ success: false, message: 'This workspace is suspended' });
  }

  // 3. Is the logged-in user an active member of THIS shop?
  const member = await WorkspaceMember.findOne({
    where: { workspaceId: workspace.id, userId: req.user.id, status: 'active' },
    include: [{ model: Role }],
  });
  if (!member) {
    return res.status(403).json({ success: false, message: 'You are not a member of this workspace' });
  }

  // 4. Save for the next steps
  req.workspace = workspace;
  req.member = member;
  req.role = member.Role;
  next();
}

module.exports = loadWorkspace;