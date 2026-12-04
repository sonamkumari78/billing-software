const sequelize = require('../config/db');
const User = require('./User');
const Workspace = require('./Workspace');
const Role = require('./Role');
const WorkspaceMember = require('./WorkspaceMember');
const PasswordOtp = require('./PasswordOtp');

// A workspace has many roles and many members
Workspace.hasMany(Role, { foreignKey: 'workspaceId' });
Role.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Workspace.hasMany(WorkspaceMember, { foreignKey: 'workspaceId' });
WorkspaceMember.belongsTo(Workspace, { foreignKey: 'workspaceId' });

// A user can be a member of many workspaces
User.hasMany(WorkspaceMember, { foreignKey: 'userId' });
WorkspaceMember.belongsTo(User, { foreignKey: 'userId' });

// Each membership has one role
Role.hasMany(WorkspaceMember, { foreignKey: 'roleId' });
WorkspaceMember.belongsTo(Role, { foreignKey: 'roleId' });

// A user can have many OTPs (only the latest one is used)
User.hasMany(PasswordOtp, { foreignKey: 'userId' });
PasswordOtp.belongsTo(User, { foreignKey: 'userId' });

module.exports = { sequelize, User, Workspace, Role, WorkspaceMember, PasswordOtp };