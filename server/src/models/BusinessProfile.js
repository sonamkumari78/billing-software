const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// One profile per shop — printed on every invoice
const BusinessProfile = sequelize.define('BusinessProfile', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
  legalName: { type: DataTypes.STRING(150), allowNull: false },
  gstin: { type: DataTypes.STRING(15) },        // empty = not GST registered
  address: { type: DataTypes.STRING(255) },
  city: { type: DataTypes.STRING(80) },
  stateCode: { type: DataTypes.STRING(2) },      // '33' = Tamil Nadu → decides CGST+SGST or IGST
  pincode: { type: DataTypes.STRING(6) },
  phone: { type: DataTypes.STRING(15) },
  email: { type: DataTypes.STRING(120) },
  invoiceTerms: { type: DataTypes.TEXT },        // printed at the bottom of invoices
}, {
  tableName: 'business_profiles',
  underscored: true,
});

module.exports = BusinessProfile;