import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, CheckCheck, ExternalLink, Mail, SlidersHorizontal } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import EmptyState from '@/components/common/EmptyState'
import PageHeader from '@/components/common/PageHeader'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import Tabs from '@/components/common/Tabs'
import { NOTIFICATION_META, resolveNotificationLink } from '@/components/notifications/NotificationBell'
import * as notificationService from '@/services/notification.service'
import { apiError, timeAgo } from '@/utils/format'

const PREFERENCE_ROWS = [
  { type: 'task_assigned', title: 'Task Assigned', desc: 'When a task is assigned to you' },
  { type: 'task_status_changed', title: 'Task Status Changed', desc: 'When a task you work on moves columns' },
  { type: 'task_comment', title: 'Task Comments', desc: 'When someone comments on your assigned task' },
  { type: 'mention', title: '@Mentions', desc: 'When a teammate @mentions you in a comment' },
  { type: 'deadline_approaching', title: 'Approaching Deadlines', desc: '24 hours before a task due date' },
  { type: 'task_overdue', title: 'Overdue Tasks', desc: 'When an assigned task passes its deadline' },
  { type: 'project_member_added', title: 'Added to Project', desc: 'When you are added to a project team' },
  { type: 'project_deadline_changed', title: 'Project Deadline Changed', desc: 'When a project deadline is updated' },
  { type: 'invite_accepted', title: 'Invitation Accepted', desc: 'When an invited teammate joins the workspace' },
  { type: 'chat_message', title: 'Offline Chat Messages', desc: 'Direct or room messages while you are offline' },
]

function PreferencesPanel() {
  const qc = useQueryClient()
  const prefsQ = useQuery({ queryKey: ['notifications', 'preferences'], queryFn: notificationService.getPreferences })
  const update = useMutation({
    mutationFn: (body) => notificationService.updatePreferences(body),
    onSuccess: (res) => {
      qc.setQueryData(['notifications', 'preferences'], res)
      toast.success('Notification preferences saved')
    },
    onError: (e) => toast.error(apiError(e)),
  })

  if (prefsQ.isLoading) return <SkeletonRows rows={5} />
  const prefs = prefsQ.data?.data || { inApp: {}, email: {} }

  const toggle = (channel, type) => {
    const current = prefs[channel]?.[type] ?? true
    update.mutate({ [channel]: { [type]: !current } })
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-6 py-4">
        <h3 className="font-semibold">Channel Preferences</h3>
        <p className="text-xs text-slate-500">
          Choose which events trigger real-time in-app alerts and Resend email notifications.
        </p>
      </div>
      <div className="divide-y divide-slate-200">
        {PREFERENCE_ROWS.map((row) => {
          const meta = NOTIFICATION_META[row.type] || NOTIFICATION_META.system
          const Icon = meta.icon
          const inAppOn = prefs.inApp?.[row.type] !== false
          const emailOn = !!prefs.email?.[row.type]
          return (
            <div key={row.type} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${meta.color}`}>
                  <Icon size={17} />
                </div>
                <div>
                  <div className="text-sm font-medium">{row.title}</div>
                  <div className="text-xs text-slate-500">{row.desc}</div>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={inAppOn}
                    onChange={() => toggle('inApp', row.type)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <Bell size={13} /> In-App
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={emailOn}
                    onChange={() => toggle('email', row.type)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <Mail size={13} /> Email
                  </span>
                </label>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function Notifications() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [tab, setTab] = useState('all') // all | unread | preferences
  const [typeFilter, setTypeFilter] = useState('')

  const feedQ = useInfiniteQuery({
    queryKey: ['notifications', 'feed', { unread: tab === 'unread', type: typeFilter }],
    queryFn: ({ pageParam }) =>
      notificationService.listNotifications({
        before: pageParam,
        limit: 25,
        unread: tab === 'unread' ? 'true' : undefined,
        type: typeFilter || undefined,
      }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.meta?.nextCursor || undefined,
    enabled: tab !== 'preferences',
  })

  const markRead = useMutation({
    mutationFn: (id) => notificationService.markNotificationRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAll = useMutation({
    mutationFn: notificationService.markAllRead,
    onSuccess: () => {
      toast.success('All notifications marked as read')
      qc.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const items = feedQ.data?.pages.flatMap((p) => p.data || []) || []
  const unreadTotal = feedQ.data?.pages?.[0]?.meta?.unreadCount ?? 0

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Real-time alerts for task assignments, deadlines, @mentions and team activity"
        actions={
          unreadTotal > 0 && (
            <Button variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending}>
              <CheckCheck size={16} /> Mark all as read ({unreadTotal})
            </Button>
          )
        }
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'All Notifications', icon: Bell },
            { id: 'unread', label: `Unread (${unreadTotal})`, icon: Check },
            { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
          ]}
        />

        {tab !== 'preferences' && (
          <div className="w-56">
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All event types</option>
              {PREFERENCE_ROWS.map((r) => (
                <option key={r.type} value={r.type}>{r.title}</option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {tab === 'preferences' ? (
        <PreferencesPanel />
      ) : feedQ.isLoading ? (
        <SkeletonRows rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="Whenever you are assigned a task, mentioned in a comment, or a deadline approaches, it will show up here in real time."
        />
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {items.map((n, i) => {
              const meta = NOTIFICATION_META[n.type] || NOTIFICATION_META.system
              const Icon = meta.icon
              return (
                <div
                  key={n._id}
                  style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  className={`flex animate-fade-in-up items-start justify-between gap-4 p-4 transition hover:bg-slate-50 ${
                    !n.isRead ? 'bg-brand-50/35' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.color}`}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-sm ${!n.isRead ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'}`}>
                          {n.title}
                        </span>
                        <Badge tone={!n.isRead ? 'blue' : 'gray'}>{meta.label}</Badge>
                        {n.emailSent && <span className="text-[11px] text-slate-400">· Emailed</span>}
                      </div>
                      {n.body && <p className="mt-1 text-sm text-slate-600">{n.body}</p>}
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                        {n.actorId && (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Avatar name={n.actorId.name} src={n.actorId.profileImage?.url} size={16} />
                            {n.actorId.name} ·
                          </span>
                        )}
                        <span>{timeAgo(n.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!n.isRead && (
                      <Button size="sm" variant="secondary" onClick={() => markRead.mutate(n._id)}>
                        Mark read
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!n.isRead) markRead.mutate(n._id)
                        navigate(resolveNotificationLink(n))
                      }}
                    >
                      Open <ExternalLink size={13} />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>

          {feedQ.hasNextPage && (
            <div className="text-center">
              <Button variant="secondary" loading={feedQ.isFetchingNextPage} onClick={() => feedQ.fetchNextPage()}>
                Load older notifications
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
