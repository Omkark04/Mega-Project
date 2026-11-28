const ActivityLog = require('../models/ActivityLog');

exports.log = ({ companyId, actorId, action, entity, changes, metadata }) =>
  ActivityLog.create({ companyId, actorId, action, entity, changes, metadata }).catch(() => null);
