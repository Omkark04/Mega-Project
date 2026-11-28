import api, { unwrap } from './api'

export const generateTasks = (body) => unwrap(api.post('/ai/generate-tasks', body))
export const generateTaskDescription = (body) => unwrap(api.post('/ai/task-description', body))
export const projectSummary = (projectId) => unwrap(api.post(`/ai/project-summary/${projectId}`))
