import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1'
const SESSION_FLAG = 'worksync-has-session'

// Access token lives in memory only. Refresh token is an httpOnly cookie.
let accessToken = null
export const setAccessToken = (t) => {
  accessToken = t
  try {
    if (t) localStorage.setItem(SESSION_FLAG, '1')
    else localStorage.removeItem(SESSION_FLAG)
  } catch { /* ignore */ }
}
export const getAccessToken = () => accessToken
export const hasSavedSessionFlag = () => {
  try { return localStorage.getItem(SESSION_FLAG) === '1' } catch { return false }
}

const api = axios.create({ baseURL, withCredentials: true })

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

let refreshing = null
export const refreshAccessToken = () => {
  if (!refreshing) {
    refreshing = axios
      .post(`${baseURL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        setAccessToken(res.data.data.accessToken)
        return accessToken
      })
      .catch((err) => {
        setAccessToken(null)
        throw err
      })
      .finally(() => { refreshing = null })
  }
  return refreshing
}

let onAuthFailure = () => {}
export const setAuthFailureHandler = (fn) => { onAuthFailure = fn }

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    const code = error.response?.data?.error?.code
    const isAuthRoute = original?.url?.startsWith('/auth/')
    if (error.response?.status === 401 && !original._retry && !isAuthRoute && code !== 'UNAUTHENTICATED') {
      original._retry = true
      try {
        await refreshAccessToken()
        original.headers.Authorization = `Bearer ${accessToken}`
        return api(original)
      } catch {
        onAuthFailure()
      }
    }
    return Promise.reject(error)
  },
)

// Unwraps { success, data, meta }
export const unwrap = (p) => p.then((r) => r.data)
export default api
