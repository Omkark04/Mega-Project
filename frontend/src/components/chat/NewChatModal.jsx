import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Tabs from '@/components/common/Tabs'
import { useAuth } from '@/hooks/useAuth'
import { useSocket } from '@/hooks/useSocket'
import * as chatService from '@/services/chat.service'
import * as companyService from '@/services/company.service'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError } from '@/utils/format'

export default function NewChatModal({ open, onClose, onCreated }) {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const { onlineUserIds } = useSocket()
  const [type, setType] = useState('direct')
  const [groupName, setGroupName] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState([])

  const employees = useQuery({
    queryKey: ['employees', 'chat-directory'],
    queryFn: () => companyService.listEmployees({ limit: 100, isActive: 'true' }),
    enabled: open,
  })

  const peers = (employees.data?.data || [])
    .filter((u) => String(u._id) !== String(me._id))
    .filter((u) => !search || `${u.name} ${u.email} ${u.jobTitle || ''}`.toLowerCase().includes(search.toLowerCase()))

  const toggle = (id) => {
    if (type === 'direct') {
      setSelected([id])
      return
    }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const create = useMutation({
    mutationFn: () =>
      chatService.createConversation({
        type,
        participantIds: selected,
        name: type === 'group' ? groupName.trim() : undefined,
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['conversations'] })
      onCreated?.(res.data)
      onClose()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const canSubmit = selected.length > 0 && (type === 'direct' || groupName.trim().length >= 2)

  return (
    <Modal open={open} onClose={onClose} title="Start a conversation" maxWidth="max-w-lg">
      <div className="space-y-4">
        <Tabs
          value={type}
          onChange={(t) => { setType(t); setSelected([]) }}
          tabs={[
            { id: 'direct', label: 'Direct Message', icon: MessageSquare },
            { id: 'group', label: 'Group Chat', icon: Users },
          ]}
        />

        {type === 'group' && (
          <Input label="Group name" required placeholder="e.g. Frontend Guild, Release Squad"
            value={groupName} onChange={(e) => setGroupName(e.target.value)} />
        )}

        <Input placeholder="Search teammates by name or role..." value={search} onChange={(e) => setSearch(e.target.value)} />

        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
          {peers.map((u) => {
            const id = String(u._id)
            const active = selected.includes(id)
            const online = onlineUserIds.has(id)
            return (
              <button
                type="button"
                key={id}
                onClick={() => toggle(id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                  active ? 'bg-brand-50 text-brand-700' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative">
                    <Avatar name={u.name} src={u.profileImage?.url} size={34} />
                    <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${online ? 'bg-green-500' : 'bg-slate-300'}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{u.name}</div>
                    <div className="truncate text-xs text-slate-500">{u.jobTitle || ROLE_LABELS[u.role]}</div>
                  </div>
                </div>
                <span className={`h-4 w-4 rounded-full border ${active ? 'border-brand-600 bg-brand-600' : 'border-slate-300'}`} />
              </button>
            )
          })}
          {peers.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">No teammates match your search.</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!canSubmit} loading={create.isPending}>
            {type === 'direct' ? 'Open chat' : `Create group (${selected.length})`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
