import axios from 'axios'
import api, { unwrap } from './api'

// Direct-to-R2 upload: presign -> PUT -> confirm
export async function uploadFile(file, context) {
  const { data } = await unwrap(
    api.post('/files/presign', { filename: file.name, mimeType: file.type, size: file.size, context }),
  )
  await axios.put(data.uploadUrl, file, { headers: { 'Content-Type': file.type } })
  return unwrap(api.post(`/files/${data.fileId}/confirm`))
}
export const getDownloadUrl = (id) => unwrap(api.get(`/files/${id}/download`))
export const deleteFile = (id) => unwrap(api.delete(`/files/${id}`))
