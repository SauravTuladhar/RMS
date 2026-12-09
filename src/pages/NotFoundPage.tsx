import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground max-w-md">
        The page you're looking for doesn't exist, or you don't have access to it with your current role.
      </p>
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </main>
  )
}
