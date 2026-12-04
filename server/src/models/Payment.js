const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Payment = sequelize.define('Payment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  workspaceId: { type: DataTypes.INTEGER, allowNull: false },
  number: { type: DataTypes.STRING(40), allowNull: false },          // PAY-0001 (receipt number)
  invoiceId: { type: DataTypes.INTEGER, allowNull: false },
  customerId: { type: DataTypes.INTEGER, allowNull: false },
  paymentDate: { type: DataTypes.DATEONLY, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  mode: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'cash' }, // cash, upi, card...
  reference: { type: DataTypes.STRING(100) },                        // UPI ref / cheque no.
  notes: { type: DataTypes.STRING(255) },
  createdBy: { type: DataTypes.INTEGER },
}, {
  tableName: 'payments',
  underscored: true,
  indexes: [
    { unique: true, fields: ['workspace_id', 'number'] },
    { fields: ['invoice_id'] },
  ],
});

module.exports = Payment;