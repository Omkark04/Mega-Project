export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  COMPANY_ADMIN: 'company_admin',
  PROJECT_MANAGER: 'project_manager',
  EMPLOYEE: 'employee',
}

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  company_admin: 'Company Admin',
  project_manager: 'Project Manager',
  employee: 'Employee',
}

export const TASK_COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'in_review', title: 'In Review' },
  { id: 'completed', title: 'Completed' },
]

export const PRIORITIES = ['low', 'medium', 'high', 'urgent']
export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived']
