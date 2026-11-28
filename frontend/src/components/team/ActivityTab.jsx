import { useInfiniteQuery } from '@tanstack/react-query'
import { Activity } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import EmptyState from '@/components/common/EmptyState'
import { SkeletonRows } from '@/components/common/Skeleton'
import * as companyService from '@/services/company.service'
import { describeActivity } from '@/utils/activity'
import { timeAgo } from '@/utils/format'

export default function ActivityTab() {
  const feed = useInfiniteQuery({
    queryKey: ['company-activity'],
    queryFn: ({ pageParam }) => companyService.getActivity({ before: pageParam, limit: 20 }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.meta?.nextCursor || undefined,
  })

  if (feed.isLoading) return <SkeletonRows />
  const items = feed.data?.pages.flatMap((p) => p.data) || []
  if (!items.length) return <EmptyState icon={Activity} title="No activity yet" description="Workspace changes will show up here." />

  return (
    <div className="space-y-4">
      <ol className="relative space-y-1 border-l border-slate-200 pl-6">
        {items.map((a, i) => (
          <li key={a._id} className="relative animate-fade-in-up py-2" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
            <span className="absolute -left-[31px] top-3 h-2.5 w-2.5 rounded-full border-2 border-brand-500 bg-white" />
            <div className="flex items-center gap-3">
              <Avatar name={a.actorId?.name || '?'} src={a.actorId?.profileImage?.url} size={28} />
              <div className="min-w-0">
                <div className="text-sm">{describeActivity(a)}</div>
                <div className="text-xs text-slate-500">{timeAgo(a.createdAt)}</div>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {feed.hasNextPage && (
        <div className="text-center"><Button variant="secondary" loading={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>Load more</Button></div>
      )}
    </div>
  )
}
