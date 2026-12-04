const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Item = sequelize.define('Item', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(150), allowNull: false },
  type: { type: DataTypes.ENUM('goods', 'service'), allowNull: false, defaultValue: 'goods' },
  hsnCode: { type: DataTypes.STRING(8) },                     // HSN (goods) or SAC (services)
  unit: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pcs' },
  salePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 }, // price WITHOUT GST
  taxRateId: { type: DataTypes.INTEGER },                     // which GST % applies
  description: { type: DataTypes.STRING(255) },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'items',
  underscored: true,
  indexes: [{ fields: ['workspace_id', 'name'] }],
});

module.exports = Item;