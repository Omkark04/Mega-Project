import { useMemo, useState } from 'react'
import { FolderKanban, Hash, MessageSquarePlus, Search, Users } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Input from '@/components/common/Input'
import { useAuth } from '@/hooks/useAuth'
import { useSocket } from '@/hooks/useSocket'
import { timeAgo } from '@/utils/format'

export function resolveConversationDisplay(conv, currentUserId, onlineUserIds) {
  if (!conv) return { title: 'Conversation', subtitle: '', isOnline: false, peer: null }
  if (conv.type === 'direct') {
    const other = (conv.participants || []).find(
      (p) => String(p.userId?._id || p.userId) !== String(currentUserId),
    )
    const u = other?.userId || {}
    const uid = String(u._id || other?.userId || '')
    const isOnline = onlineUserIds?.has(uid)
    return {
      title: u.name || 'Teammate',
      subtitle: isOnline ? 'Online' : u.lastSeenAt ? `Last seen ${timeAgo(u.lastSeenAt)}` : u.jobTitle || 'Offline',
      avatar: u.profileImage?.url,
      isOnline,
      peer: u,
    }
  }
  if (conv.type === 'project') {
    return {
      title: conv.projectId?.name || conv.name || 'Project Room',
      subtitle: `${conv.projectId?.key ? `${conv.projectId.key} · ` : ''}${conv.participants?.length || 0} members`,
      isProject: true,
    }
  }
  return {
    title: conv.name || 'Group Chat',
    subtitle: `${conv.participants?.length || 0} members`,
    isGroup: true,
  }
}

export default function ConversationList({ conversations = [], activeId, onSelect, onNewChat, loading }) {
  const { user } = useAuth()
  const { onlineUserIds } = useSocket()
  const [filter, setFilter] = useState('all') // all | direct | group | project
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    return conversations.filter((c) => {
      if (filter !== 'all' && c.type !== filter) return false
      if (!search.trim()) return true
      const disp = resolveConversationDisplay(c, user._id, onlineUserIds)
      return disp.title.toLowerCase().includes(search.toLowerCase())
    })
  }, [conversations, filter, search, user._id, onlineUserIds])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Messages</h2>
          <button
            onClick={onNewChat}
            title="New conversation"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-brand-700 active:scale-95"
          >
            <MessageSquarePlus size={14} /> New
          </button>
        </div>

        <Input icon={Search} placeholder="Search chats..." value={search} onChange={(e) => setSearch(e.target.value)} />

        <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-xs">
          {[
            { id: 'all', label: 'All' },
            { id: 'direct', label: 'DMs' },
            { id: 'group', label: 'Groups' },
            { id: 'project', label: 'Projects' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`rounded-md py-1 font-medium transition ${
                filter === t.id ? 'bg-white text-brand-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
        {loading && <div className="p-4 text-xs text-slate-400">Loading conversations...</div>}
        {!loading && filtered.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-500">
            No conversations found. Start a direct or group chat above.
          </div>
        )}
        {filtered.map((c) => {
          const disp = resolveConversationDisplay(c, user._id, onlineUserIds)
          const active = String(c._id) === String(activeId)
          const unread = c.unreadCount || 0
          return (
            <button
              key={c._id}
              onClick={() => onSelect(c)}
              className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
                active ? 'bg-brand-50/90' : 'hover:bg-slate-50'
              }`}
            >
              <div className="relative shrink-0">
                {c.type === 'direct' ? (
                  <>
                    <Avatar name={disp.title} src={disp.avatar} size={38} />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                        disp.isOnline ? 'bg-green-500' : 'bg-slate-300'
                      }`}
                    />
                  </>
                ) : c.type === 'project' ? (
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                    <FolderKanban size={18} />
                  </div>
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                    <Hash size={18} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className={`truncate text-sm ${unread > 0 ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}`}>
                    {disp.title}
                  </span>
                  {c.lastMessage?.at && (
                    <span className="shrink-0 text-[10px] text-slate-400">{timeAgo(c.lastMessage.at)}</span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className={`truncate text-xs ${unread > 0 ? 'font-medium text-slate-700' : 'text-slate-500'}`}>
                    {c.lastMessage?.preview || disp.subtitle}
                  </p>
                  {unread > 0 && (
                    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
