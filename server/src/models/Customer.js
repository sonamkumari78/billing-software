const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Customer = sequelize.define('Customer', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(150), allowNull: false },
  gstin: { type: DataTypes.STRING(15) },          // empty = unregistered customer (B2C)
  phone: { type: DataTypes.STRING(15) },
  email: { type: DataTypes.STRING(120) },
  address: { type: DataTypes.STRING(255) },
  city: { type: DataTypes.STRING(80) },
  stateCode: { type: DataTypes.STRING(2) },        // place of supply → CGST+SGST or IGST
  pincode: { type: DataTypes.STRING(6) },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'customers',
  underscored: true,
  indexes: [{ fields: ['workspace_id', 'name'] }], // fast search by name inside a shop
});

module.exports = Customer;