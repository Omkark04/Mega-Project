import api, { unwrap } from './api'

export const companyOverview = () => unwrap(api.get('/analytics/company/overview'))
export const projectsByStatus = () => unwrap(api.get('/analytics/company/projects-by-status'))
export const tasksByPriority = () => unwrap(api.get('/analytics/company/tasks-by-priority'))
export const employeeProductivity = (params) => unwrap(api.get('/analytics/company/employee-productivity', { params }))
export const monthlyCompletion = (params) => unwrap(api.get('/analytics/company/monthly-completion', { params }))
export const departmentPerformance = () => unwrap(api.get('/analytics/company/department-performance'))
export const managerOverview = () => unwrap(api.get('/analytics/manager/overview'))
export const myAnalytics = () => unwrap(api.get('/analytics/me'))
export const platformAnalytics = () => unwrap(api.get('/analytics/platform'))
