import { Button } from '@/components/ui/button'

function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">Restaurant Management System</h1>
      <p className="text-muted-foreground max-w-md">
        Project scaffold is ready. Authentication, routing, and the
        role-based dashboards are implemented in the next phases.
      </p>
      <Button>Scaffold OK</Button>
    </main>
  )
}

export default App
