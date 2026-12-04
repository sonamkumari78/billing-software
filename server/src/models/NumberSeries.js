const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// INV-0001, INV-0002 ... one row per document type per shop
const NumberSeries = sequelize.define('NumberSeries', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  docType: { type: DataTypes.ENUM('invoice', 'quotation', 'payment', 'credit_note'), allowNull: false },
  prefix: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '' },  // "INV-"
  nextNumber: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 }, // 1
  padding: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 4 },    // 4 → 0001
}, {
  tableName: 'number_series',
  underscored: true,
  indexes: [{ unique: true, fields: ['workspace_id', 'doc_type'] }],
});

module.exports = NumberSeries;