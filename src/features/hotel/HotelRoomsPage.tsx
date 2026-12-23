import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Archive, BedDouble, Pencil, Plus, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { supabase } from '@/integrations/supabase/client'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { archiveRoom, listRooms, upsertRoom, type Room } from '@/services/hotel'

const ROOM_TYPES = ['ROOM_WITH_KITCHEN', 'ROOM_ONLY'] as const

const ROOM_TYPE_LABEL: Record<(typeof ROOM_TYPES)[number], string> = {
  ROOM_WITH_KITCHEN: 'Attached kitchen, shared toilet',
  ROOM_ONLY: 'Room only, shared toilet',
}

function RoomFormDialog({
  room,
  restaurantId,
  trigger,
  onSaved,
}: {
  room?: Room
  restaurantId: string
  trigger: React.ReactNode
  onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(room?.name ?? '')
  const [roomType, setRoomType] = useState<(typeof ROOM_TYPES)[number]>(room?.room_type ?? 'ROOM_WITH_KITCHEN')
  const [description, setDescription] = useState(room?.description ?? '')
  const [maxGuests, setMaxGuests] = useState(String(room?.max_guests ?? 2))
  const [nightlyRate, setNightlyRate] = useState(String(room?.nightly_rate ?? ''))
  const [imageUrl, setImageUrl] = useState(room?.image_url ?? '')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleImageSelected(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const ext = file.name.split('.').pop() || 'jpg'
      const path = `${restaurantId}/${room?.id ?? crypto.randomUUID()}/${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('room-images').upload(path, file, { upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('room-images').getPublicUrl(path)
      setImageUrl(data.publicUrl)
    } catch (error) {
      logClientError('HotelRoomsPage.handleImageSelected', error)
      toast.error(getErrorMessage(error, 'Could not upload image'))
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit() {
    const rate = Number(nightlyRate)
    if (!name.trim()) {
      toast.error('Room name is required')
      return
    }
    if (!rate || rate <= 0) {
      toast.error('Enter a valid nightly rate')
      return
    }
    setSubmitting(true)
    try {
      await upsertRoom({
        id: room?.id,
        restaurant_id: restaurantId,
        name: name.trim(),
        room_type: roomType,
        description: description.trim() || null,
        max_guests: Number(maxGuests) || 1,
        nightly_rate: rate,
        image_url: imageUrl || null,
        is_active: room?.is_active,
        sort_order: room?.sort_order,
      })
      toast.success(room ? 'Room updated' : 'Room added')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('HotelRoomsPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not save room'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{room ? 'Edit room' : 'Add room'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="room_name">Name</Label>
            <Input id="room_name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Room type</Label>
            <Select value={roomType} onValueChange={(v) => setRoomType(v as (typeof ROOM_TYPES)[number])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROOM_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {ROOM_TYPE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="room_description">Description</Label>
            <Textarea id="room_description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="room_image_file">Photo (optional)</Label>
            {imageUrl && <img src={imageUrl} alt="" className="h-24 w-24 rounded-md border object-cover" />}
            <Input
              id="room_image_file"
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => handleImageSelected(e.target.files?.[0])}
            />
            {uploading && <p className="text-muted-foreground text-sm">Uploading…</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="room_max_guests">Max guests</Label>
              <Input
                id="room_max_guests"
                type="number"
                min="1"
                value={maxGuests}
                onChange={(e) => setMaxGuests(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="room_nightly_rate">Nightly rate</Label>
              <Input
                id="room_nightly_rate"
                type="number"
                step="0.01"
                value={nightlyRate}
                onChange={(e) => setNightlyRate(e.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ArchiveRoomDialog({ room, onDone }: { room: Room; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleConfirm() {
    setSubmitting(true)
    try {
      await archiveRoom(room.id)
      toast.success('Room deactivated')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('HotelRoomsPage.handleArchive', error)
      toast.error(getErrorMessage(error, 'Could not deactivate room'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Archive /> Deactivate
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deactivate {room.name}?</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          This room will be hidden from new bookings. You can reactivate it later by editing the room.
        </p>
        <DialogFooter>
          <Button variant="destructive" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Deactivating…' : 'Deactivate room'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function HotelRoomsPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const hotelModuleEnabled = useModuleGuard('hotel')

  const roomsQuery = useQuery({
    queryKey: ['hotelRooms', restaurantId],
    queryFn: () => listRooms(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['hotelRooms', restaurantId] })
  }

  if (!hotelModuleEnabled) return <ModuleDisabledNotice module="hotel" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Rooms"
        description="Manage the rooms available for booking."
        actions={
          <RoomFormDialog
            restaurantId={restaurantId}
            onSaved={refresh}
            trigger={
              <Button>
                <Plus /> Add room
              </Button>
            }
          />
        }
      />

      {roomsQuery.isLoading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      )}

      {roomsQuery.isError && (
        <EmptyState title="Couldn't load rooms" description={(roomsQuery.error as Error).message} />
      )}

      {roomsQuery.data && roomsQuery.data.length === 0 && (
        <EmptyState
          icon={BedDouble}
          title="No rooms yet"
          description="Add the rooms you have available for booking."
          action={
            <RoomFormDialog
              restaurantId={restaurantId}
              onSaved={refresh}
              trigger={
                <Button>
                  <Plus /> Add room
                </Button>
              }
            />
          }
        />
      )}

      {roomsQuery.data && roomsQuery.data.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {roomsQuery.data.map((room) => (
            <Card key={room.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <BedDouble className="text-muted-foreground size-4" />
                      {room.name}
                    </CardTitle>
                    <p className="text-muted-foreground mt-1 text-xs">{ROOM_TYPE_LABEL[room.room_type]}</p>
                  </div>
                  <Badge variant={room.is_active ? 'success' : 'outline'}>
                    {room.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {room.description && <p className="text-muted-foreground text-sm">{room.description}</p>}
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="flex items-center gap-1">
                    <Users className="size-3.5" /> Up to {room.max_guests} guests
                  </span>
                  <span className="font-medium">{formatNPR(room.nightly_rate)} / night</span>
                </div>
                <div className="flex items-center gap-2">
                  <RoomFormDialog
                    room={room}
                    restaurantId={restaurantId}
                    onSaved={refresh}
                    trigger={
                      <Button variant="outline" size="sm">
                        <Pencil /> Edit
                      </Button>
                    }
                  />
                  {room.is_active && <ArchiveRoomDialog room={room} onDone={refresh} />}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
