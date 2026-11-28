import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AtSign, CheckSquare, Clock, Download, FileText, History, MessageSquare, Paperclip, Plus, Send, Trash2, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge, { priorityTone } from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import Input from '@/components/common/Input'
import Select from '@/components/common/Select'
import Tabs from '@/components/common/Tabs'
import { useAuth } from '@/hooks/useAuth'
import { useSocketEvent } from '@/hooks/useSocket'
import * as fileService from '@/services/file.service'
import * as taskService from '@/services/task.service'
import { describeActivity } from '@/utils/activity'
import { PRIORITIES, TASK_COLUMNS } from '@/utils/constants'
import { apiError, formatDate, timeAgo } from '@/utils/format'

const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export default function TaskDetailDrawer({ taskId, project, canManage, onClose }) {
  const qc = useQueryClient()
  const { user, company } = useAuth()
  const canEditFields = canManage || !!company?.settings?.employeeCanEditTasks
  const [tab, setTab] = useState('subtasks')
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [descDraft, setDescDraft] = useState('')
  const [subtaskTitle, setSubtaskTitle] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [mentions, setMentions] = useState([])
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const taskQ = useQuery({ queryKey: ['task', taskId], queryFn: () => taskService.getTask(taskId), enabled: !!taskId })
  const subtasksQ = useQuery({ queryKey: ['subtasks', taskId], queryFn: () => taskService.listSubtasks(taskId), enabled: !!taskId })
  const commentsQ = useQuery({ queryKey: ['comments', taskId], queryFn: () => taskService.listComments(taskId), enabled: !!taskId })
  const filesQ = useQuery({ queryKey: ['attachments', taskId], queryFn: () => taskService.listAttachments(taskId), enabled: !!taskId })
  const activityQ = useQuery({ queryKey: ['task-activity', taskId], queryFn: () => taskService.getTaskActivity(taskId), enabled: !!taskId && tab === 'history' })

  const task = taskQ.data?.data
  useEffect(() => {
    if (task) {
      setTitleDraft(task.title || '')
      setDescDraft(task.description || '')
    }
  }, [task?._id, task?.title, task?.description])

  useSocketEvent('comment:new', (c) => {
    if (String(c.taskId) === String(taskId)) qc.invalidateQueries({ queryKey: ['comments', taskId] })
  })

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const projectId = project?._id || task?.projectId?._id || task?.projectId
  const members = project?.members || []

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['task', taskId] })
    qc.invalidateQueries({ queryKey: ['tasks', projectId] })
    qc.invalidateQueries({ queryKey: ['tasks', 'mine'] })
    qc.invalidateQueries({ queryKey: ['project', projectId] })
    qc.invalidateQueries({ queryKey: ['task-activity', taskId] })
  }

  const updateTask = useMutation({
    mutationFn: (body) => taskService.updateTask(taskId, body),
    onSuccess: () => { invalidateAll(); setEditingTitle(false) },
    onError: (e) => toast.error(apiError(e)),
  })

  const removeTask = useMutation({
    mutationFn: () => taskService.deleteTask(taskId),
    onSuccess: () => { toast.success('Task deleted'); invalidateAll(); onClose() },
    onError: (e) => toast.error(apiError(e)),
  })

  const addSubtask = useMutation({
    mutationFn: () => taskService.createSubtask(taskId, { title: subtaskTitle }),
    onSuccess: () => { setSubtaskTitle(''); qc.invalidateQueries({ queryKey: ['subtasks', taskId] }); invalidateAll() },
    onError: (e) => toast.error(apiError(e)),
  })

  const toggleSubtask = useMutation({
    mutationFn: (s) => taskService.updateSubtask(s._id, { isDone: !s.isDone }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['subtasks', taskId] }); invalidateAll() },
  })

  const removeSubtask = useMutation({
    mutationFn: (id) => taskService.deleteSubtask(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['subtasks', taskId] }); invalidateAll() },
  })

  const postComment = useMutation({
    mutationFn: () => taskService.addComment(taskId, { body: commentBody, mentions }),
    onSuccess: () => {
      setCommentBody('')
      setMentions([])
      qc.invalidateQueries({ queryKey: ['comments', taskId] })
      invalidateAll()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const removeComment = useMutation({
    mutationFn: (id) => taskService.deleteComment(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['comments', taskId] }); invalidateAll() },
  })

  if (!taskId) return null

  const toggleAssignee = (uid) => {
    if (!canEditFields || !task) return
    const current = (task.assignees || []).map((a) => String(a._id || a))
    const next = current.includes(uid) ? current.filter((x) => x !== uid) : [...current, uid]
    updateTask.mutate({ assignees: next })
  }

  const insertMention = (m) => {
    const uid = String(m.userId)
    const name = m.user?.name || 'Member'
    if (!mentions.includes(uid)) setMentions([...mentions, uid])
    setCommentBody((b) => `${b}${b && !b.endsWith(' ') ? ' ' : ''}@${name} `)
  }

  const onFileUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      await fileService.uploadFile(file, { type: 'task', id: taskId })
      toast.success('Attachment uploaded')
      qc.invalidateQueries({ queryKey: ['attachments', taskId] })
      invalidateAll()
    } catch (err) {
      toast.error(apiError(err, 'Could not upload file'))
    } finally {
      setUploading(false)
    }
  }

  const onDownload = async (fileId) => {
    try {
      const res = await fileService.getDownloadUrl(fileId)
      window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(apiError(err, 'Could not download file'))
    }
  }

  const onDeleteFile = async (fileId) => {
    try {
      await fileService.deleteFile(fileId)
      toast.success('Attachment removed')
      qc.invalidateQueries({ queryKey: ['attachments', taskId] })
      invalidateAll()
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  const subtasks = subtasksQ.data?.data || []
  const comments = commentsQ.data?.data || []
  const files = filesQ.data?.data || []
  const history = activityQ.data?.data || []
  const doneCount = subtasks.filter((s) => s.isDone).length
  const assigneeIds = new Set((task?.assignees || []).map((a) => String(a._id || a)))

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-2xl animate-fade-in-up flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
              {(project?.key || task?.projectId?.key || 'TSK')}-{task?.number || ''}
            </span>
            {task && <Badge tone={priorityTone[task.priority]}>{task.priority}</Badge>}
          </div>
          <div className="flex items-center gap-1">
            {canManage && (
              <button onClick={() => setConfirmDelete(true)} title="Delete task"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-red-100 hover:text-red-600">
                <Trash2 size={17} />
              </button>
            )}
            <button onClick={onClose} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* Title */}
          <div>
            {editingTitle && canEditFields ? (
              <div className="flex gap-2">
                <Input value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} className="text-lg font-semibold" />
                <Button size="sm" onClick={() => updateTask.mutate({ title: titleDraft })}>Save</Button>
                <Button size="sm" variant="secondary" onClick={() => { setEditingTitle(false); setTitleDraft(task.title) }}>Cancel</Button>
              </div>
            ) : (
              <h2
                onClick={() => canEditFields && setEditingTitle(true)}
                className={`text-xl font-semibold ${canEditFields ? 'cursor-pointer rounded-lg px-1 -mx-1 hover:bg-slate-100' : ''}`}
              >
                {task?.title || 'Loading...'}
              </h2>
            )}
          </div>

          {/* Controls grid */}
          {task && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
              <Select label="Status" value={task.status} onChange={(e) => updateTask.mutate({ status: e.target.value })}>
                {TASK_COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </Select>
              <Select label="Priority" disabled={!canEditFields} value={task.priority} onChange={(e) => updateTask.mutate({ priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
              <Input label="Due date" type="date" disabled={!canEditFields} value={toDateInput(task.dueDate)}
                onChange={(e) => updateTask.mutate({ dueDate: e.target.value || null })} />
            </div>
          )}

          {/* Assignees */}
          {task && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Assignees</div>
              <div className="flex flex-wrap gap-2">
                {members.length > 0 ? members.map((m) => {
                  const uid = String(m.userId)
                  const active = assigneeIds.has(uid)
                  return (
                    <button
                      type="button"
                      key={uid}
                      disabled={!canEditFields}
                      onClick={() => toggleAssignee(uid)}
                      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition ${active ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        } disabled:cursor-default`}
                    >
                      <Avatar name={m.user?.name} src={m.user?.profileImage?.url} size={18} />
                      <span>{m.user?.name}</span>
                    </button>
                  )
                }) : (task.assignees || []).map((a) => (
                  <span key={a._id} className="inline-flex items-center gap-2 rounded-full border border-brand-500 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                    <Avatar name={a.name} src={a.profileImage?.url} size={18} /> {a.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">Description</div>
            {canEditFields ? (
              <div className="space-y-2">
                <textarea rows={3} placeholder="Add task description, requirements, or acceptance criteria..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                  value={descDraft} onChange={(e) => setDescDraft(e.target.value)} />
                {descDraft !== (task?.description || '') && (
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setDescDraft(task?.description || '')}>Reset</Button>
                    <Button size="sm" loading={updateTask.isPending} onClick={() => updateTask.mutate({ description: descDraft })}>Save description</Button>
                  </div>
                )}
              </div>
            ) : (
              <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                {task?.description || 'No description.'}
              </p>
            )}
          </div>

          {/* Tabs: Subtasks / Comments / Attachments / History */}
          <div>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'subtasks', label: `Subtasks (${doneCount}/${subtasks.length})`, icon: CheckSquare },
                { id: 'comments', label: `Comments (${comments.length})`, icon: MessageSquare },
                { id: 'files', label: `Files (${files.length})`, icon: Paperclip },
                { id: 'history', label: 'History', icon: History },
              ]}
            />

            {tab === 'subtasks' && (
              <div className="space-y-3">
                {subtasks.length > 0 && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="brand-gradient h-full transition-all duration-300"
                      style={{ width: `${Math.round((doneCount / subtasks.length) * 100)}%` }} />
                  </div>
                )}
                <form onSubmit={(e) => { e.preventDefault(); if (subtaskTitle.trim()) addSubtask.mutate() }} className="flex gap-2">
                  <div className="flex-1">
                    <Input placeholder="Add a subtask..." value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} />
                  </div>
                  <Button type="submit" loading={addSubtask.isPending}><Plus size={16} /> Add</Button>
                </form>

                <ul className="space-y-1.5">
                  {subtasks.map((s) => (
                    <li key={s._id} className="group flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                      <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                        <input type="checkbox" checked={s.isDone} onChange={() => toggleSubtask.mutate(s)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
                        <span className={s.isDone ? 'text-slate-400 line-through' : ''}>{s.title}</span>
                      </label>
                      <button onClick={() => removeSubtask.mutate(s._id)}
                        className="rounded p-1 text-slate-400 opacity-0 transition hover:text-red-600 group-hover:opacity-100">
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tab === 'comments' && (
              <div className="space-y-4">
                <form onSubmit={(e) => { e.preventDefault(); if (commentBody.trim()) postComment.mutate() }} className="space-y-2">
                  <textarea rows={3} placeholder="Write a comment... Use @ buttons below to mention teammates"
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                    value={commentBody} onChange={(e) => setCommentBody(e.target.value)} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400"><AtSign size={12} /> Mention:</span>
                      {members.slice(0, 6).map((m) => (
                        <button type="button" key={m.userId} onClick={() => insertMention(m)}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-brand-50 hover:text-brand-700">
                          @{m.user?.name?.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                    <Button type="submit" size="sm" loading={postComment.isPending}><Send size={14} /> Comment</Button>
                  </div>
                </form>

                <div className="space-y-3">
                  {comments.map((c) => {
                    const canDelete = String(c.authorId?._id) === String(user._id) || canManage
                    return (
                      <div key={c._id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Avatar name={c.authorId?.name} src={c.authorId?.profileImage?.url} size={24} />
                            <span className="font-medium">{c.authorId?.name}</span>
                            <span className="text-xs text-slate-400">{timeAgo(c.createdAt)}</span>
                          </div>
                          {canDelete && (
                            <button onClick={() => removeComment.mutate(c._id)} className="rounded p-1 text-slate-400 hover:text-red-600">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-slate-700">{c.body}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {tab === 'files' && (
              <div className="space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
                  <Upload size={14} /> {uploading ? 'Uploading to Cloudflare R2...' : 'Upload attachment'}
                  <input type="file" className="hidden" disabled={uploading} onChange={onFileUpload} />
                </label>

                <div className="space-y-2">
                  {files.map((f) => (
                    <div key={f._id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex min-w-0 items-center gap-3">
                        <FileText size={18} className="shrink-0 text-brand-600" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{f.originalName}</div>
                          <div className="text-xs text-slate-500">
                            {Math.max(1, Math.round((f.size || 0) / 1024))} KB · uploaded by {f.uploaderId?.name || 'Member'} · {formatDate(f.createdAt)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => onDownload(f._id)} title="Download" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-brand-600">
                          <Download size={16} />
                        </button>
                        {(String(f.uploaderId?._id) === String(user._id) || canManage) && (
                          <button onClick={() => onDeleteFile(f._id)} title="Delete" className="rounded-lg p-2 text-slate-400 hover:bg-red-100 hover:text-red-600">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {files.length === 0 && <p className="text-xs text-slate-500">No files attached to this task yet.</p>}
                </div>
              </div>
            )}

            {tab === 'history' && (
              <ol className="relative space-y-2 border-l border-slate-200 pl-5 text-sm">
                {history.map((a) => (
                  <li key={a._id} className="relative py-1">
                    <span className="absolute -left-[25px] top-2.5 h-2 w-2 rounded-full bg-brand-500" />
                    <div>{describeActivity(a)}</div>
                    <div className="flex items-center gap-1 text-xs text-slate-400"><Clock size={11} /> {timeAgo(a.createdAt)}</div>
                  </li>
                ))}
                {history.length === 0 && <p className="text-xs text-slate-500">No history recorded yet.</p>}
              </ol>
            )}
          </div>
        </div>

        <ConfirmDialog
          open={confirmDelete} onClose={() => setConfirmDelete(false)} danger confirmLabel="Delete task" loading={removeTask.isPending}
          title="Delete task?" message="This task and its subtasks and comments will be archived."
          onConfirm={() => removeTask.mutate()}
        />
      </div>
    </div>,
    document.body,
  )
}
