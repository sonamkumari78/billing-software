const router = require('express').Router();
const auth = require('../middleware/auth');
const isSuperAdmin = require('../middleware/isSuperAdmin');
const c = require('../controllers/platformController');

// Every route here: must be logged in AND be Super Admin
router.use(auth, isSuperAdmin);

router.get('/workspaces', c.listWorkspaces);
router.post('/workspaces', c.createWorkspace);
router.patch('/workspaces/:id/status', c.updateWorkspaceStatus);

module.exports = router;