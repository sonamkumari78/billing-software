const router = require('express').Router();
const auth = require('../middleware/auth');
const { login, me, changePassword, forgotPassword, resetPassword } = require('../controllers/authController');

router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/me', auth, me);
router.put('/change-password', auth, changePassword);

module.exports = router;