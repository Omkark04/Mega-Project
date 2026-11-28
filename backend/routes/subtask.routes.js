const router = require('express').Router();
const c = require('../controllers/subtask.controller');
const v = require('../validators/subtask.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/tasks/:id/subtasks', authorize('task:view'), validate({ params: idParam }), c.list);
router.post('/tasks/:id/subtasks', authorize('task:update'), validate({ params: idParam, body: v.create }), c.create);
router.patch('/subtasks/:id', authorize('task:update'), validate({ params: idParam, body: v.update }), c.update);
router.delete('/subtasks/:id', authorize('task:update'), validate({ params: idParam }), c.remove);

module.exports = router;
