const sequelize = require('../config/db');
const User = require('./User');
const Workspace = require('./Workspace');
const Role = require('./Role');
const WorkspaceMember = require('./WorkspaceMember');
const PasswordOtp = require('./PasswordOtp');

const BusinessProfile = require('./BusinessProfile');
const TaxRate = require('./TaxRate');
const NumberSeries = require('./NumberSeries');

const Customer = require('./Customer');

const Item = require('./Item');

const Invoice = require('./Invoice');
const InvoiceItem = require('./InvoiceItem');

const Payment = require('./Payment');

const Branch = require('./Branch');
const InvoiceTemplate = require('./InvoiceTemplate');

const Quotation = require('./Quotation');
const QuotationItem = require('./QuotationItem');


const CreditNote = require('./CreditNote');
const CreditNoteItem = require('./CreditNoteItem');

const Option = require('./Option');
const AuditLog = require('./AuditLog');
const LoginAttempt = require('./LoginAttempt');
const CustomField = require('./CustomField');
const CustomValue = require('./CustomValue');


// A workspace has many roles and many members
Workspace.hasMany(Role, { foreignKey: 'workspaceId' });
Role.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Workspace.hasMany(WorkspaceMember, { foreignKey: 'workspaceId' });
WorkspaceMember.belongsTo(Workspace, { foreignKey: 'workspaceId' });

// A user can be a member of many workspaces
User.hasMany(WorkspaceMember, { foreignKey: 'userId' });
WorkspaceMember.belongsTo(User, { foreignKey: 'userId' });

// Each membership has one role
Role.hasMany(WorkspaceMember, { foreignKey: 'roleId' });
WorkspaceMember.belongsTo(Role, { foreignKey: 'roleId' });

// A user can have many OTPs (only the latest one is used)
User.hasMany(PasswordOtp, { foreignKey: 'userId' });
PasswordOtp.belongsTo(User, { foreignKey: 'userId' });



// Shop settings
Workspace.hasOne(BusinessProfile, { foreignKey: 'workspaceId' });
BusinessProfile.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Workspace.hasMany(TaxRate, { foreignKey: 'workspaceId' });
TaxRate.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Workspace.hasMany(NumberSeries, { foreignKey: 'workspaceId' });
NumberSeries.belongsTo(Workspace, { foreignKey: 'workspaceId' });


Workspace.hasMany(Customer, { foreignKey: 'workspaceId' });
Customer.belongsTo(Workspace, { foreignKey: 'workspaceId' });


Workspace.hasMany(Item, { foreignKey: 'workspaceId' });
Item.belongsTo(Workspace, { foreignKey: 'workspaceId' });

// Each item has one GST rate (if the rate is deleted → item's taxRateId becomes NULL)
TaxRate.hasMany(Item, { foreignKey: 'taxRateId' });
Item.belongsTo(TaxRate, { foreignKey: 'taxRateId' });




// Invoices
Workspace.hasMany(Invoice, { foreignKey: 'workspaceId' });
Invoice.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Customer.hasMany(Invoice, { foreignKey: 'customerId' });
Invoice.belongsTo(Customer, { foreignKey: 'customerId' });

// invoice.lines = its rows. Deleting an invoice deletes its rows.
Invoice.hasMany(InvoiceItem, { foreignKey: 'invoiceId', as: 'lines', onDelete: 'CASCADE' });
InvoiceItem.belongsTo(Invoice, { foreignKey: 'invoiceId' });

Item.hasMany(InvoiceItem, { foreignKey: 'itemId' });
InvoiceItem.belongsTo(Item, { foreignKey: 'itemId' });


// Payments
Workspace.hasMany(Payment, { foreignKey: 'workspaceId' });
Payment.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Invoice.hasMany(Payment, { foreignKey: 'invoiceId' });
Payment.belongsTo(Invoice, { foreignKey: 'invoiceId' });

Customer.hasMany(Payment, { foreignKey: 'customerId' });
Payment.belongsTo(Customer, { foreignKey: 'customerId' });



// Branches
Workspace.hasMany(Branch, { foreignKey: 'workspaceId' });
Branch.belongsTo(Workspace, { foreignKey: 'workspaceId' });

// Invoice template (one per company)
Workspace.hasOne(InvoiceTemplate, { foreignKey: 'workspaceId' });
InvoiceTemplate.belongsTo(Workspace, { foreignKey: 'workspaceId' });


// Quotations
Workspace.hasMany(Quotation, { foreignKey: 'workspaceId' });
Quotation.belongsTo(Workspace, { foreignKey: 'workspaceId' });

Quotation.hasMany(QuotationItem, { foreignKey: 'quotationId', as: 'lines', onDelete: 'CASCADE' });
QuotationItem.belongsTo(Quotation, { foreignKey: 'quotationId' });



// Credit notes
Workspace.hasMany(CreditNote, { foreignKey: 'workspaceId' });
CreditNote.belongsTo(Workspace, { foreignKey: 'workspaceId' });

CreditNote.hasMany(CreditNoteItem, { foreignKey: 'creditNoteId', as: 'lines', onDelete: 'CASCADE' });
CreditNoteItem.belongsTo(CreditNote, { foreignKey: 'creditNoteId' });


// Payment modes and units (lists the company manages in Settings)
Workspace.hasMany(Option, { foreignKey: 'workspaceId' });
Option.belongsTo(Workspace, { foreignKey: 'workspaceId' });


module.exports = {
  sequelize, User, Workspace, Role, WorkspaceMember, PasswordOtp,
  BusinessProfile, TaxRate, NumberSeries, Customer, Item,
  Invoice, InvoiceItem, Payment, Branch, InvoiceTemplate, Quotation, QuotationItem, CreditNote, CreditNoteItem,
  Option, AuditLog, LoginAttempt, CustomField, CustomValue,
};