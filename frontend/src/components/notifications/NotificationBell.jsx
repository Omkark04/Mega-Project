import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  AtSign,
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle2,
  FolderKanban,
  ListChecks,
  MessageSquare,
  UserPlus,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '@/hooks/useAuth'
import { useSocketEvent } from '@/hooks/useSocket'
import * as notificationService from '@/services/notification.service'
import { ROLES } from '@/utils/constants'
import { timeAgo } from '@/utils/format'

export const NOTIFICATION_META = {
  task_assigned: { icon: ListChecks, color: 'bg-blue-100 text-blue-700', label: 'Task Assigned' },
  task_status_changed: { icon: CheckCircle2, color: 'bg-green-100 text-green-700', label: 'Status Changed' },
  task_comment: { icon: MessageSquare, color: 'bg-brand-100 text-brand-700', label: 'New Comment' },
  mention: { icon: AtSign, color: 'bg-violet-100 text-violet-700', label: 'Mention' },
  deadline_approaching: { icon: Calendar, color: 'bg-yellow-100 text-yellow-800', label: 'Deadline Approaching' },
  task_overdue: { icon: AlertTriangle, color: 'bg-red-100 text-red-700', label: 'Task Overdue' },
  project_member_added: { icon: FolderKanban, color: 'bg-blue-100 text-blue-700', label: 'Joined Project' },
  project_deadline_changed: { icon: Calendar, color: 'bg-orange-100 text-orange-700', label: 'Deadline Updated' },
  invite_accepted: { icon: UserPlus, color: 'bg-green-100 text-green-700', label: 'Invite Accepted' },
  chat_message: { icon: MessageSquare, color: 'bg-brand-100 text-brand-700', label: 'Chat Message' },
  system: { icon: Bell, color: 'bg-slate-100 text-slate-700', label: 'System' },
}

export function resolveNotificationLink(n) {
  const e = n?.entity
  if (!e) return '/notifications'
  if (e.type === 'project' && e.id) return `/projects/${e.id}`
  if (e.type === 'task' && e.projectId) return `/projects/${e.projectId}`
  if (e.type === 'task') return '/tasks'
  if (e.type === 'conversation' && e.id) return `/messages/${e.id}`
  if (e.type === 'user') return '/team'
  return '/notifications'
}

export default function NotificationBell() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const enabled = !!user && user.role !== ROLES.SUPER_ADMIN

  const countQ = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationService.unreadCount,
    enabled,
  })
  const recentQ = useQuery({
    queryKey: ['notifications', 'recent'],
    queryFn: () => notificationService.listNotifications({ limit: 8 }),
    enabled: enabled && open,
  })

  // Close popover on outside click
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Realtime socket push -> toast + cache update
  useSocketEvent(
    'notification:new',
    useCallback(
      (n) => {
        qc.invalidateQueries({ queryKey: ['notifications'] })
        toast(n.title || 'New notification', { icon: '🔔' })
      },
      [qc],
    ),
  )

  useSocketEvent(
    'notification:count',
    useCallback(
      ({ unread }) => {
        qc.setQueryData(['notifications', 'unread-count'], { success: true, data: { unread } })
      },
      [qc],
    ),
  )

  const markRead = useMutation({
    mutationFn: (id) => notificationService.markNotificationRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAll = useMutation({
    mutationFn: notificationService.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  if (!enabled) return null

  const unread = countQ.data?.data?.unread || 0
  const list = recentQ.data?.data || []

  const onItemClick = (n) => {
    if (!n.isRead) markRead.mutate(n._id)
    setOpen(false)
    navigate(resolveNotificationLink(n))
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        title="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 active:scale-90"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 sm:w-96 animate-scale-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Notifications</span>
              {unread > 0 && (
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                  {unread} new
                </span>
              )}
            </div>
            {unread > 0 && (
              <button
                onClick={() => markAll.mutate()}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
              >
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {list.map((n) => {
              const meta = NOTIFICATION_META[n.type] || NOTIFICATION_META.system
              const Icon = meta.icon
              return (
                <button
                  key={n._id}
                  onClick={() => onItemClick(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                    !n.isRead ? 'bg-brand-50/40' : ''
                  }`}
                >
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.color}`}>
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-xs leading-snug ${!n.isRead ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>
                        {n.title}
                      </span>
                      {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                    </div>
                    {n.body && <p className="mt-0.5 truncate text-xs text-slate-500">{n.body}</p>}
                    <span className="mt-1 block text-[10px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </div>
                </button>
              )
            })}
            {!recentQ.isLoading && list.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">You're all caught up!</div>
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              View all notifications & preferences →
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
