import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { DATE_RANGE_PRESETS, type DateRangePreset } from '@/lib/dateRanges'

export function DateRangeFilter({ value }: { value: ReturnType<typeof useDateRangeFilter> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value.preset} onValueChange={(v) => value.setPreset(v as DateRangePreset)}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DATE_RANGE_PRESETS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value.preset === 'custom' && (
        <>
          <Input type="date" value={value.customFrom} onChange={(e) => value.setCustomFrom(e.target.value)} className="w-40" />
          <Input type="date" value={value.customTo} onChange={(e) => value.setCustomTo(e.target.value)} className="w-40" />
        </>
      )}
    </div>
  )
}
