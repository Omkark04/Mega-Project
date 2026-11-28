import api, { unwrap } from './api'

export const listNotifications = (params) => unwrap(api.get('/notifications', { params }))
export const unreadCount = () => unwrap(api.get('/notifications/unread-count'))
export const markNotificationRead = (id) => unwrap(api.patch(`/notifications/${id}/read`))
export const markAllRead = () => unwrap(api.post('/notifications/read-all'))
export const getPreferences = () => unwrap(api.get('/notifications/preferences'))
export const updatePreferences = (body) => unwrap(api.patch('/notifications/preferences', body))
