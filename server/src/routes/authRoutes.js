const router = require('express').Router();
const auth = require('../middleware/auth');
const { login, me, forgotPassword, resetPassword } = require('../controllers/authController');

router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/me', auth, me);

module.exports = router;