import { useQuery } from '@tanstack/react-query'
import { UtensilsCrossed } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { getPublicHotelInfo } from '@/services/publicBooking'

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  const hotelInfoQuery = useQuery({ queryKey: ['publicHotelInfo'], queryFn: getPublicHotelInfo, retry: false })
  const brandTitle = hotelInfoQuery.data?.name ? `${hotelInfoQuery.data.name} Management System` : 'Restaurant Management System'
  const logoUrl = hotelInfoQuery.data?.logo_url

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-background p-4">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-primary/10 via-background to-background" />
      <div className="fixed top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="flex items-center gap-2.5">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
        ) : (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <UtensilsCrossed className="size-5" />
          </div>
        )}
        <span className="font-heading text-lg font-semibold">{brandTitle}</span>
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  )
}
