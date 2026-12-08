const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// A field the company adds itself, for example "Warranty (months)" on items
const CustomField = sequelize.define('CustomField', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  entity: { type: DataTypes.STRING(20), allowNull: false },          // customer | item
  label: { type: DataTypes.STRING(60), allowNull: false },
  type: { type: DataTypes.STRING(20), allowNull: false },            // text | number | date | dropdown | checkbox
  options: { type: DataTypes.STRING(500) },                          // dropdown choices, separated by commas
  required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'custom_fields',
  underscored: true,
  indexes: [{ fields: ['workspace_id', 'entity'] }],
});

module.exports = CustomField;
