const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// One row = one choice in a list the company manages: a payment mode or a unit
const Option = sequelize.define('Option', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  kind: { type: DataTypes.STRING(20), allowNull: false },     // 'payment_mode' or 'unit'
  value: { type: DataTypes.STRING(30), allowNull: false },    // saved on payments / items: upi, bank_transfer, kg ...
  label: { type: DataTypes.STRING(30), allowNull: false },    // shown to people: UPI, Bank transfer, kg ...
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // off = hidden in forms
}, {
  tableName: 'workspace_options',
  underscored: true,
  indexes: [{ unique: true, fields: ['workspace_id', 'kind', 'value'] }],
});

module.exports = Option;