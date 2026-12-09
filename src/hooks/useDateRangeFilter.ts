import { useState } from 'react'
import { resolveDateRange, type DateRangePreset } from '@/lib/dateRanges'

export function useDateRangeFilter(initialPreset: DateRangePreset = 'today') {
  const [preset, setPreset] = useState<DateRangePreset>(initialPreset)
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const range = resolveDateRange(preset, { from: customFrom, to: customTo })

  return { preset, setPreset, customFrom, setCustomFrom, customTo, setCustomTo, range }
}
