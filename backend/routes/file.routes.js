const router = require('express').Router();
const c = require('../controllers/file.controller');
const v = require('../validators/file.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');
const { uploadLimiter } = require('../middleware/rateLimit');

router.use(uploadLimiter, authenticate, requireTenant);

router.post('/presign', authorize('file:upload'), validate({ body: v.presign }), c.presign);
router.post('/:id/confirm', authorize('file:upload'), validate({ params: idParam }), c.confirm);
router.get('/:id/download', validate({ params: idParam }), c.download);
router.delete('/:id', authorize('file:upload'), validate({ params: idParam }), c.remove);

module.exports = router;
