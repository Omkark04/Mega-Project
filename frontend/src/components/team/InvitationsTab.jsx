import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Lock, Mail, MailPlus, RefreshCw, Send, User, UserPlus, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import PasswordStrength from '@/components/common/PasswordStrength'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import * as companyService from '@/services/company.service'
import { ASSIGNABLE_ROLES } from '@/utils/activity'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError, formatDate } from '@/utils/format'

const statusTone = { pending: 'yellow', accepted: 'green', revoked: 'gray', expired: 'red' }

export function InviteModal({ open, onClose, departments = [] }) {
  const qc = useQueryClient()
  const [setCredentialsNow, setSetCredentialsNow] = useState(true)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    departmentId: '',
    jobTitle: '',
  })
  const [devLink, setDevLink] = useState(null)
  const [copied, setCopied] = useState(false)

  const invite = useMutation({
    mutationFn: () =>
      companyService.inviteEmployee({
        name: form.name.trim(),
        email: form.email.trim(),
        password: setCredentialsNow ? form.password : undefined,
        role: form.role,
        departmentId: form.departmentId || undefined,
        jobTitle: form.jobTitle || undefined,
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['invitations'] })
      qc.invalidateQueries({ queryKey: ['employees'] })
      qc.invalidateQueries({ queryKey: ['departments'] })
      if (res.data?.accountCreatedDirectly) {
        toast.success(`Employee "${form.name}" created — they can sign in immediately`)
        onClose()
      } else if (res.data?.devInviteLink) {
        setDevLink(res.data.devInviteLink)
        toast.success('Invitation created')
      } else {
        toast.success('Invitation sent')
        onClose()
      }
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const copy = async () => {
    await navigator.clipboard.writeText(devLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const validPassword =
    !setCredentialsNow ||
    (form.password.length >= 8 &&
      /[A-Z]/.test(form.password) &&
      /[a-z]/.test(form.password) &&
      /[0-9]/.test(form.password))

  const canSubmit =
    form.name.trim().length >= 2 &&
    /\S+@\S+\.\S+/.test(form.email) &&
    validPassword

  return (
    <Modal open={open} onClose={onClose} title="Add / Invite Employee" maxWidth="max-w-lg">
      {devLink ? (
        <div className="animate-scale-in space-y-3">
          <p className="text-sm text-slate-600">
            Share this invitation link with <strong>{form.name}</strong> ({form.email}) so they can set their password and join your workspace:
          </p>
          <div className="break-all rounded-lg bg-slate-100 p-3 text-xs">{devLink}</div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            invite.mutate()
          }}
          className="space-y-4"
        >
          {/* Mode selector */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setSetCredentialsNow(true)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
                setCredentialsNow ? 'bg-white text-brand-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserPlus size={14} /> Set login credentials now
            </button>
            <button
              type="button"
              onClick={() => setSetCredentialsNow(false)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
                !setCredentialsNow ? 'bg-white text-brand-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Send size={14} /> Send email invite link
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Employee full name"
              icon={User}
              required
              placeholder="e.g. Amit Sharma"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Work email"
              type="email"
              icon={Mail}
              required
              placeholder="amit@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          {setCredentialsNow && (
            <div>
              <Input
                label="Set login password"
                type="password"
                icon={Lock}
                required
                placeholder="Min 8 chars, A-Z, a-z, 0-9"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                hint="The employee can sign in at /login right away with this email & password."
              />
              <PasswordStrength value={form.password} />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
            <Select
              label="Department"
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            >
              <option value="">None</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </Select>
          </div>

          <Input
            label="Job title (optional)"
            placeholder="e.g. Frontend Developer, UI/UX Designer"
            value={form.jobTitle}
            onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit} loading={invite.isPending}>
              {setCredentialsNow ? (
                <>
                  <UserPlus size={16} /> Create Employee Account
                </>
              ) : (
                <>
                  <Send size={16} /> Send Invitation Link
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function InvitationsTab() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [revoking, setRevoking] = useState(null)

  const invitations = useQuery({ queryKey: ['invitations'], queryFn: () => companyService.listInvitations() })
  const departments = useQuery({ queryKey: ['departments'], queryFn: companyService.listDepartments })

  const resend = useMutation({
    mutationFn: (id) => companyService.resendInvitation(id),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['invitations'] })
      if (res.data.devInviteLink) {
        navigator.clipboard?.writeText(res.data.devInviteLink)
        toast.success('New invitation link copied to clipboard')
      } else toast.success('Invitation resent')
    },
    onError: (e) => toast.error(apiError(e)),
  })
  const revoke = useMutation({
    mutationFn: (id) => companyService.revokeInvitation(id),
    onSuccess: () => {
      toast.success('Invitation revoked')
      setRevoking(null)
      qc.invalidateQueries({ queryKey: ['invitations'] })
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const list = invitations.data?.data || []

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>
          <MailPlus size={16} /> Add / Invite Employee
        </Button>
      </div>

      {invitations.isLoading ? (
        <SkeletonRows rows={3} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MailPlus}
          title="No invitations yet"
          description="Create an employee account with login credentials directly or send an email invitation link."
          action={<Button onClick={() => setOpen(true)}>Add / Invite Employee</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee / Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {list.map((inv, i) => (
                <tr key={inv._id} className="animate-fade-in-up hover:bg-slate-50" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{inv.name || inv.email}</div>
                    <div className="text-xs text-slate-500">
                      {inv.name ? `${inv.email} · ` : ''}invited by {inv.invitedBy?.name || '-'}
                    </div>
                  </td>
                  <td className="px-4 py-3">{ROLE_LABELS[inv.role]}</td>
                  <td className="px-4 py-3 text-slate-600">{inv.departmentId?.name || '-'}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone[inv.status]}>{inv.status}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{inv.status === 'pending' ? formatDate(inv.expiresAt) : '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {['pending', 'expired'].includes(inv.status) && (
                        <button
                          onClick={() => resend.mutate(inv._id)}
                          title="Resend & copy link"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-brand-600"
                        >
                          <RefreshCw size={16} />
                        </button>
                      )}
                      {inv.status === 'pending' && (
                        <button
                          onClick={() => setRevoking(inv)}
                          title="Revoke"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <XCircle size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && <InviteModal open onClose={() => setOpen(false)} departments={departments.data?.data || []} />}
      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        danger
        confirmLabel="Revoke"
        loading={revoke.isPending}
        title="Revoke invitation?"
        message={`The invitation link for ${revoking?.email} will stop working.`}
        onConfirm={() => revoke.mutate(revoking._id)}
      />
    </div>
  )
}
