const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const TaxRate = sequelize.define('TaxRate', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(50), allowNull: false },        // "GST 18%"
  rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },     // 18.00 (DECIMAL = exact, good for money)
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },     // off = hidden when making invoices
}, {
  tableName: 'tax_rates',
  underscored: true,
  indexes: [{ unique: true, fields: ['workspace_id', 'name'] }], // no duplicate names in one shop
});

module.exports = TaxRate;