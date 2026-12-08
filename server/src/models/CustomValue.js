const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// The answer for one field on one customer / item
const CustomValue = sequelize.define('CustomValue', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  fieldId: { type: DataTypes.INTEGER, allowNull: false },
  entity: { type: DataTypes.STRING(20), allowNull: false },
  entityId: { type: DataTypes.INTEGER, allowNull: false },
  value: { type: DataTypes.STRING(500) },
}, {
  tableName: 'custom_values',
  underscored: true,
  indexes: [
    { unique: true, fields: ['field_id', 'entity_id'] },
    { fields: ['workspace_id', 'entity', 'entity_id'] },
  ],
});

module.exports = CustomValue;
