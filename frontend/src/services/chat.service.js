import api, { unwrap } from './api'

export const listConversations = () => unwrap(api.get('/conversations'))
export const getConversation = (id) => unwrap(api.get(`/conversations/${id}`))
export const createConversation = (body) => unwrap(api.post('/conversations', body))
export const updateConversation = (id, body) => unwrap(api.patch(`/conversations/${id}`, body))
export const addParticipant = (id, userId) => unwrap(api.post(`/conversations/${id}/participants`, { userId }))
export const removeParticipant = (id, userId) => unwrap(api.delete(`/conversations/${id}/participants/${userId}`))
export const listMessages = (id, params) => unwrap(api.get(`/conversations/${id}/messages`, { params }))
export const sendMessageRest = (id, body) => unwrap(api.post(`/conversations/${id}/messages`, body))
export const markRead = (id, lastReadMessageId) => unwrap(api.post(`/conversations/${id}/read`, { lastReadMessageId }))
export const updateMessage = (id, body) => unwrap(api.patch(`/messages/${id}`, body))
export const deleteMessage = (id) => unwrap(api.delete(`/messages/${id}`))
export const getOnlinePresence = () => unwrap(api.get('/presence'))
