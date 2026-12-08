const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// Counts wrong passwords per email. Too many in a row = the account is locked for a while.
const LoginAttempt = sequelize.define('LoginAttempt', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  email: { type: DataTypes.STRING(150), allowNull: false, unique: true },
  failedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lockedUntil: { type: DataTypes.DATE },
}, {
  tableName: 'login_attempts',
  underscored: true,
});

module.exports = LoginAttempt;
