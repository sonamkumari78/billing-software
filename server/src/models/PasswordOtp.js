const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const PasswordOtp = sequelize.define('PasswordOtp', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  otpHash: { type: DataTypes.STRING, allowNull: false },     // never store the real OTP
  expiresAt: { type: DataTypes.DATE, allowNull: false },     // valid 10 minutes
  attempts: { type: DataTypes.INTEGER, defaultValue: 0 },    // wrong tries
  used: { type: DataTypes.BOOLEAN, defaultValue: false },    // one-time use
}, {
  tableName: 'password_otps',
  underscored: true,
});

module.exports = PasswordOtp;