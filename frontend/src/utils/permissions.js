// UI-only mirror of the backend permission map. The server is the source of truth.
import { ROLES } from './constants'

const PM = [
  'employee:view', 'project:view', 'project:create', 'project:update', 'project:delete', 'member:manage',
  'task:view', 'task:create', 'task:assign', 'task:update', 'task:delete', 'comment:create',
  'chat:use', 'analytics:manager', 'ai:use',
]
const ADMIN = [...PM, 'workspace:manage', 'employee:manage', 'department:manage', 'project:assignManager', 'analytics:company']
const EMPLOYEE = ['employee:view', 'project:view', 'task:view', 'task:update', 'comment:create', 'chat:use']
const SUPER_ADMIN = ['platform:manage', 'chat:use']

const MAP = {
  [ROLES.SUPER_ADMIN]: SUPER_ADMIN,
  [ROLES.COMPANY_ADMIN]: ADMIN,
  [ROLES.PROJECT_MANAGER]: PM,
  [ROLES.EMPLOYEE]: EMPLOYEE,
}

export const can = (role, permission) => (MAP[role] || []).includes(permission)
