const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const money = () => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

// One row = one returned line
const CreditNoteItem = sequelize.define('CreditNoteItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  creditNoteId: { type: DataTypes.INTEGER, allowNull: false },
  invoiceItemId: { type: DataTypes.INTEGER, allowNull: false },  // which invoice line this returns
  itemId: { type: DataTypes.INTEGER },
  description: { type: DataTypes.STRING(255), allowNull: false },
  hsnCode: { type: DataTypes.STRING(8) },
  unit: { type: DataTypes.STRING(20) },
  quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false },
  rate: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  taxRate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  taxableAmount: money(),
  cgst: money(),
  sgst: money(),
  igst: money(),
  lineTotal: money(),
}, {
  tableName: 'credit_note_items',
  underscored: true,
});

module.exports = CreditNoteItem;