const { ROLES } = require('../config/constants');

// Central role -> permission map. Endpoints declare the permission they need.
const PM = [
  'employee:view', 'department:view',
  'project:view', 'project:create', 'project:update', 'project:delete', 'member:manage',
  'task:view', 'task:create', 'task:assign', 'task:update', 'task:delete', 'comment:create',
  'file:upload', 'chat:use', 'notification:use',
  'analytics:manager', 'analytics:me',
  'ai:generateTasks', 'ai:describeTask', 'ai:summary',
];

const ADMIN = [
  ...PM,
  'workspace:manage', 'employee:manage', 'department:manage', 'project:assignManager',
  'analytics:company',
];

const EMPLOYEE = [
  'employee:view', 'department:view', 'project:view',
  'task:view', 'task:update', 'comment:create', 'file:upload',
  'chat:use', 'notification:use', 'analytics:me', 'ai:describeTask',
];

const SUPER_ADMIN = [
  'platform:manage', 'analytics:platform', 'chat:use', 'notification:use',
  'workspace:manage', 'employee:manage',
];

const map = {
  [ROLES.SUPER_ADMIN]: SUPER_ADMIN,
  [ROLES.COMPANY_ADMIN]: ADMIN,
  [ROLES.PROJECT_MANAGER]: PM,
  [ROLES.EMPLOYEE]: EMPLOYEE,
};

exports.permissionsFor = (role) => map[role] || [];
exports.can = (role, permission) => exports.permissionsFor(role).includes(permission);
