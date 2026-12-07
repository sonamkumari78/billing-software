const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const WorkspaceMember = sequelize.define('WorkspaceMember', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  roleId: { type: DataTypes.INTEGER, allowNull: false },
  branchId: { type: DataTypes.INTEGER, allowNull: true },   // NULL = can work in all branches
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
}, {
  tableName: 'workspace_members',
  underscored: true,
  indexes: [
    { unique: true, fields: ['workspace_id', 'user_id'] }, // same user can't be added twice
  ],
});

module.exports = WorkspaceMember;