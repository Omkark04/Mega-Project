import { format, formatDistanceToNow, isPast } from 'date-fns'

export const formatDate = (d) => (d ? format(new Date(d), 'dd MMM yyyy') : '-')
export const timeAgo = (d) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : '')
export const isOverdue = (due, status) => !!due && status !== 'completed' && isPast(new Date(due))
export const initials = (name = '') => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
export const apiError = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.error?.message || err?.message || fallback
