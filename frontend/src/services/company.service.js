import axios from 'axios'
import api, { unwrap } from './api'

export const getCompany = () => unwrap(api.get('/company'))
export const updateCompany = (body) => unwrap(api.patch('/company', body))
export const getActivity = (params) => unwrap(api.get('/company/activity', { params }))

// Direct-to-R2 upload: presign -> PUT -> confirm
export async function uploadLogo(file, onProgress) {
  const { data } = await unwrap(api.post('/company/logo/presign', { filename: file.name, mimeType: file.type, size: file.size }))
  await axios.put(data.uploadUrl, file, {
    headers: { 'Content-Type': file.type },
    onUploadProgress: (e) => onProgress?.(Math.round((e.loaded * 100) / (e.total || file.size))),
  })
  return unwrap(api.post('/company/logo/confirm', { fileId: data.fileId }))
}

export const listDepartments = () => unwrap(api.get('/departments'))
export const createDepartment = (body) => unwrap(api.post('/departments', body))
export const updateDepartment = (id, body) => unwrap(api.patch(`/departments/${id}`, body))
export const deleteDepartment = (id, params) => unwrap(api.delete(`/departments/${id}`, { params }))

export const listEmployees = (params) => unwrap(api.get('/employees', { params }))
export const createEmployee = (body) => unwrap(api.post('/employees', body))
export const updateEmployee = (id, body) => unwrap(api.patch(`/employees/${id}`, body))
export const removeEmployee = (id, params) => unwrap(api.delete(`/employees/${id}`, { params }))

export const listInvitations = (params) => unwrap(api.get('/invitations', { params }))
export const inviteEmployee = (body) => unwrap(api.post('/invitations', body))
export const resendInvitation = (id) => unwrap(api.post(`/invitations/${id}/resend`))
export const revokeInvitation = (id) => unwrap(api.delete(`/invitations/${id}`))
