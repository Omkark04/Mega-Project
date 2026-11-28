const router = require('express').Router();
const c = require('../controllers/analytics.controller');
const v = require('../validators/analytics.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.get('/company/overview', authenticate, requireTenant, authorize('analytics:company'), c.companyOverview);
router.get('/company/projects-by-status', authenticate, requireTenant, authorize('analytics:company'), c.projectsByStatus);
router.get('/company/tasks-by-priority', authenticate, requireTenant, authorize('analytics:company'), c.tasksByPriority);
router.get('/company/employee-productivity', authenticate, requireTenant, authorize('analytics:company'), validate({ query: v.productivity }), c.employeeProductivity);
router.get('/company/monthly-completion', authenticate, requireTenant, authorize('analytics:company'), validate({ query: v.monthly }), c.monthlyCompletion);
router.get('/company/department-performance', authenticate, requireTenant, authorize('analytics:company'), c.departmentPerformance);
router.get('/manager/overview', authenticate, requireTenant, authorize('analytics:manager'), c.managerOverview);
router.get('/me', authenticate, requireTenant, authorize('analytics:me'), c.me);
router.get('/platform', authenticate, authorize('analytics:platform'), c.platform);

module.exports = router;
