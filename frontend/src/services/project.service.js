import api, { unwrap } from './api'

export const listProjects = (params) => unwrap(api.get('/projects', { params }))
export const getProject = (id) => unwrap(api.get(`/projects/${id}`))
export const createProject = (body) => unwrap(api.post('/projects', body))
export const updateProject = (id, body) => unwrap(api.patch(`/projects/${id}`, body))
export const assignManager = (id, managerId) => unwrap(api.patch(`/projects/${id}/manager`, { managerId }))
export const setProjectStatus = (id, status) => unwrap(api.patch(`/projects/${id}/status`, { status }))
export const deleteProject = (id) => unwrap(api.delete(`/projects/${id}`))
export const listMembers = (id) => unwrap(api.get(`/projects/${id}/members`))
export const addMember = (id, body) => unwrap(api.post(`/projects/${id}/members`, body))
export const removeMember = (id, userId) => unwrap(api.delete(`/projects/${id}/members/${userId}`))
export const getProjectActivity = (id, params) => unwrap(api.get(`/projects/${id}/activity`, { params }))
export const getSummaryStats = (id) => unwrap(api.get(`/projects/${id}/summary-stats`))
