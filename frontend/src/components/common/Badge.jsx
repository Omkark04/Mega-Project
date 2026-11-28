import clsx from 'clsx'

const tones = {
  gray: 'bg-slate-100 text-slate-700',
  blue: 'bg-blue-100 text-blue-700',
  green: 'bg-green-100 text-green-700',
  yellow: 'bg-yellow-100 text-yellow-800',
  orange: 'bg-orange-100 text-orange-700',
  red: 'bg-red-100 text-red-700',
}
export const priorityTone = { low: 'gray', medium: 'blue', high: 'orange', urgent: 'red' }
export const statusTone = { planning: 'gray', active: 'blue', on_hold: 'yellow', completed: 'green', archived: 'gray' }

export default function Badge({ tone = 'gray', children }) {
  return <span className={clsx('inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize', tones[tone])}>{children}</span>
}
