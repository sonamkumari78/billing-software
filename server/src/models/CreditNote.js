const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const money = () => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

const CreditNote = sequelize.define('CreditNote', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  number: { type: DataTypes.STRING(40), allowNull: false },   // CN-0001
  invoiceId: { type: DataTypes.INTEGER, allowNull: false },
  invoiceNumber: { type: DataTypes.STRING(40) },               // copy, for easy listing

  customerId: { type: DataTypes.INTEGER, allowNull: false },
  branchId: { type: DataTypes.INTEGER, allowNull: true },
  customerName: { type: DataTypes.STRING(150), allowNull: false },
  customerGstin: { type: DataTypes.STRING(15) },
  customerAddress: { type: DataTypes.STRING(255) },
  placeOfSupply: { type: DataTypes.STRING(2), allowNull: false },
  isInterState: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },

  noteDate: { type: DataTypes.DATEONLY, allowNull: false },
  reason: { type: DataTypes.STRING(255) },

  subtotal: money(),
  cgstTotal: money(),
  sgstTotal: money(),
  igstTotal: money(),
  taxTotal: money(),
  roundOff: money(),
  grandTotal: money(),

  createdBy: { type: DataTypes.INTEGER },
}, {
  tableName: 'credit_notes',
  underscored: true,
  indexes: [
    { unique: true, fields: ['workspace_id', 'number'] },
    { fields: ['invoice_id'] },
  ],
});

module.exports = CreditNote;