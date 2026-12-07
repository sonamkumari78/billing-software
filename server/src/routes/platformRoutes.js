const router = require('express').Router();
const auth = require('../middleware/auth');
const isSuperAdmin = require('../middleware/isSuperAdmin');
const c = require('../controllers/platformController');

// Every route here: must be logged in AND be Super Admin
router.use(auth, isSuperAdmin);

router.get('/workspaces', c.listWorkspaces);
router.get('/stats', c.getStats);
router.post('/workspaces', c.createWorkspace);
router.put('/workspaces/:id', c.updateWorkspace);
router.patch('/workspaces/:id/status', c.updateWorkspaceStatus);
router.delete('/workspaces/:id', c.deleteWorkspace);

module.exports = router;