import { useEffect } from 'react'

/**
 * Sets document.title and upserts a <meta name="description"> tag for the
 * current page. Imperative DOM updates, no extra dependency -- intended for
 * the public-facing pages (src/features/public/*) which otherwise all share
 * index.html's one static title and have no per-route SEO metadata.
 */
export function usePageMeta({ title, description }: { title: string; description?: string }) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = title

    let meta: HTMLMetaElement | null = null
    let createdMeta = false
    let previousDescription: string | null = null

    if (description) {
      meta = document.querySelector('meta[name="description"]')
      if (!meta) {
        meta = document.createElement('meta')
        meta.setAttribute('name', 'description')
        document.head.appendChild(meta)
        createdMeta = true
      } else {
        previousDescription = meta.getAttribute('content')
      }
      meta.setAttribute('content', description)
    }

    return () => {
      document.title = previousTitle
      if (meta) {
        if (createdMeta) {
          meta.remove()
        } else if (previousDescription !== null) {
          meta.setAttribute('content', previousDescription)
        }
      }
    }
  }, [title, description])
}
