import { useState } from 'react'

export function useMutedSound(storageKey: string) {
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })

  function toggleMuted() {
    setMuted((prev) => {
      const next = !prev
      try {
        localStorage.setItem(storageKey, next ? '1' : '0')
      } catch {
        // per-viewer convenience only
      }
      return next
    })
  }

  return { muted, toggleMuted }
}
