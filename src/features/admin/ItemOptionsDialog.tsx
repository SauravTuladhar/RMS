import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  createAddon,
  createVariant,
  deleteAddon,
  deleteVariant,
  updateAddon,
  updateVariant,
  type MenuItemWithOptions,
} from '@/services/menu'

function OptionRow({
  name,
  price,
  isAvailable,
  isDefault,
  onSave,
  onDelete,
  onToggleAvailable,
}: {
  name: string
  price: number
  isAvailable: boolean
  isDefault?: boolean
  onSave: (name: string, price: number) => Promise<void>
  onDelete: () => Promise<void>
  onToggleAvailable: (value: boolean) => Promise<void>
}) {
  const [localName, setLocalName] = useState(name)
  const [localPrice, setLocalPrice] = useState(String(price))
  const [saving, setSaving] = useState(false)

  async function commit() {
    const parsed = Number(localPrice)
    if (localName.trim() === name && parsed === price) return
    setSaving(true)
    try {
      await onSave(localName.trim(), Number.isFinite(parsed) ? parsed : price)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Input value={localName} onChange={(e) => setLocalName(e.target.value)} onBlur={commit} className="flex-1" disabled={saving} />
      <Input
        type="number"
        step="0.01"
        value={localPrice}
        onChange={(e) => setLocalPrice(e.target.value)}
        onBlur={commit}
        className="w-24"
        disabled={saving}
      />
      <Switch checked={isAvailable} onCheckedChange={onToggleAvailable} />
      {isDefault && <Badge variant="secondary">Default</Badge>}
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" type="button">
            Delete
          </Button>
        }
        title={`Delete "${name}"?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={onDelete}
      />
    </div>
  )
}

export function ItemOptionsDialog({ item, trigger, onSaved }: { item: MenuItemWithOptions; trigger: React.ReactNode; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [newVariantName, setNewVariantName] = useState('')
  const [newVariantPrice, setNewVariantPrice] = useState('')
  const [newAddonName, setNewAddonName] = useState('')
  const [newAddonPrice, setNewAddonPrice] = useState('')

  async function refreshAndNotify() {
    onSaved()
  }

  async function handleAddVariant() {
    if (!newVariantName.trim()) return
    try {
      await createVariant({
        menu_item_id: item.id,
        name: newVariantName.trim(),
        price: Number(newVariantPrice) || 0,
        is_default: item.variants.length === 0,
      })
      setNewVariantName('')
      setNewVariantPrice('')
      await refreshAndNotify()
    } catch (error) {
      logClientError('ItemOptionsDialog.handleAddVariant', error)
      toast.error(getErrorMessage(error, 'Could not add variant'))
    }
  }

  async function handleAddAddon() {
    if (!newAddonName.trim()) return
    try {
      await createAddon({ menu_item_id: item.id, name: newAddonName.trim(), price: Number(newAddonPrice) || 0 })
      setNewAddonName('')
      setNewAddonPrice('')
      await refreshAndNotify()
    } catch (error) {
      logClientError('ItemOptionsDialog.handleAddAddon', error)
      toast.error(getErrorMessage(error, 'Could not add add-on'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Variants &amp; add-ons — {item.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label>Variants</Label>
            {item.variants.map((v) => (
              <OptionRow
                key={v.id}
                name={v.name}
                price={v.price}
                isAvailable={v.is_available}
                isDefault={v.is_default}
                onSave={async (name, price) => {
                  await updateVariant(v.id, { name, price })
                  await refreshAndNotify()
                }}
                onDelete={async () => {
                  await deleteVariant(v.id)
                  await refreshAndNotify()
                }}
                onToggleAvailable={async (value) => {
                  await updateVariant(v.id, { is_available: value })
                  await refreshAndNotify()
                }}
              />
            ))}
            <div className="flex items-center gap-2">
              <Input placeholder="e.g. Large" value={newVariantName} onChange={(e) => setNewVariantName(e.target.value)} className="flex-1" />
              <Input
                placeholder="Price"
                type="number"
                step="0.01"
                value={newVariantPrice}
                onChange={(e) => setNewVariantPrice(e.target.value)}
                className="w-24"
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddVariant}>
                Add
              </Button>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <Label>Add-ons</Label>
            {item.addons.map((a) => (
              <OptionRow
                key={a.id}
                name={a.name}
                price={a.price}
                isAvailable={a.is_available}
                onSave={async (name, price) => {
                  await updateAddon(a.id, { name, price })
                  await refreshAndNotify()
                }}
                onDelete={async () => {
                  await deleteAddon(a.id)
                  await refreshAndNotify()
                }}
                onToggleAvailable={async (value) => {
                  await updateAddon(a.id, { is_available: value })
                  await refreshAndNotify()
                }}
              />
            ))}
            <div className="flex items-center gap-2">
              <Input placeholder="e.g. Extra chutney" value={newAddonName} onChange={(e) => setNewAddonName(e.target.value)} className="flex-1" />
              <Input
                placeholder="Price"
                type="number"
                step="0.01"
                value={newAddonPrice}
                onChange={(e) => setNewAddonPrice(e.target.value)}
                className="w-24"
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddAddon}>
                Add
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
