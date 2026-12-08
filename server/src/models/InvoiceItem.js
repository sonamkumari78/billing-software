const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const money = () => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

// One row = one line on the invoice
const InvoiceItem = sequelize.define('InvoiceItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  invoiceId: { type: DataTypes.INTEGER, allowNull: false },
  itemId: { type: DataTypes.INTEGER },
  description: { type: DataTypes.STRING(255), allowNull: false },
  hsnCode: { type: DataTypes.STRING(8) },
  unit: { type: DataTypes.STRING(20) },
  quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false },
  rate: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  taxRate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  discountPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 }, // % off the price, before GST
  taxableAmount: money(),
  cgst: money(),
  sgst: money(),
  igst: money(),
  lineTotal: money(),
}, {
  tableName: 'invoice_items',
  underscored: true,
});

module.exports = InvoiceItem;



