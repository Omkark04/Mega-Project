import api, { unwrap } from './api'

export const listCompanies = (params) => unwrap(api.get('/admin/companies', { params }))
export const createCompany = (body) => unwrap(api.post('/admin/companies', body))
export const getCompany = (id) => unwrap(api.get(`/admin/companies/${id}`))
export const setCompanyStatus = (id, body) =>
  unwrap(api.patch(`/admin/companies/${id}/status`, typeof body === 'string' ? { status: body } : body))
export const deleteCompany = (id) => unwrap(api.delete(`/admin/companies/${id}`))
export const platformStats = () => unwrap(api.get('/admin/stats'))
