const router = require('express').Router();
const c = require('../controllers/project.controller');
const v = require('../validators/project.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/', authorize('project:view'), validate({ query: v.list }), c.list);
router.post('/', authorize('project:create'), validate({ body: v.create }), c.create);
router.get('/:id', authorize('project:view'), validate({ params: idParam }), c.get);
router.patch('/:id', authorize('project:update'), validate({ params: idParam, body: v.update }), c.update);
router.patch('/:id/manager', authorize('project:assignManager'), validate({ params: idParam, body: v.assignManager }), c.assignManager);
router.patch('/:id/status', authorize('project:update'), validate({ params: idParam, body: v.setStatus }), c.setStatus);
router.delete('/:id', authorize('project:delete'), validate({ params: idParam }), c.remove);
router.get('/:id/members', authorize('project:view'), validate({ params: idParam }), c.listMembers);
router.post('/:id/members', authorize('member:manage'), validate({ params: idParam, body: v.addMember }), c.addMember);
router.delete('/:id/members/:userId', authorize('member:manage'), validate({ params: v.removeMemberParams }), c.removeMember);
router.get('/:id/activity', authorize('project:view'), validate({ params: idParam, query: v.activity }), c.activity);
router.get('/:id/summary-stats', authorize('project:view'), validate({ params: idParam }), c.summaryStats);

module.exports = router;
