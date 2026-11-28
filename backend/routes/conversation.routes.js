const router = require('express').Router();
const c = require('../controllers/conversation.controller');
const v = require('../validators/conversation.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant, authorize('chat:use'));

router.get('/', c.list);
router.post('/', validate({ body: v.create }), c.create);
router.get('/:id', validate({ params: idParam }), c.get);
router.patch('/:id', validate({ params: idParam, body: v.update }), c.update);
router.post('/:id/participants', validate({ params: idParam, body: v.addParticipant }), c.addParticipant);
router.delete('/:id/participants/:userId', validate({ params: v.removeParticipantParams }), c.removeParticipant);
router.get('/:id/messages', validate({ params: idParam, query: v.listMessages }), c.listMessages);
router.post('/:id/messages', validate({ params: idParam, body: v.sendMessage }), c.sendMessage);
router.post('/:id/read', validate({ params: idParam, body: v.markRead }), c.markRead);

module.exports = router;
