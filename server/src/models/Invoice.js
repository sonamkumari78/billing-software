const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// A FUNCTION → every field gets its own new object (sharing one object breaks Sequelize)
const money = () => ({ type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 });

const Invoice = sequelize.define('Invoice', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  number: { type: DataTypes.STRING(40) }, // NULL while draft → "INV-0001" when issued
  status: {
    type: DataTypes.ENUM('draft', 'issued', 'partially_paid', 'paid', 'cancelled'),
    allowNull: false,
    defaultValue: 'draft',
  },

  customerId: { type: DataTypes.INTEGER, allowNull: false },
  // Copy of the customer at billing time — editing the customer later won't change old invoices
  branchId: { type: DataTypes.INTEGER, allowNull: true },   // which branch made this invoice (NULL = head office)
  customerName: { type: DataTypes.STRING(150), allowNull: false },
  customerGstin: { type: DataTypes.STRING(15) },
  customerAddress: { type: DataTypes.STRING(255) },
  placeOfSupply: { type: DataTypes.STRING(2), allowNull: false },
  isInterState: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },

  invoiceDate: { type: DataTypes.DATEONLY, allowNull: false },
  dueDate: { type: DataTypes.DATEONLY },

  subtotal: money(),
  cgstTotal: money(),
  sgstTotal: money(),
  igstTotal: money(),
  taxTotal: money(),
  roundOff: money(),
  grandTotal: money(),
  amountPaid: money(),

  notes: { type: DataTypes.TEXT },
  createdBy: { type: DataTypes.INTEGER },
}, {
  tableName: 'invoices',
  underscored: true,
  indexes: [
    { unique: true, fields: ['workspace_id', 'number'] },
    { fields: ['workspace_id', 'status'] },
  ],
});

module.exports = Invoice;