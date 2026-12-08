const router = require('express').Router({ mergeParams: true }); // mergeParams = can read :slug
const auth = require('../middleware/auth');
const loadWorkspace = require('../middleware/loadWorkspace');
const checkPermission = require('../middleware/checkPermission');

const roles = require('../controllers/roleController');
const users = require('../controllers/userController');
const settings = require('../controllers/settingsController');
const customers = require('../controllers/customerController');
const items = require('../controllers/itemController');
const invoices = require('../controllers/invoiceController');
const payments = require('../controllers/paymentController');
const dashboard = require('../controllers/dashboardController');
const branches = require('../controllers/branchController');
const invoiceTemplate = require('../controllers/invoiceTemplateController');
const reports = require('../controllers/reportController');
const statement = require('../controllers/statementController');
const portal = require('../controllers/portalController');
const audit = require('../controllers/auditController');
const invoiceEmail = require('../controllers/invoiceEmailController');
const customFields = require('../controllers/customFieldController');


const { BusinessProfile, TaxRate, Branch } = require('../models');
const { STATES } = require('../config/states');

const { getTheme } = require('../config/theme');


const quotations = require('../controllers/quotationController');


const creditNotes = require('../controllers/creditNoteController');

const options = require('../controllers/optionController');

// Every shop API: logged in + member of this shop
router.use(auth, loadWorkspace);

// GET /w/:slug/me → my shop (with its look), my role, my permissions (for the sidebar)
router.get('/me', (req, res) => {
  res.json({
    success: true,
    data: {
      workspace: {
        id: req.workspace.id,
        name: req.workspace.name,
        slug: req.workspace.slug,
        theme: getTheme(req.workspace.theme),
      },
      role: {
        id: req.role.id,
        name: req.role.name,
        isAdmin: req.role.isAdmin,
        permissions: req.role.permissions,
      },
    },
  });
});

// Roles
router.get('/roles/meta', checkPermission('roles', 'view'), roles.getMeta);
router.get('/roles', checkPermission('roles', 'view'), roles.listRoles);
router.post('/roles', checkPermission('roles', 'create'), roles.createRole);
router.put('/roles/:id', checkPermission('roles', 'edit'), roles.updateRole);
router.delete('/roles/:id', checkPermission('roles', 'delete'), roles.deleteRole);

// Users (members of this shop)
router.get('/users', checkPermission('users', 'view'), users.listUsers);
router.post('/users', checkPermission('users', 'create'), users.addUser);
router.put('/users/:memberId', checkPermission('users', 'edit'), users.updateUser);
router.delete('/users/:memberId', checkPermission('users', 'delete'), users.removeUser);

// Settings (business profile, tax rates, numbering)
router.get('/settings', checkPermission('settings', 'view'), settings.getSettings);
router.put('/settings/profile', checkPermission('settings', 'edit'), settings.updateProfile);
router.post('/settings/tax-rates', checkPermission('settings', 'edit'), settings.createTaxRate);
router.put('/settings/tax-rates/:id', checkPermission('settings', 'edit'), settings.updateTaxRate);
router.delete('/settings/tax-rates/:id', checkPermission('settings', 'edit'), settings.deleteTaxRate);
router.put('/settings/series/:id', checkPermission('settings', 'edit'), settings.updateSeries);

// Payment modes and units (lists the company manages)
router.get('/options', options.listActive); // any member — used by the payment and item forms
router.get('/settings/options', checkPermission('settings', 'view'), options.listAll);
router.post('/settings/options', checkPermission('settings', 'edit'), options.createOption);
router.put('/settings/options/:id', checkPermission('settings', 'edit'), options.updateOption);
router.delete('/settings/options/:id', checkPermission('settings', 'edit'), options.deleteOption);

// States list + this shop's state (any member can read it — used by forms)
router.get('/states', async (req, res) => {
  const profile = await BusinessProfile.findOne({ where: { workspaceId: req.workspace.id } });
  res.json({ success: true, data: { states: STATES, defaultStateCode: profile?.stateCode || '' } });
});

// Active GST rates (any member can read — used by item and invoice forms)
router.get('/tax-rates', async (req, res) => {
  await settings.ensureDefaults(req.workspace); // creates GST 0/5/12/18/28% the first time
  const rates = await TaxRate.findAll({
    where: { workspaceId: req.workspace.id, isActive: true },
    order: [['rate', 'ASC']],
  });
  res.json({ success: true, data: rates });
});

// Customers
router.get('/customers', checkPermission('customers', 'view'), customers.listCustomers);
router.get('/customers/:id', checkPermission('customers', 'view'), customers.getCustomer);
router.post('/customers', checkPermission('customers', 'create'), customers.createCustomer);
router.put('/customers/:id', checkPermission('customers', 'edit'), customers.updateCustomer);
router.delete('/customers/:id', checkPermission('customers', 'delete'), customers.deleteCustomer);
router.post('/customers/:id/portal-access', checkPermission('customers', 'edit'), portal.grantAccess);

