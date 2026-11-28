const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Company = require('../models/Company');
const ApiError = require('./ApiError');
const { ROLES } = require('../config/constants');

let ioInstance = null;
exports.setIO = (io) => { ioInstance = io; };
exports.emitToProject = (projectId, event, payload) => {
  if (ioInstance) ioInstance.to(`project:${projectId}`).emit(event, payload);
};

// Verify project exists in tenant and caller can view it (company_admin, manager, or project member).
exports.loadProjectForView = async (req, projectId) => {
  const project = await Project.findOne({ _id: projectId, companyId: req.companyId, deletedAt: null });
  if (!project) throw ApiError.notFound('Project not found');
  if (req.user.role === ROLES.COMPANY_ADMIN) return { project, isManager: true };

  const isManager = project.managerId && String(project.managerId) === String(req.user._id);
  if (isManager) return { project, isManager: true };

  const member = await ProjectMember.findOne({ companyId: req.companyId, projectId: project._id, userId: req.user._id });
  if (!member) throw ApiError.notFound('Project not found');
  return { project, isManager: false, member };
};

// Verify caller can manage the project (company_admin or assigned manager).
exports.loadProjectForManage = async (req, projectId) => {
  const project = await Project.findOne({ _id: projectId, companyId: req.companyId, deletedAt: null });
  if (!project) throw ApiError.notFound('Project not found');
  const isAdmin = req.user.role === ROLES.COMPANY_ADMIN;
  const isManager = project.managerId && String(project.managerId) === String(req.user._id);
  if (!isAdmin && !isManager) throw ApiError.forbidden('Only the project manager or company admin can modify this project');
  return project;
};

exports.canEmployeeEditTaskFields = async (companyId) => {
  const company = await Company.findById(companyId).select('settings').lean();
  return !!(company && company.settings && company.settings.employeeCanEditTasks);
};
