const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const { ROLES } = require('../config/constants');

module.exports = (io, socket) => {
  socket.on('project:join', async ({ projectId } = {}, ack) => {
    try {
      const { userId, companyId, role } = socket.data;
      if (!companyId || !projectId) return ack?.({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid projectId' } });
      const project = await Project.findOne({ _id: projectId, companyId, deletedAt: null }).select('managerId').lean();
      if (!project) return ack?.({ ok: false, error: { code: 'NOT_FOUND', message: 'Project not found' } });

      const allowed = role === ROLES.COMPANY_ADMIN
        || (project.managerId && String(project.managerId) === String(userId))
        || !!(await ProjectMember.exists({ companyId, projectId, userId }));
      if (!allowed) return ack?.({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a project member' } });

      socket.join(`project:${projectId}`);
      return ack?.({ ok: true });
    } catch {
      return ack?.({ ok: false, error: { code: 'INTERNAL_ERROR', message: 'Could not join project room' } });
    }
  });

  socket.on('project:leave', ({ projectId } = {}) => {
    if (projectId) socket.leave(`project:${projectId}`);
  });
};
