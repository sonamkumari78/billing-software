const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const money = () => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

const Quotation = sequelize.define('Quotation', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  number: { type: DataTypes.STRING(40) }, // QT-0001
  status: {
    type: DataTypes.ENUM('draft', 'sent', 'accepted', 'rejected', 'converted'),
    allowNull: false,
    defaultValue: 'draft',
  },

  customerId: { type: DataTypes.INTEGER, allowNull: false },
  branchId: { type: DataTypes.INTEGER, allowNull: true },
  customerName: { type: DataTypes.STRING(150), allowNull: false },
  customerGstin: { type: DataTypes.STRING(15) },
  customerAddress: { type: DataTypes.STRING(255) },
  placeOfSupply: { type: DataTypes.STRING(2), allowNull: false },
  isInterState: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },

  quotationDate: { type: DataTypes.DATEONLY, allowNull: false },
  validUntil: { type: DataTypes.DATEONLY },

  subtotal: money(),
  cgstTotal: money(),
  sgstTotal: money(),
  igstTotal: money(),
  taxTotal: money(),
  roundOff: money(),
  grandTotal: money(),

  notes: { type: DataTypes.TEXT },
  invoiceId: { type: DataTypes.INTEGER },   // set when it is converted to an invoice
  createdBy: { type: DataTypes.INTEGER },
}, {
  tableName: 'quotations',
  underscored: true,
  indexes: [
    { unique: true, fields: ['workspace_id', 'number'] },
    { fields: ['workspace_id', 'status'] },
  ],
});

module.exports = Quotation;