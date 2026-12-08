const { DataTypes } = require('sequelize');
const { sequelize } = require('../models');

// sequelize.sync() only creates NEW tables. This adds NEW columns to tables that already exist.
// It is safe to run on every start: a column that is already there is skipped.
async function ensureColumns() {
  const qi = sequelize.getQueryInterface();

  // Discount % on every invoice line (0 = no discount, so old invoices stay exactly the same)
  const lines = await qi.describeTable('invoice_items');
  if (!lines.discount_percent) {
    await qi.addColumn('invoice_items', 'discount_percent', {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    });
    console.log(' Added column invoice_items.discount_percent');
  }
}

module.exports = { ensureColumns };
