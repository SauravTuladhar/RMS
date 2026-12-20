import { PowerOff } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'

export function ModuleDisabledNotice({ module }: { module: 'hotel' | 'restaurant' }) {
  return (
    <EmptyState
      icon={PowerOff}
      title={`${module === 'hotel' ? 'Hotel' : 'Restaurant'} features are turned off`}
      description="This feature isn't available for your restaurant. Ask your admin to enable it in Settings."
    />
  )
}
