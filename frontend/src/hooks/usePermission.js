import { useAuth } from './useAuth'

// Permissions come from the server (/auth/me). Used only to show/hide UI; the API enforces access.
export const usePermission = () => {
  const { permissions } = useAuth()
  return (permission) => permissions.includes(permission)
}
