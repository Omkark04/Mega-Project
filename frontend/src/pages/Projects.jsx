import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FolderKanban, Plus, Search } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import Button from '@/components/common/Button'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import ProjectCard from '@/components/projects/ProjectCard'
import ProjectFormModal from '@/components/projects/ProjectFormModal'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermission } from '@/hooks/usePermission'
import * as companyService from '@/services/company.service'
import * as projectService from '@/services/project.service'
import { PROJECT_STATUSES } from '@/utils/constants'

export default function Projects() {
  const can = usePermission()
  const canCreate = can('project:create')
  const [openCreate, setOpenCreate] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const q = useDebounce(search)

  const params = { q: q || undefined, status: status || undefined, departmentId: departmentId || undefined }
  const { data, isLoading } = useQuery({
    queryKey: ['projects', params],
    queryFn: () => projectService.listProjects(params),
    placeholderData: keepPreviousData,
  })
  const departments = useQuery({ queryKey: ['departments'], queryFn: companyService.listDepartments })

  const projects = data?.data || []
  const depts = departments.data?.data || []

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Track progress, deadlines and team deliverables across your workspace"
        actions={canCreate && <Button onClick={() => setOpenCreate(true)}><Plus size={16} /> New project</Button>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Input icon={Search} placeholder="Search projects by name or key..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </Select>
        <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value="">All departments</option>
          {depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
        </Select>
      </div>

      {isLoading ? (
        <SkeletonRows rows={4} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description={canCreate ? 'Create your first project and invite team members to the board.' : 'Projects you are assigned to will appear here.'}
          action={canCreate && <Button onClick={() => setOpenCreate(true)}><Plus size={16} /> Create project</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p, i) => <ProjectCard key={p._id} project={p} index={i} />)}
        </div>
      )}

      {openCreate && <ProjectFormModal open onClose={() => setOpenCreate(false)} />}
    </>
  )
}
