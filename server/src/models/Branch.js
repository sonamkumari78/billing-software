const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// One shop location of a company (Zomato Andheri, Zomato Bandra ...)
const Branch = sequelize.define('Branch', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(150), allowNull: false },   // Andheri Branch
  code: { type: DataTypes.STRING(20), allowNull: false },    // AND
  address: { type: DataTypes.STRING(255) },
  city: { type: DataTypes.STRING(100) },
  stateCode: { type: DataTypes.STRING(2) },
  gstin: { type: DataTypes.STRING(15) },
  phone: { type: DataTypes.STRING(20) },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'branches',
  underscored: true,
  indexes: [{ unique: true, fields: ['workspace_id', 'code'] }], // same code can't repeat in one company
});

module.exports = Branch;