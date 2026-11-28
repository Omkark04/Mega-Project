import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd'
import { Plus } from 'lucide-react'
import TaskCard from './TaskCard'
import { TASK_COLUMNS } from '@/utils/constants'

const COLUMN_DOT = {
  todo: 'bg-slate-400',
  in_progress: 'bg-brand-500',
  in_review: 'bg-amber-500',
  completed: 'bg-green-500',
}

export default function KanbanBoard({ tasks, projectKey, onMove, onOpenTask, onQuickAdd, canDrag = true, canCreate = false }) {
  const byColumn = (status) =>
    tasks.filter((t) => t.status === status).sort((a, b) => (a.position || 0) - (b.position || 0))

  const handleDragEnd = ({ destination, source, draggableId }) => {
    if (!destination) return
    if (destination.droppableId === source.droppableId && destination.index === source.index) return
    const column = byColumn(destination.droppableId).filter((t) => t._id !== draggableId)
    onMove({
      taskId: draggableId,
      status: destination.droppableId,
      afterId: column[destination.index - 1]?._id || null,
      beforeId: column[destination.index]?._id || null,
    })
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TASK_COLUMNS.map((col) => {
          const list = byColumn(col.id)
          return (
            <Droppable droppableId={col.id} key={col.id}>
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex min-h-[26rem] flex-col rounded-2xl border p-3 transition-colors duration-200 ${
                    snapshot.isDraggingOver ? 'border-brand-400 bg-brand-50/70' : 'border-slate-200/80 bg-slate-100/70'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${COLUMN_DOT[col.id]}`} />
                      <h3 className="text-sm font-semibold text-slate-700">{col.title}</h3>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-2xs">
                        {list.length}
                      </span>
                    </div>
                    {canCreate && onQuickAdd && (
                      <button
                        onClick={() => onQuickAdd(col.id)}
                        title={`Add task to ${col.title}`}
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-white hover:text-brand-600"
                      >
                        <Plus size={16} />
                      </button>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {list.map((task, index) => (
                      <Draggable key={task._id} draggableId={task._id} index={index} isDragDisabled={!canDrag}>
                        {(p, dragSnap) => (
                          <div
                            ref={p.innerRef}
                            {...p.draggableProps}
                            {...p.dragHandleProps}
                            className={dragSnap.isDragging ? 'rotate-1 scale-[1.02] opacity-95' : ''}
                          >
                            <TaskCard task={task} projectKey={projectKey} onClick={onOpenTask} />
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>
          )
        })}
      </div>
    </DragDropContext>
  )
}
