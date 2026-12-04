const router = require('express').Router({ mergeParams: true }); // mergeParams = can read :slug
const auth = require('../middleware/auth');
const loadWorkspace = require('../middleware/loadWorkspace');
const checkPermission = require('../middleware/checkPermission');
const roles = require('../controllers/roleController');
const users = require('../controllers/userController');

const settings = require('../controllers/settingsController');

// Every shop API: logged in + member of this shop
router.use(auth, loadWorkspace);

// GET /w/:slug/me → my shop, my role, my permissions (for the sidebar later)
router.get('/me', (req, res) => {
  res.json({
    success: true,
    data: {
      workspace: { id: req.workspace.id, name: req.workspace.name, slug: req.workspace.slug },
      role: { id: req.role.id, name: req.role.name, isAdmin: req.role.isAdmin, permissions: req.role.permissions },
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

module.exports = router;