// Items
router.get('/items', checkPermission('items', 'view'), items.listItems);
router.post('/items', checkPermission('items', 'create'), items.createItem);
router.put('/items/:id', checkPermission('items', 'edit'), items.updateItem);
router.delete('/items/:id', checkPermission('items', 'delete'), items.deleteItem);





// Invoices
router.get('/invoices', checkPermission('invoices', 'view'), invoices.listInvoices);
router.get('/invoices/:id', checkPermission('invoices', 'view'), invoices.getInvoice);
router.post('/invoices', checkPermission('invoices', 'create'), invoices.createInvoice);
router.put('/invoices/:id', checkPermission('invoices', 'edit'), invoices.updateInvoice);
router.post('/invoices/:id/issue', checkPermission('invoices', 'create'), invoices.issueInvoice);
router.post('/invoices/:id/email', checkPermission('invoices', 'view'), invoiceEmail.emailInvoice);
router.post('/invoices/:id/cancel', checkPermission('invoices', 'delete'), invoices.cancelInvoice);
router.delete('/invoices/:id', checkPermission('invoices', 'delete'), invoices.deleteInvoice);

router.get('/quotations', checkPermission('invoices', 'view'), quotations.listQuotations);
router.get('/quotations/:id', checkPermission('invoices', 'view'), quotations.getQuotation);
router.post('/quotations', checkPermission('invoices', 'create'), quotations.createQuotation);
router.put('/quotations/:id', checkPermission('invoices', 'edit'), quotations.updateQuotation);
router.post('/quotations/:id/status', checkPermission('invoices', 'edit'), quotations.setStatus);
router.post('/quotations/:id/convert', checkPermission('invoices', 'create'), quotations.convertToInvoice);
router.delete('/quotations/:id', checkPermission('invoices', 'delete'), quotations.deleteQuotation);


router.get('/credit-notes', checkPermission('invoices', 'view'), creditNotes.listCreditNotes);
router.get('/credit-notes/:id', checkPermission('invoices', 'view'), creditNotes.getCreditNote);
router.post('/credit-notes', checkPermission('invoices', 'create'), creditNotes.createCreditNote);
router.get('/invoices/:id/creditable', checkPermission('invoices', 'view'), creditNotes.creditable);

// Payments
router.get('/payments', checkPermission('payments', 'view'), payments.listPayments);
router.post('/payments', checkPermission('payments', 'create'), payments.createPayment);
router.post('/payments/customer', checkPermission('payments', 'create'), payments.receiveFromCustomer);
router.delete('/payments/:id', checkPermission('payments', 'delete'), payments.deletePayment);

// Dashboard
router.get('/dashboard', checkPermission('dashboard', 'view'), dashboard.getDashboard);

// Reports
router.get('/reports/statement', checkPermission('reports', 'view'), statement.getStatement);
router.get('/reports', checkPermission('reports', 'view'), reports.getReports);

// Custom fields (extra fields on customers and items) and their saved answers
router.get('/custom-fields', customFields.listActive);          // any member: the forms need it
router.get('/settings/custom-fields', checkPermission('settings', 'view'), customFields.listAll);
router.post('/settings/custom-fields', checkPermission('settings', 'edit'), customFields.createField);
router.put('/settings/custom-fields/:id', checkPermission('settings', 'edit'), customFields.updateField);
router.delete('/settings/custom-fields/:id', checkPermission('settings', 'edit'), customFields.deleteField);
router.get('/custom-values/:entity/:entityId', customFields.getValues);      // permission checked inside
router.put('/custom-values/:entity/:entityId', customFields.saveValues);     // permission checked inside

// Audit log (who did what) — uses the Settings permission
router.get('/audit-logs', checkPermission('settings', 'view'), audit.listAuditLogs);

// Active branches (any member can read — used by the invoice form and user form).
// Branch staff only get their own branch.
router.get('/branches/active', async (req, res) => {
  const where = { workspaceId: req.workspace.id, isActive: true };
  if (req.member.branchId) where.id = req.member.branchId;

  const branches = await Branch.findAll({ where, attributes: ['id', 'name', 'code'], order: [['name', 'ASC']] });
  res.json({ success: true, data: { branches, lockedBranchId: req.member.branchId || null } });
});
// Branches (uses the Settings permission)
router.get('/branches', checkPermission('settings', 'view'), branches.listBranches);
router.post('/branches', checkPermission('settings', 'edit'), branches.createBranch);
router.put('/branches/:id', checkPermission('settings', 'edit'), branches.updateBranch);
router.delete('/branches/:id', checkPermission('settings', 'edit'), branches.deleteBranch);
// Invoice template
router.get('/invoice-template', checkPermission('settings', 'view'), invoiceTemplate.getTemplate);
router.put('/invoice-template', checkPermission('settings', 'edit'), invoiceTemplate.saveTemplate);

module.exports = router;