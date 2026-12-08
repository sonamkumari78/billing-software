const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// One row = one important thing that happened (who did what, and when)
const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  userId: { type: DataTypes.INTEGER },
  userName: { type: DataTypes.STRING(100) },          // copy, so the name stays even if the user is removed
  action: { type: DataTypes.STRING(40), allowNull: false },   // invoice.issued, payment.created ...
  entity: { type: DataTypes.STRING(30), allowNull: false },   // invoice, payment, credit_note ...
  entityId: { type: DataTypes.INTEGER },
  reference: { type: DataTypes.STRING(60) },          // INV-0001, PAY-0001 ...
  details: { type: DataTypes.STRING(500) },           // for example the cancel reason
}, {
  tableName: 'audit_logs',
  underscored: true,
  indexes: [
    { fields: ['workspace_id', 'id'] },
    { fields: ['entity', 'entity_id'] },
  ],
});

module.exports = AuditLog;
