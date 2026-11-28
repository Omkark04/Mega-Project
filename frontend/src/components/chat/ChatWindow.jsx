import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CheckCheck, Download, FileText, FolderKanban, Hash, Loader2, Maximize2, MessageSquare, Paperclip, Pencil, Reply, Send, Trash2, UserPlus, Users, X } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import Spinner from '@/components/common/Spinner'
import { resolveConversationDisplay } from './ConversationList'
import { useAuth } from '@/hooks/useAuth'
import { useSocket, useSocketEvent } from '@/hooks/useSocket'
import * as chatService from '@/services/chat.service'
import * as companyService from '@/services/company.service'
import * as fileService from '@/services/file.service'
import { ROLES, ROLE_LABELS } from '@/utils/constants'
import { apiError } from '@/utils/format'

const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')

const isImageFile = (att) =>
  !!(att?.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(att?.originalName || ''))

const formatBytes = (bytes) => {
  if (!bytes || Number.isNaN(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function ChatImageAttachment({ att, mine, onPreview, onDownload, overlayFooter }) {
  const initialSrc = att.previewUrl || att.url || ''
  const [src, setSrc] = useState(initialSrc)
  const [failed, setFailed] = useState(false)
  const triedPresignRef = useRef(false)

  useEffect(() => {
    setSrc(att.previewUrl || att.url || '')
    setFailed(false)
    triedPresignRef.current = false
  }, [att._id, att.previewUrl, att.url])

  useEffect(() => {
    if (src || !att?._id || triedPresignRef.current) return
    let active = true
    triedPresignRef.current = true
    fileService
      .getDownloadUrl(att._id)
      .then((res) => {
        const nextUrl = res?.data?.previewUrl || res?.data?.downloadUrl
        if (active && nextUrl) setSrc(nextUrl)
        else if (active) setFailed(true)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [src, att?._id])

  const handleImgError = () => {
    if (!triedPresignRef.current && att?._id) {
      triedPresignRef.current = true
      fileService
        .getDownloadUrl(att._id)
        .then((res) => {
          const nextUrl = res?.data?.previewUrl || res?.data?.downloadUrl
          if (nextUrl) setSrc(nextUrl)
          else setFailed(true)
        })
        .catch(() => setFailed(true))
    } else {
      setFailed(true)
    }
  }

  if (failed) {
    return (
      <button
        type="button"
        onClick={() => onDownload(att._id)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
          mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <FileText size={14} className="shrink-0" />
          <span className="truncate font-medium">{att.originalName || 'Image'}</span>
        </span>
        <Download size={13} className="shrink-0" />
      </button>
    )
  }

  if (!src) {
    return (
      <div
        className={`h-52 w-64 max-w-full animate-pulse rounded-xl ${
          mine ? 'bg-white/20' : 'bg-slate-200 dark:bg-slate-700'
        }`}
      />
    )
  }

  return (
    <div className="group/img relative overflow-hidden rounded-xl bg-black/5">
      <img
        src={src}
        alt={att.originalName || 'Attachment'}
        onError={handleImgError}
        onClick={() => onPreview({ ...att, url: src })}
        className="max-h-72 w-64 max-w-full cursor-pointer rounded-xl object-cover transition duration-200 group-hover/img:brightness-95 sm:w-72"
      />
      <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition group-hover/img:opacity-100">
        <button
          type="button"
          onClick={() => onPreview({ ...att, url: src })}
          title="Open preview"
          className="rounded-full bg-black/55 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/75"
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDownload(att._id)
          }}
          title="Download"
          className="rounded-full bg-black/55 p-1.5 text-white backdrop-blur-xs transition hover:bg-black/75"
        >
          <Download size={13} />
        </button>
      </div>
      {overlayFooter && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 rounded-b-xl bg-gradient-to-t from-black/65 via-black/25 to-transparent px-2.5 pb-1.5 pt-5 text-[10px] text-white">
          {overlayFooter}
        </div>
      )}
    </div>
  )
}

export default function ChatWindow({ conversation, conversationId, onConversationChange }) {
  const id = conversation?._id || conversationId
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const { socket, onlineUserIds } = useSocket()

  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [editingMsg, setEditingMsg] = useState(null)
  const [pendingFiles, setPendingFiles] = useState([]) // [{ _id, originalName, mimeType, size, previewUrl, uploading }]
  const [uploading, setUploading] = useState(false)
  const [previewImage, setPreviewImage] = useState(null)
  const [typingUserIds, setTypingUserIds] = useState(new Set())
  const [showMembers, setShowMembers] = useState(false)
  const [addUserId, setAddUserId] = useState('')
  const [renamingGroup, setRenamingGroup] = useState(false)
  const [groupNameDraft, setGroupNameDraft] = useState('')

  const bottomRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const pendingObjectUrlsRef = useRef(new Set())

  useEffect(() => {
    const urls = pendingObjectUrlsRef.current
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u))
      urls.clear()
    }
  }, [])

  const convQ = useQuery({
    queryKey: ['conversation', id],
    queryFn: () => chatService.getConversation(id),
    enabled: !!id,
    initialData: conversation ? { data: conversation } : undefined,
  })
  const conv = convQ.data?.data || conversation

  const messagesQ = useInfiniteQuery({
    queryKey: ['messages', id],
    queryFn: ({ pageParam }) => chatService.listMessages(id, { before: pageParam, limit: 40 }),
    initialPageParam: undefined,
    getNextPageParam: (firstPage) => firstPage.meta?.nextCursor || undefined,
    enabled: !!id,
  })

  const messages = useMemo(() => {
    const pages = messagesQ.data?.pages || []
    // pages[0] is latest; older pages come after -> reverse page order so chronological
    return [...pages].reverse().flatMap((p) => p.data || [])
  }, [messagesQ.data])

  const markLatestRead = useCallback(
    (lastMsgId) => {
      if (!id) return
      if (socket?.connected) socket.emit('message:read', { conversationId: id, lastReadMessageId: lastMsgId })
      else chatService.markRead(id, lastMsgId).catch(() => null)
      qc.setQueryData(['conversations'], (old) =>
        old && ({
          ...old,
          data: (old.data || []).map((c) => (String(c._id) === String(id) ? { ...c, unreadCount: 0 } : c)),
        }),
      )
    },
    [id, socket, qc],
  )

  // Join conversation room & mark read
  useEffect(() => {
    if (!id) return undefined
    setTypingUserIds(new Set())
    setReplyTo(null)
    setEditingMsg(null)
    if (socket) socket.emit('conversation:join', { conversationId: id })
    markLatestRead()
    return () => {
      if (socket) socket.emit('conversation:leave', { conversationId: id })
    }
  }, [id, socket, markLatestRead])

  // Auto-scroll when new message arrives at bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, id])

  // Realtime socket listeners
  useSocketEvent(
    'message:new',
    useCallback(
      (msg) => {
        if (String(msg.conversationId) !== String(id)) return
        qc.setQueryData(['messages', id], (old) => {
          if (!old || !old.pages?.length) return old
          const exists = old.pages.some((p) => (p.data || []).some((m) => String(m._id) === String(msg._id)))
          if (exists) return old
          const first = old.pages[0]
          return { ...old, pages: [{ ...first, data: [...(first.data || []), msg] }, ...old.pages.slice(1)] }
        })
        if (String(msg.senderId?._id || msg.senderId) !== String(me._id)) {
          socket?.emit('message:delivered', { conversationId: id, messageId: msg._id })
          markLatestRead(msg._id)
        }
      },
      [id, qc, me._id, socket, markLatestRead],
    ),
  )

  useSocketEvent(
    'message:updated',
    useCallback(
      (msg) => {
        if (String(msg.conversationId) !== String(id)) return
        qc.setQueryData(['messages', id], (old) =>
          old && ({
            ...old,
            pages: old.pages.map((p) => ({
              ...p,
              data: (p.data || []).map((m) => (String(m._id) === String(msg._id) ? msg : m)),
            })),
          }),
        )
      },
      [id, qc],
    ),
  )

  useSocketEvent(
    'message:deleted',
    useCallback(
      ({ messageId, conversationId: cid, deletedAt }) => {
        if (String(cid) !== String(id)) return
        qc.setQueryData(['messages', id], (old) =>
          old && ({
            ...old,
            pages: old.pages.map((p) => ({
              ...p,
              data: (p.data || []).map((m) =>
                String(m._id) === String(messageId) ? { ...m, deletedAt, body: '', attachments: [] } : m,
              ),
            })),
          }),
        )
      },
      [id, qc],
    ),
  )

  useSocketEvent(
    'typing',
    useCallback(
      ({ conversationId: cid, userId, isTyping }) => {
        if (String(cid) !== String(id) || String(userId) === String(me._id)) return
        setTypingUserIds((prev) => {
          const next = new Set(prev)
          if (isTyping) next.add(String(userId))
          else next.delete(String(userId))
          return next
        })
      },
      [id, me._id],
    ),
  )

  useSocketEvent(
    'message:receipt',
    useCallback(
      ({ conversationId: cid, userId, lastReadMessageId, at }) => {
        if (String(cid) !== String(id)) return
        qc.setQueryData(['conversation', id], (old) => {
          if (!old?.data) return old
          return {
            ...old,
            data: {
              ...old.data,
              participants: (old.data.participants || []).map((pt) =>
                String(pt.userId?._id || pt.userId) === String(userId)
                  ? { ...pt, lastReadMessageId, lastReadAt: at }
                  : pt,
              ),
            },
          }
        })
      },
      [id, qc],
    ),
  )

  const emitTyping = (val) => {
    setText(val)
    if (!socket || !id) return
    socket.emit('typing:start', { conversationId: id })
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { conversationId: id })
    }, 2000)
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!id) return
    const clean = text.trim()

    if (editingMsg) {
      if (!clean) return
      try {
        if (socket?.connected) {
          socket.emit('message:edit', { messageId: editingMsg._id, body: clean }, (ack) => {
            if (!ack?.ok) toast.error(ack?.error?.message || 'Could not edit message')
          })
        } else {
          await chatService.updateMessage(editingMsg._id, { body: clean })
          qc.invalidateQueries({ queryKey: ['messages', id] })
        }
        setEditingMsg(null)
        setText('')
      } catch (err) {
        toast.error(apiError(err))
      }
      return
    }

    if (!clean && pendingFiles.length === 0) return
    if (pendingFiles.some((f) => f.uploading)) {
      toast.error('Please wait for attachment upload to finish')
      return
    }
    const payload = {
      conversationId: id,
      body: clean || undefined,
      attachmentIds: pendingFiles.map((f) => f._id),
      replyTo: replyTo?._id,
      clientMessageId: `${me._id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    }

    pendingFiles.forEach((f) => {
      if (f.previewUrl) {
        URL.revokeObjectURL(f.previewUrl)
        pendingObjectUrlsRef.current.delete(f.previewUrl)
      }
    })
    setText('')
    setReplyTo(null)
    setPendingFiles([])

    if (socket?.connected) {
      socket.emit('message:send', payload, (ack) => {
        if (!ack?.ok) toast.error(ack?.error?.message || 'Failed to send message')
      })
    } else {
      try {
        await chatService.sendMessageRest(id, payload)
        qc.invalidateQueries({ queryKey: ['messages', id] })
        qc.invalidateQueries({ queryKey: ['conversations'] })
      } catch (err) {
        toast.error(apiError(err))
      }
    }
  }

  const handleDeleteMsg = async (msgId) => {
    if (socket?.connected) {
      socket.emit('message:delete', { messageId: msgId }, (ack) => {
        if (!ack?.ok) toast.error(ack?.error?.message || 'Could not delete message')
      })
    } else {
      await chatService.deleteMessage(msgId)
      qc.invalidateQueries({ queryKey: ['messages', id] })
    }
  }

  const onFilePick = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0 || !id) return

    setUploading(true)
    try {
      await Promise.all(
        files.map(async (file) => {
          const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          const localPreviewUrl = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null
          if (localPreviewUrl) pendingObjectUrlsRef.current.add(localPreviewUrl)

          setPendingFiles((prev) => [
            ...prev,
            {
              _id: tempId,
              originalName: file.name,
              mimeType: file.type,
              size: file.size,
              previewUrl: localPreviewUrl,
              uploading: true,
            },
          ])

          try {
            const res = await fileService.uploadFile(file, { type: 'message', id })
            setPendingFiles((prev) =>
              prev.map((item) =>
                item._id === tempId ? { ...res.data, previewUrl: localPreviewUrl, uploading: false } : item,
              ),
            )
            toast.success('File attached')
          } catch (err) {
            if (localPreviewUrl) {
              URL.revokeObjectURL(localPreviewUrl)
              pendingObjectUrlsRef.current.delete(localPreviewUrl)
            }
            setPendingFiles((prev) => prev.filter((item) => item._id !== tempId))
            toast.error(apiError(err, 'Could not upload attachment'))
          }
        }),
      )
    } finally {
      setUploading(false)
    }
  }

  const removePendingFile = (file) => {
    if (file.previewUrl) {
      URL.revokeObjectURL(file.previewUrl)
      pendingObjectUrlsRef.current.delete(file.previewUrl)
    }
    setPendingFiles((prev) => prev.filter((x) => x._id !== file._id))
  }

  const onDownload = async (fileId) => {
    try {
      const res = await fileService.getDownloadUrl(fileId)
      window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(apiError(err, 'Could not download file'))
    }
  }

  // Group management
  const employeesQ = useQuery({
    queryKey: ['employees', 'group-add'],
    queryFn: () => companyService.listEmployees({ limit: 100, isActive: 'true' }),
    enabled: showMembers && conv?.type === 'group',
  })

  const addMemberMut = useMutation({
    mutationFn: () => chatService.addParticipant(id, addUserId),
    onSuccess: (res) => {
      toast.success('Member added')
      setAddUserId('')
      qc.setQueryData(['conversation', id], res)
      qc.invalidateQueries({ queryKey: ['conversations'] })
      onConversationChange?.(res.data)
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const removeMemberMut = useMutation({
    mutationFn: (uid) => chatService.removeParticipant(id, uid),
    onSuccess: () => {
      toast.success('Member removed')
      qc.invalidateQueries({ queryKey: ['conversation', id] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const renameGroupMut = useMutation({
    mutationFn: () => chatService.updateConversation(id, { name: groupNameDraft }),
    onSuccess: (res) => {
      toast.success('Group renamed')
      setRenamingGroup(false)
      qc.setQueryData(['conversation', id], res)
      qc.invalidateQueries({ queryKey: ['conversations'] })
      onConversationChange?.(res.data)
    },
    onError: (e) => toast.error(apiError(e)),
  })

  if (!id) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-14 w-14 animate-float items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <MessageSquare size={26} />
        </div>
        <h3 className="font-semibold text-slate-700">Your team conversations</h3>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          Select a direct message, group chat or project room on the left to start collaborating in real time.
        </p>
      </div>
    )
  }

  const disp = resolveConversationDisplay(conv, me._id, onlineUserIds)
  const participantMap = Object.fromEntries(
    (conv?.participants || []).map((p) => {
      const u = p.userId || {}
      return [String(u._id || p.userId), u]
    }),
  )
  const typingNames = [...typingUserIds].map((uid) => participantMap[uid]?.name?.split(' ')[0] || 'Someone')
  const myParticipant = (conv?.participants || []).find((p) => String(p.userId?._id || p.userId) === String(me._id))
  const canManageGroup = conv?.type === 'group' && (me.role === ROLES.COMPANY_ADMIN || myParticipant?.role === 'admin')

  // Determine whether peers have read up to a given message ID
  const isMessageReadByOthers = (msgId) =>
    (conv?.participants || []).some(
      (p) =>
        String(p.userId?._id || p.userId) !== String(me._id) &&
        p.lastReadMessageId &&
        String(p.lastReadMessageId) >= String(msgId),
    )

  const existingMemberIds = new Set((conv?.participants || []).map((p) => String(p.userId?._id || p.userId)))
  const availableToAdd = (employeesQ.data?.data || []).filter((u) => !existingMemberIds.has(String(u._id)))

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {conv?.type === 'direct' ? (
            <div className="relative">
              <Avatar name={disp.title} src={disp.avatar} size={38} />
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                  disp.isOnline ? 'bg-green-500' : 'bg-slate-300'
                }`}
              />
            </div>
          ) : conv?.type === 'project' ? (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <FolderKanban size={18} />
            </div>
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Hash size={18} />
            </div>
          )}

          <div className="min-w-0">
            {renamingGroup ? (
              <form
                onSubmit={(e) => { e.preventDefault(); renameGroupMut.mutate() }}
                className="flex items-center gap-1.5"
              >
                <Input value={groupNameDraft} onChange={(e) => setGroupNameDraft(e.target.value)} className="!py-1" />
                <Button size="sm" type="submit" loading={renameGroupMut.isPending}>Save</Button>
                <Button size="sm" variant="secondary" type="button" onClick={() => setRenamingGroup(false)}>Cancel</Button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-semibold">{disp.title}</h3>
                {canManageGroup && (
                  <button
                    onClick={() => { setGroupNameDraft(conv.name || ''); setRenamingGroup(true) }}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Rename group"
                  >
                    <Pencil size={13} />
                  </button>
                )}
              </div>
            )}
            <div className="truncate text-xs text-slate-500">{disp.subtitle}</div>
          </div>
        </div>

        <button
          onClick={() => setShowMembers(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
        >
          <Users size={14} /> {conv?.participants?.length || 0}
        </button>
      </div>

      {/* Messages scroll container */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4">
        {messagesQ.hasNextPage && (
          <div className="text-center">
            <Button
              size="sm"
              variant="secondary"
              loading={messagesQ.isFetchingNextPage}
              onClick={() => messagesQ.fetchNextPage()}
            >
              Load older messages
            </Button>
          </div>
        )}

        {messagesQ.isLoading ? (
          <Spinner />
        ) : messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            No messages yet. Say hello to start the conversation!
          </div>
        ) : (
          messages.map((m) => {
            const mine = String(m.senderId?._id || m.senderId) === String(me._id)
            const deleted = !!m.deletedAt
            const read = mine && isMessageReadByOthers(m._id)
            const atts = m.attachments || []
            const hasOnlyImages = !deleted && atts.length > 0 && atts.every((a) => isImageFile(a))
            const isImageOnlyMsg = hasOnlyImages && !m.body && !m.replyTo
            const metaFooter = (
              <>
                {m.editedAt && !deleted && <span>edited ·</span>}
                <span>{fmtTime(m.createdAt)}</span>
                {mine && !deleted && (read ? <CheckCheck size={13} title="Read" /> : <Check size={13} title="Sent" />)}
              </>
            )
            return (
              <div key={m._id} className={`group flex items-end gap-2.5 ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine && <Avatar name={m.senderId?.name} src={m.senderId?.profileImage?.url} size={28} />}

                <div className={`max-w-[75%] space-y-1 ${mine ? 'items-end' : 'items-start'}`}>
                  {!mine && conv?.type !== 'direct' && (
                    <div className="px-1 text-[11px] font-medium text-slate-500">{m.senderId?.name}</div>
                  )}

                  <div
                    className={`relative rounded-2xl text-sm shadow-2xs ${
                      isImageOnlyMsg ? 'p-1.5' : 'px-3.5 py-2.5'
                    } ${
                      deleted
                        ? 'border border-dashed border-slate-300 bg-slate-100 italic text-slate-400'
                        : mine
                        ? 'bg-brand-600 text-white rounded-br-xs'
                        : 'border border-slate-200 bg-white text-slate-800 rounded-bl-xs'
                    }`}
                  >
                    {m.replyTo && !deleted && (
                      <div
                        className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs ${
                          mine ? 'border-white/60 bg-white/15 text-white/90' : 'border-brand-500 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <div className="font-semibold">{m.replyTo.senderId?.name || 'Message'}</div>
                        <div className="truncate">{m.replyTo.body || 'Attachment'}</div>
                      </div>
                    )}

                    {deleted ? (
                      <span>This message was deleted</span>
                    ) : (
                      <>
                        {atts.length > 0 && (
                          <div className={`${m.body ? 'mb-1.5' : ''} space-y-1.5`}>
                            {atts.map((att, idx) =>
                              isImageFile(att) ? (
                                <ChatImageAttachment
                                  key={att._id}
                                  att={att}
                                  mine={mine}
                                  onPreview={setPreviewImage}
                                  onDownload={onDownload}
                                  overlayFooter={isImageOnlyMsg && idx === atts.length - 1 ? metaFooter : null}
                                />
                              ) : (
                                <button
                                  type="button"
                                  key={att._id}
                                  onClick={() => onDownload(att._id)}
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                    mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  <span className="flex min-w-0 items-center gap-1.5">
                                    <FileText size={14} className="shrink-0" />
                                    <span className="truncate font-medium">{att.originalName || 'Attachment'}</span>
                                    {att.size > 0 && (
                                      <span className={`shrink-0 text-[10px] ${mine ? 'text-white/75' : 'text-slate-400'}`}>
                                        ({formatBytes(att.size)})
                                      </span>
                                    )}
                                  </span>
                                  <Download size={13} className="shrink-0" />
                                </button>
                              ),
                            )}
                          </div>
                        )}
                        {m.body && <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>}
                      </>
                    )}

                    {!isImageOnlyMsg && (
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                          mine ? 'text-white/75' : 'text-slate-400'
                        }`}
                      >
                        {metaFooter}
                      </div>
                    )}
                  </div>
                </div>

                {/* Hover action bar */}
                {!deleted && (
                  <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      onClick={() => setReplyTo(m)}
                      title="Reply"
                      className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                    >
                      <Reply size={13} />
                    </button>
                    {mine && (
                      <button
                        onClick={() => { setEditingMsg(m); setText(m.body || '') }}
                        title="Edit"
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                    {(mine || me.role === ROLES.COMPANY_ADMIN) && (
                      <button
                        onClick={() => handleDeleteMsg(m._id)}
                        title="Delete"
                        className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-600"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator */}
      {typingNames.length > 0 && (
        <div className="border-t border-slate-100 bg-white px-4 py-1 text-xs text-brand-600">
          {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
        </div>
      )}

      {/* Reply / Edit / Pending attachment banners */}
      {(replyTo || editingMsg || pendingFiles.length > 0) && (
        <div className="space-y-1.5 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          {replyTo && (
            <div className="flex items-center justify-between">
              <span className="truncate text-slate-600">
                Replying to <strong>{replyTo.senderId?.name || 'message'}</strong>: {replyTo.body || 'Attachment'}
              </span>
              <button onClick={() => setReplyTo(null)} className="text-slate-400 hover:text-slate-700"><X size={14} /></button>
            </div>
          )}
          {editingMsg && (
            <div className="flex items-center justify-between text-brand-700">
              <span>Editing message</span>
              <button onClick={() => { setEditingMsg(null); setText('') }} className="hover:text-slate-900"><X size={14} /></button>
            </div>
          )}
          {pendingFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 py-1">
              {pendingFiles.map((f) => {
                const thumbSrc = f.previewUrl || (isImageFile(f) ? f.url : null)
                return (
                  <div
                    key={f._id}
                    className="relative flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-1.5 pr-7 shadow-2xs dark:border-slate-700 dark:bg-slate-800 animate-scale-in"
                  >
                    {thumbSrc ? (
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                        <img
                          src={thumbSrc}
                          alt={f.originalName}
                          onClick={() => setPreviewImage({ ...f, url: thumbSrc })}
                          className="h-full w-full cursor-pointer object-cover"
                        />
                        {f.uploading && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                            <Loader2 size={14} className="animate-spin" />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                        {f.uploading ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="max-w-[160px] truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                        {f.originalName}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {f.uploading ? 'Uploading...' : formatBytes(f.size) || 'Ready'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removePendingFile(f)}
                      title="Remove attachment"
                      className="absolute right-1.5 top-1.5 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
        <label
          title="Attach file (Cloudflare R2)"
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-brand-600"
        >
          <Paperclip size={17} />
          <input type="file" multiple className="hidden" disabled={uploading} onChange={onFilePick} />
        </label>

        <input
          value={text}
          onChange={(e) => emitTyping(e.target.value)}
          placeholder={uploading ? 'Uploading attachment...' : `Message ${disp.title}...`}
          className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
        />

        <Button
          type="submit"
          disabled={(!text.trim() && pendingFiles.length === 0) || pendingFiles.some((f) => f.uploading)}
        >
          <Send size={15} /> {editingMsg ? 'Update' : 'Send'}
        </Button>
      </form>

      {/* Participants modal */}
      <Modal open={showMembers} onClose={() => setShowMembers(false)} title={`${disp.title} · Participants`}>
        <div className="space-y-4">
          {canManageGroup && (
            <form
              onSubmit={(e) => { e.preventDefault(); if (addUserId) addMemberMut.mutate() }}
              className="flex gap-2"
            >
              <div className="flex-1">
                <Select value={addUserId} onChange={(e) => setAddUserId(e.target.value)}>
                  <option value="">Add teammate to group...</option>
                  {availableToAdd.map((u) => (
                    <option key={u._id} value={u._id}>{u.name} ({u.jobTitle || ROLE_LABELS[u.role]})</option>
                  ))}
                </Select>
              </div>
              <Button type="submit" disabled={!addUserId} loading={addMemberMut.isPending}>
                <UserPlus size={15} /> Add
              </Button>
            </form>
          )}

          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {(conv?.participants || []).map((pt) => {
              const u = pt.userId || {}
              const uid = String(u._id || pt.userId)
              const online = onlineUserIds.has(uid)
              return (
                <div key={uid} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Avatar name={u.name} src={u.profileImage?.url} size={32} />
                      <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${online ? 'bg-green-500' : 'bg-slate-300'}`} />
                    </div>
                    <div>
                      <div className="font-medium">{u.name} {uid === String(me._id) && <span className="text-xs text-slate-400">(you)</span>}</div>
                      <div className="text-xs text-slate-500">{u.jobTitle || ROLE_LABELS[u.role]} · {pt.role}</div>
                    </div>
                  </div>
                  {canManageGroup && uid !== String(me._id) && (
                    <button
                      onClick={() => removeMemberMut.mutate(uid)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-100 hover:text-red-600"
                      title="Remove from group"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </Modal>

      {/* Image lightbox preview modal */}
      <Modal
        open={!!previewImage}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.originalName || 'Image preview'}
        maxWidth="max-w-3xl"
      >
        {previewImage && (
          <div className="space-y-3">
            <div className="flex max-h-[70vh] items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-2 dark:bg-slate-900">
              <img
                src={previewImage.url}
                alt={previewImage.originalName || 'Preview'}
                className="max-h-[66vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{formatBytes(previewImage.size)}</span>
              {previewImage._id && !String(previewImage._id).startsWith('temp-') ? (
                <Button size="sm" onClick={() => onDownload(previewImage._id)}>
                  <Download size={14} /> Download
                </Button>
              ) : (
                <a
                  href={previewImage.url}
                  download={previewImage.originalName || 'image'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
                >
                  <Download size={14} /> Download
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
