import api, { unwrap } from './api'

export const listTasks = (projectId, params) => unwrap(api.get(`/projects/${projectId}/tasks`, { params }))
export const myTasks = (params) => unwrap(api.get('/tasks/mine', { params }))
export const getTask = (id) => unwrap(api.get(`/tasks/${id}`))
export const createTask = (projectId, body) => unwrap(api.post(`/projects/${projectId}/tasks`, body))
export const bulkCreateTasks = (projectId, tasks) => unwrap(api.post(`/projects/${projectId}/tasks/bulk`, { tasks }))
export const updateTask = (id, body) => unwrap(api.patch(`/tasks/${id}`, body))
export const moveTask = (id, body) => unwrap(api.patch(`/tasks/${id}/move`, body))
export const assignTask = (id, assignees) => unwrap(api.patch(`/tasks/${id}/assign`, { assignees }))
export const deleteTask = (id) => unwrap(api.delete(`/tasks/${id}`))

export const listSubtasks = (id) => unwrap(api.get(`/tasks/${id}/subtasks`))
export const createSubtask = (id, body) => unwrap(api.post(`/tasks/${id}/subtasks`, body))
export const updateSubtask = (id, body) => unwrap(api.patch(`/subtasks/${id}`, body))
export const deleteSubtask = (id) => unwrap(api.delete(`/subtasks/${id}`))

export const listComments = (id) => unwrap(api.get(`/tasks/${id}/comments`))
export const addComment = (id, body) => unwrap(api.post(`/tasks/${id}/comments`, body))
export const updateComment = (id, body) => unwrap(api.patch(`/comments/${id}`, body))
export const deleteComment = (id) => unwrap(api.delete(`/comments/${id}`))

export const getTaskActivity = (id) => unwrap(api.get(`/tasks/${id}/activity`))
export const listAttachments = (id) => unwrap(api.get(`/tasks/${id}/attachments`))
