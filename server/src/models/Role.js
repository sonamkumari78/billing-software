const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Role = sequelize.define('Role', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(50), allowNull: false },     // Admin, Billing Staff
  isAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },  // admin = can do everything
  // Example: { "customers": ["view","create"], "invoices": ["view","create","edit"] }
  permissions: { type: DataTypes.JSON, defaultValue: {} },
}, {
  tableName: 'roles',
  underscored: true,
});

module.exports = Role;