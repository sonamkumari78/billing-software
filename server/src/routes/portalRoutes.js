const express = require('express');
const auth = require('../middleware/auth');
const c = require('../controllers/portalController');

const router = express.Router();

router.use(auth); // any logged-in person; the controller filters by their email

router.get('/companies', c.myCompanies);
router.get('/:slug/invoices', c.myInvoices);
router.get('/:slug/invoices/:id', c.myInvoice);
router.get('/:slug/payments', c.myPayments);

module.exports = router;