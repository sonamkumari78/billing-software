const { AuditLog } = require('../models');

// Writes one line in the audit log.
// It must NEVER break the real work, so any problem here is only printed.
//   await logAudit(req, 'invoice.issued', 'invoice', invoice.id, invoice.number, 'optional details');
async function logAudit(req, action, entity, entityId, reference, details) {
  try {
    await AuditLog.create({
      workspaceId: req.workspace.id,
      userId: req.user ? req.user.id : null,
      userName: req.user ? req.user.name : null,
      action,
      entity,
      entityId: entityId || null,
      reference: reference ? String(reference).slice(0, 60) : null,
      details: details ? String(details).slice(0, 500) : null,
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = { logAudit };
