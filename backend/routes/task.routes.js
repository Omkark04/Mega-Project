const router = require('express').Router();
const c = require('../controllers/task.controller');
const v = require('../validators/task.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/projects/:projectId/tasks', authorize('task:view'), validate({ params: v.projectParam, query: v.list }), c.list);
router.post('/projects/:projectId/tasks', authorize('task:create'), validate({ params: v.projectParam, body: v.create }), c.create);
router.post('/projects/:projectId/tasks/bulk', authorize('task:create'), validate({ params: v.projectParam, body: v.bulkCreate }), c.bulkCreate);
router.get('/tasks/mine', authorize('task:view'), validate({ query: v.list }), c.mine);
router.get('/tasks/:id', authorize('task:view'), validate({ params: idParam }), c.get);
router.patch('/tasks/:id', authorize('task:update'), validate({ params: idParam, body: v.update }), c.update);
router.patch('/tasks/:id/move', authorize('task:update'), validate({ params: idParam, body: v.move }), c.move);
router.patch('/tasks/:id/assign', authorize('task:assign'), validate({ params: idParam, body: v.assign }), c.assign);
router.delete('/tasks/:id', authorize('task:delete'), validate({ params: idParam }), c.remove);
router.get('/tasks/:id/activity', authorize('task:view'), validate({ params: idParam }), c.activity);
router.get('/tasks/:id/attachments', authorize('task:view'), validate({ params: idParam }), c.attachments);

module.exports = router;
