import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import ConversationList from '@/components/chat/ConversationList'
import ChatWindow from '@/components/chat/ChatWindow'
import NewChatModal from '@/components/chat/NewChatModal'
import { useSocketEvent } from '@/hooks/useSocket'
import * as chatService from '@/services/chat.service'

export default function Messages() {
  const { conversationId } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [openNew, setOpenNew] = useState(false)

  const convsQ = useQuery({
    queryKey: ['conversations'],
    queryFn: chatService.listConversations,
  })
  const conversations = convsQ.data?.data || []

  // Auto-select the first conversation on desktop if none is selected
  useEffect(() => {
    if (!conversationId && conversations.length > 0) {
      navigate(`/messages/${conversations[0]._id}`, { replace: true })
    }
  }, [conversationId, conversations, navigate])

  useSocketEvent(
    'conversation:updated',
    useCallback(
      (summary) => {
        qc.setQueryData(['conversations'], (old) => {
          if (!old?.data) return old
          const exists = old.data.some((c) => String(c._id) === String(summary._id))
          const next = exists
            ? old.data.map((c) => (String(c._id) === String(summary._id) ? { ...c, ...summary } : c))
            : [summary, ...old.data]
          return { ...old, data: next }
        })
      },
      [qc],
    ),
  )

  useSocketEvent(
    'unread:update',
    useCallback(
      ({ conversationId: cid, count }) => {
        qc.setQueryData(['conversations'], (old) =>
          old && ({
            ...old,
            data: (old.data || []).map((c) => (String(c._id) === String(cid) ? { ...c, unreadCount: count } : c)),
          }),
        )
      },
      [qc],
    ),
  )

  const activeConversation = conversations.find((c) => String(c._id) === String(conversationId))

  return (
    <div className="flex h-[calc(100vh-7.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="w-80 shrink-0 border-r border-slate-200">
        <ConversationList
          conversations={conversations}
          activeId={conversationId}
          loading={convsQ.isLoading}
          onSelect={(c) => navigate(`/messages/${c._id}`)}
          onNewChat={() => setOpenNew(true)}
        />
      </div>
      <div className="min-w-0 flex-1">
        <ChatWindow
          conversation={activeConversation}
          conversationId={conversationId}
          onConversationChange={() => qc.invalidateQueries({ queryKey: ['conversations'] })}
        />
      </div>

      {openNew && (
        <NewChatModal
          open
          onClose={() => setOpenNew(false)}
          onCreated={(c) => navigate(`/messages/${c._id}`)}
        />
      )}
    </div>
  )
}
