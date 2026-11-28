const router = require('express').Router();
const c = require('../controllers/comment.controller');
const v = require('../validators/comment.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/tasks/:id/comments', authorize('task:view'), validate({ params: idParam }), c.list);
router.post('/tasks/:id/comments', authorize('comment:create'), validate({ params: idParam, body: v.create }), c.create);
router.patch('/comments/:id', authorize('comment:create'), validate({ params: idParam, body: v.update }), c.update);
router.delete('/comments/:id', authorize('comment:create'), validate({ params: idParam }), c.remove);

module.exports = router;
