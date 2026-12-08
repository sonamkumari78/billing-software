const { Op } = require('sequelize');
const { AuditLog } = require('../models');
const { clean } = require('../utils/validate');

// ---------- GET /w/:slug/audit-logs?q=INV-0001&entity=invoice&limit=100 ----------
// Newest first. Only this company's entries.
async function listAuditLogs(req, res) {
  const q = clean(req.query.q);
  const entity = clean(req.query.entity);
  const limit = Math.min(Number(req.query.limit) || 200, 500);

  const where = { workspaceId: req.workspace.id };
  if (entity) where.entity = entity;
  if (q) {
    where[Op.or] = [
      { reference: { [Op.like]: `%${q}%` } },
      { userName: { [Op.like]: `%${q}%` } },
      { details: { [Op.like]: `%${q}%` } },
    ];
  }

  const rows = await AuditLog.findAll({ where, order: [['id', 'DESC']], limit });
  res.json({ success: true, data: rows });
}

module.exports = { listAuditLogs };
