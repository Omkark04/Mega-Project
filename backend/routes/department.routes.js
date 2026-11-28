const router = require('express').Router();
const c = require('../controllers/department.controller');
const v = require('../validators/department.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/', authorize('department:view'), c.list);
router.post('/', authorize('department:manage'), validate({ body: v.create }), c.create);
router.patch('/:id', authorize('department:manage'), validate({ params: idParam, body: v.update }), c.update);
router.delete('/:id', authorize('department:manage'), validate({ params: idParam, query: v.remove }), c.remove);

module.exports = router;
