'use client'

import { useEffect } from 'react'

// Safety net for the "page frozen until Esc" bug: Radix menus/dialogs set
// `pointer-events: none` and a scroll lock on <body> while open. If one is torn
// down mid-close (e.g. a menu item that opens a dialog or switches the view),
// the lock can stay behind with nothing visible. When no overlay is actually
// open, release the lock.
const OPEN_LAYER = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[role="listbox"][data-state="open"]',
  '[data-radix-popper-content-wrapper]',
].join(',')

function release() {
  if (document.querySelector(OPEN_LAYER)) return
  const b = document.body
  if (b.style.pointerEvents === 'none') b.style.pointerEvents = ''
  if (b.hasAttribute('data-scroll-locked')) {
    b.removeAttribute('data-scroll-locked')
    b.style.removeProperty('overflow')
    b.style.removeProperty('padding-right')
    b.style.removeProperty('margin-right')
  }
}

export default function InteractionGuard() {
  useEffect(() => {
    let timer = null
    const check = () => {
      clearTimeout(timer)
      // Give closing animations time to finish before deciding the lock is stale.
      timer = setTimeout(release, 400)
    }
    const mo = new MutationObserver(check)
    mo.observe(document.body, { attributes: true, attributeFilter: ['style', 'data-scroll-locked'], childList: true })
    // A click that does nothing is the user's "it's stuck" signal: re-check right away.
    window.addEventListener('pointerdown', check, true)
    window.addEventListener('popstate', check)
    return () => {
      mo.disconnect()
      clearTimeout(timer)
      window.removeEventListener('pointerdown', check, true)
      window.removeEventListener('popstate', check)
    }
  }, [])
  return null
}
