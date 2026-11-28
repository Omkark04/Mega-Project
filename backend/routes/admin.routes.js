const router = require('express').Router();
const c = require('../controllers/admin.controller');
const v = require('../validators/admin.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

router.use(authenticate, authorize('platform:manage'));

router.get('/companies', validate({ query: v.listCompanies }), c.listCompanies);
router.post('/companies', validate({ body: v.createCompany }), c.createCompany);
router.get('/companies/:id', validate({ params: idParam }), c.getCompany);
router.patch('/companies/:id/status', validate({ params: idParam, body: v.setStatus }), c.setCompanyStatus);
router.delete('/companies/:id', validate({ params: idParam }), c.deleteCompany);
router.get('/stats', c.platformStats);

module.exports = router;
