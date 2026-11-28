const router = require('express').Router();
const c = require('../controllers/employee.controller');
const v = require('../validators/employee.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/', authorize('employee:view'), validate({ query: v.list }), c.list);
router.post('/', authorize('employee:manage'), validate({ body: v.create }), c.create);
router.get('/:id', authorize('employee:view'), validate({ params: idParam }), c.get);
router.patch('/:id', authorize('employee:manage'), validate({ params: idParam, body: v.update }), c.update);
router.delete('/:id', authorize('employee:manage'), validate({ params: idParam, query: v.remove }), c.remove);

module.exports = router;
