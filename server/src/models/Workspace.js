const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Workspace = sequelize.define('Workspace', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(150), allowNull: false },          // Sharma Electronics
  slug: { type: DataTypes.STRING(100), allowNull: false, unique: true }, // sharma-electronics
  status: { type: DataTypes.ENUM('active', 'suspended'), defaultValue: 'active' },
  theme: { type: DataTypes.JSON, allowNull: true },                  // colors, font, logo ...
  createdBy: { type: DataTypes.INTEGER, allowNull: false },          // Super Admin's user id
}, {
  tableName: 'workspaces',
  underscored: true,
});

module.exports = Workspace;