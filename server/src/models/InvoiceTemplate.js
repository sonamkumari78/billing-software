const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// One invoice design per company (images are saved as text inside the database)
const InvoiceTemplate = sequelize.define('InvoiceTemplate', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
  layout: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'classic' }, // classic | modern | minimal
  headerImage: { type: DataTypes.TEXT('medium') },
  footerImage: { type: DataTypes.TEXT('medium') },
  signatureImage: { type: DataTypes.TEXT('medium') },
  headerNote: { type: DataTypes.STRING(255) },
  footerNote: { type: DataTypes.STRING(500) },
  bankDetails: { type: DataTypes.TEXT },
  signatureLabel: { type: DataTypes.STRING(60) },
  showHsn: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'invoice_templates',
  underscored: true,
});

module.exports = InvoiceTemplate;