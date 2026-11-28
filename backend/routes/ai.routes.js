const router = require('express').Router();
const c = require('../controllers/ai.controller');
const v = require('../validators/ai.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');
const { aiLimiter } = require('../middleware/rateLimit');

router.use(aiLimiter, authenticate, requireTenant);

router.post('/generate-tasks', authorize('ai:generateTasks'), validate({ body: v.generateTasks }), c.generateTasks);
router.post('/task-description', authorize('ai:describeTask'), validate({ body: v.taskDescription }), c.taskDescription);
router.post('/project-summary/:projectId', authorize('ai:summary'), validate({ params: v.projectParam }), c.projectSummary);

module.exports = router;
