const { Branch } = require('../models');

// Which branch should a list / the dashboard show?
//  - staff locked to one branch → always that branch
//  - admin → the branch picked with ?branchId=3, or null = all branches
function branchFilter(req) {
  if (req.member.branchId) return req.member.branchId;
  const picked = Number(req.query.branchId);
  return picked > 0 ? picked : null;
}

// Check the branch sent by a form. Returns { branchId } or { error }
async function pickBranch(workspaceId, member, wanted) {
  if (member.branchId) return { branchId: member.branchId }; // staff: always their own branch

  const id = Number(wanted) || null;
  if (id) {
    const branch = await Branch.findOne({ where: { id, workspaceId, isActive: true } });
    if (!branch) return { error: 'Branch not found or inactive' };
    return { branchId: branch.id };
  }

  // Nothing chosen: allowed only if the company has no branches at all
  const count = await Branch.count({ where: { workspaceId, isActive: true } });
  if (count > 0) return { error: 'Please select a branch' };
  return { branchId: null };
}

module.exports = { branchFilter, pickBranch };