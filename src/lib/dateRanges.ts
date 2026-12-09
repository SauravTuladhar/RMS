import {
  endOfDay,
  endOfMonth,
  startOfDay,
  startOfMonth,
  subDays,
} from 'date-fns'

export type DateRangePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'custom'

export const DATE_RANGE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 Days' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'custom', label: 'Custom Range' },
]

export interface DateRange {
  from: Date
  to: Date
}

export function resolveDateRange(preset: DateRangePreset, custom?: { from: string; to: string }): DateRange {
  const now = new Date()
  switch (preset) {
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) }
    case 'yesterday': {
      const yesterday = subDays(now, 1)
      return { from: startOfDay(yesterday), to: endOfDay(yesterday) }
    }
    case 'last7':
      return { from: startOfDay(subDays(now, 6)), to: endOfDay(now) }
    case 'last30':
      return { from: startOfDay(subDays(now, 29)), to: endOfDay(now) }
    case 'thisMonth':
      return { from: startOfMonth(now), to: endOfMonth(now) }
    case 'custom':
      return {
        from: custom?.from ? startOfDay(new Date(custom.from)) : startOfDay(now),
        to: custom?.to ? endOfDay(new Date(custom.to)) : endOfDay(now),
      }
  }
}
