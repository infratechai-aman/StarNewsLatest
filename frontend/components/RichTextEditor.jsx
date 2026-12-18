'use client'

// Blogger-style article editor: what you see here is exactly what readers see.
// Stores plain HTML (p, h2/h3, b/i/u/s, span styles for size/colour/highlight,
// lists, links, images, and YouTube/Facebook video blocks).
// No extra library: contentEditable + the browser's built-in formatting commands.

import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, AlignLeft, AlignCenter,
  AlignRight, Link2, Image as ImageIcon, Youtube, Facebook, Undo2, Redo2, Eraser, Quote, Loader2, Highlighter, Type, Maximize2, Minimize2, X, Check,
} from 'lucide-react'
import { uploadImageFile } from '@/lib/uploadImage'
import { extractYouTubeId } from '@/lib/youtube'
import { normalizeFacebookVideoUrl, isFacebookReel } from '@/lib/facebook'
import { isDirectImageUrl, extractStandaloneYoutubeId } from '@/lib/articleMedia'

const SIZES = [
  { label: 'Small', v: '2' }, { label: 'Normal', v: '3' }, { label: 'Large', v: '4' },
  { label: 'Larger', v: '5' }, { label: 'Huge', v: '6' },
]
const COLORS = ['#111827', '#dc2626', '#b91c1c', '#ea580c', '#ca8a04', '#16a34a', '#2563eb', '#7c3aed', '#db2777', '#6b7280']
const HIGHLIGHTS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff', 'transparent']

// Old plain-text articles: turn blank-line separated text into paragraphs once.
export function toEditorHtml(value) {
  const s = typeof value === 'string' ? value : ''
  if (!s.trim()) return ''
  if (/<(p|div|h[1-6]|ul|ol|br|figure|img|span|b|strong|i|em|u)\b/i.test(s)) return s
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return s.split(/\n{2,}/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')
}

const escapeAttr = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

// One solid, non-editable block (no caption text): typing/Enter inside an editable
// figure made the browser split it into two copies (video shown twice).
export const youtubeBlock = (id) =>
  `<figure class="yt-embed" title="youtube:${id}" contenteditable="false"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="YouTube video"></figure><p><br></p>`

export const facebookBlock = (url, isPortrait = false) => {
  const normalized = normalizeFacebookVideoUrl(url) || String(url || '').trim()
  const encoded = encodeURIComponent(normalized)
  const reel = Boolean(isPortrait || isFacebookReel(normalized))
  const safeLabel = escapeAttr(normalized)
  return `<figure class="fb-embed${reel ? ' fb-embed-reel' : ''}" title="facebook:${encoded}" contenteditable="false"><span class="fb-embed-badge">▶ Facebook ${reel ? 'Reel' : 'Video'}</span><span class="fb-embed-url">${safeLabel}</span></figure><p><br></p>`
}

// Old/edited content: drop the caption text and make video blocks solid again.
const lockVideoBlocks = (html) => String(html || '')
  .replace(/<figcaption>\s*▶?\s*YouTube video\s*<\/figcaption>/gi, '')
  .replace(/<figure class="(yt-embed|fb-embed[^"]*)"(?![^>]*contenteditable)/g, '<figure class="$1" contenteditable="false"')

export default function RichTextEditor({ value, onChange, placeholder = 'Write your article…', minHeight = 320 }) {
  const ref = useRef(null)
  const fileRef = useRef(null)
  const savedRange = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [menu, setMenu] = useState(null) // 'size' | 'color' | 'hilite'
  const [promptMode, setPromptMode] = useState(null) // 'link' | 'youtube' | 'facebook'
  const [promptValue, setPromptValue] = useState('')
  const [promptBusy, setPromptBusy] = useState(false)
  const [error, setError] = useState('')
  const wrapRef = useRef(null)
  const promptInputRef = useRef(null)
  const [full, setFull] = useState(false)
  const [canFull, setCanFull] = useState(false)

  // Full screen writing mode (browser full screen; Esc or the button exits).
  useEffect(() => {
    setCanFull(!!document.fullscreenEnabled)
    const onChange = () => setFull(document.fullscreenElement === wrapRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  // Esc in full screen only leaves full screen; it must not reach the article popup
  // (which closes on Esc and would throw away the draft).
  useEffect(() => {
    if (!full) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      document.exitFullscreen?.().catch(() => {})
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [full])
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await wrapRef.current?.requestFullscreen()
      setTimeout(() => ref.current?.focus(), 50)
    } catch { /* not allowed on this device */ }
  }
  const lastHtml = useRef('')

  // Load external value (new article / edit existing) without fighting the caret.
  useEffect(() => {
    // Ignore our own edits coming back through the parent (that reset the caret).
    if (!ref.current || (value || '') === lastHtml.current) return
    const html = lockVideoBlocks(toEditorHtml(value))
    ref.current.innerHTML = html
    lastHtml.current = value || ''
  }, [value])

  // Remember the selection whenever it changes inside the editor (mouse, keyboard,
  // touch handles on phones), so toolbar buttons apply to what the user selected.
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection()
      if (sel && sel.rangeCount && ref.current?.contains(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange()
    }
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [])

  // New text always goes into a real paragraph (Enter makes <p>, not <div>).
  const ensureParagraph = () => {
    try { document.execCommand('defaultParagraphSeparator', false, 'p') } catch {}
    const el = ref.current
    if (el && !el.innerHTML.trim()) {
      el.innerHTML = '<p><br></p>'
      const r = document.createRange(); r.setStart(el.firstChild, 0); r.collapse(true)
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r)
    }
  }

  const emit = useCallback(() => {
    const html = ref.current?.innerHTML || ''
    const clean = html === '<br>' || html === '<p><br></p>' ? '' : html
    lastHtml.current = clean
    onChange?.(clean)
  }, [onChange])

  const saveSelection = () => {
    const sel = window.getSelection()
    if (sel && sel.rangeCount && ref.current?.contains(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange()
  }
  const restoreSelection = () => {
    const el = ref.current
    if (!el) return
    el.focus()
    const sel = window.getSelection()
    if (!sel) return
    if (savedRange.current && el.contains(savedRange.current.commonAncestorContainer)) {
      sel.removeAllRanges()
      sel.addRange(savedRange.current)
      return
    }
    const range = document.createRange()
    range.selectNodeContents(el)
    range.collapse(false)
    sel.removeAllRanges()
    sel.addRange(range)
    savedRange.current = range.cloneRange()
  }

  const exec = (cmd, arg = null) => {
    restoreSelection()
    try { document.execCommand('styleWithCSS', false, true) } catch {}
    document.execCommand(cmd, false, arg)
    setMenu(null)
    saveSelection()
    emit()
  }

  const insertHtml = (html) => {
    const el = ref.current
    if (!el) return
    restoreSelection()
    const before = el.innerHTML
    let inserted = false
    try {
      inserted = document.execCommand('insertHTML', false, html)
    } catch {
      inserted = false
    }
    if (!inserted || el.innerHTML === before) {
      const sel = window.getSelection()
      const range = sel && sel.rangeCount && el.contains(sel.anchorNode)
        ? sel.getRangeAt(0)
        : (() => {
            const r = document.createRange()
            r.selectNodeContents(el)
            r.collapse(false)
            return r
          })()
      range.deleteContents()
      const frag = range.createContextualFragment(html)
      const lastNode = frag.lastChild
      range.insertNode(frag)
      if (lastNode && sel) {
        const after = document.createRange()
        after.setStartAfter(lastNode)
        after.collapse(true)
        sel.removeAllRanges()
        sel.addRange(after)
      }
    }
    saveSelection()
    emit()
  }

  const uploadAndInsertFiles = async (files) => {
    if (!files.length) return
    setUploading(true); setError('')
    try {
      for (const f of files) {
        const url = await uploadImageFile(f)
        insertHtml(`<figure class="article-img"><img src="${escapeAttr(url)}" alt=""></figure><p><br></p>`)
      }
    } catch (err) {
      setError(err.message || 'Image upload failed')
    } finally {
      setUploading(false)
    }
  }

  const onPickImages = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    await uploadAndInsertFiles(files)
  }

  const openPrompt = (mode) => {
    saveSelection()
    setMenu(null)
    setError('')
    if (promptMode === mode) {
      setPromptMode(null)
      setPromptValue('')
      return
    }
    setPromptMode(mode)
    setPromptValue('')
    setTimeout(() => promptInputRef.current?.focus(), 20)
  }

  const insertFacebookUrl = async (rawUrl) => {
    const normalized = normalizeFacebookVideoUrl(rawUrl)
    if (!normalized) return false
    let resolvedUrl = normalized
    let portrait = isFacebookReel(normalized)
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 3500)
      const res = await fetch(`/api/facebook/video-meta?url=${encodeURIComponent(normalized)}`, { signal: controller.signal })
      clearTimeout(timer)
      if (res.ok) {
        const meta = await res.json()
        if (meta?.resolvedUrl) resolvedUrl = normalizeFacebookVideoUrl(meta.resolvedUrl) || normalized
        if (typeof meta?.isPortrait === 'boolean') portrait = meta.isPortrait
      }
    } catch { /* fall back to normalized URL */ }
    insertHtml(facebookBlock(resolvedUrl, portrait))
    return true
  }

  const submitPrompt = async () => {
    const raw = promptValue.trim()
    if (!raw) {
      setPromptMode(null)
      return
    }
    setError('')
    if (promptMode === 'link') {
      const href = (/^https?:\/\//i.test(raw) || raw.startsWith('/api/')) ? raw : `https://${raw}`
      restoreSelection()
      const sel = window.getSelection()
      if (sel && !sel.isCollapsed && sel.toString().trim()) {
        try { document.execCommand('createLink', false, href) } catch {}
        saveSelection()
        emit()
      } else if (extractStandaloneYoutubeId(href)) {
        insertHtml(youtubeBlock(extractStandaloneYoutubeId(href)))
      } else if (normalizeFacebookVideoUrl(href)) {
        setPromptBusy(true)
        await insertFacebookUrl(href)
        setPromptBusy(false)
      } else if (isDirectImageUrl(href)) {
        insertHtml(`<figure class="article-img"><img src="${escapeAttr(href)}" alt=""></figure><p><br></p>`)
      } else {
        insertHtml(`<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeAttr(href)}</a>`)
      }
      setPromptMode(null)
      setPromptValue('')
      return
    }
    if (promptMode === 'youtube') {
      const id = extractYouTubeId(raw)
      if (id) {
        insertHtml(youtubeBlock(id))
        setPromptMode(null)
        setPromptValue('')
        return
      }
      if (normalizeFacebookVideoUrl(raw)) {
        setPromptBusy(true)
        await insertFacebookUrl(raw)
        setPromptBusy(false)
        setPromptMode(null)
        setPromptValue('')
        return
      }
      setError('Paste a valid YouTube video or Shorts link')
      return
    }
    if (promptMode === 'facebook') {
      if (normalizeFacebookVideoUrl(raw)) {
        setPromptBusy(true)
        await insertFacebookUrl(raw)
        setPromptBusy(false)
        setPromptMode(null)
        setPromptValue('')
        return
      }
      const ytId = extractYouTubeId(raw)
      if (ytId) {
        insertHtml(youtubeBlock(ytId))
        setPromptMode(null)
        setPromptValue('')
        return
      }
      setError('Paste a valid Facebook video, reel, watch, or fb.watch link')
    }
  }

  const onPaste = async (e) => {
    let files = Array.from(e.clipboardData?.files || []).filter((f) => f.type?.startsWith('image/'))
    if (!files.length && e.clipboardData?.items) {
      files = Array.from(e.clipboardData.items)
        .filter((it) => it.kind === 'file' && it.type?.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean)
    }
    if (files.length) {
      e.preventDefault()
      await uploadAndInsertFiles(files)
      return
    }

    // Handle copied HTML <img> (e.g. "Copy image" or Docs/Word HTML paste when clipboardData.files is empty)
    const pastedHtml = e.clipboardData?.getData('text/html') || ''
    if (pastedHtml && /<img\b/i.test(pastedHtml) && !/<(?:p|h[1-6]|div|table)\b[\s\S]{80,}/i.test(pastedHtml)) {
      const srcMatch = pastedHtml.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i)
      const imgSrc = srcMatch?.[1]?.trim() || ''
      if (imgSrc.startsWith('data:image/')) {
        e.preventDefault()
        try {
          const resp = await fetch(imgSrc)
          const blob = await resp.blob()
          const ext = (blob.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '')
          await uploadAndInsertFiles([new File([blob], `pasted.${ext}`, { type: blob.type || 'image/png' })])
        } catch {
          setError('Pasted image could not be uploaded; use the Insert Image button')
        }
        return
      }
      if (imgSrc && (/^https?:\/\//i.test(imgSrc) || imgSrc.startsWith('/api/file/'))) {
        e.preventDefault()
        insertHtml(`<figure class="article-img"><img src="${escapeAttr(imgSrc)}" alt=""></figure><p><br></p>`)
        return
      }
    }

    const rawText = (e.clipboardData?.getData('text/plain') || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
    if (!rawText) return

    // Single URL paste: YouTube, Facebook Video, or Direct Image URL -> visual embed
    if (!/\s/.test(rawText)) {
      const ytId = extractStandaloneYoutubeId(rawText)
      if (ytId) {
        e.preventDefault()
        insertHtml(youtubeBlock(ytId))
        return
      }
      if (normalizeFacebookVideoUrl(rawText)) {
        e.preventDefault()
        setPromptBusy(true)
        await insertFacebookUrl(rawText)
        setPromptBusy(false)
        return
      }
      if (isDirectImageUrl(rawText)) {
        e.preventDefault()
        insertHtml(`<figure class="article-img"><img src="${escapeAttr(rawText)}" alt=""></figure><p><br></p>`)
        return
      }
    }

    // Multi-line paste containing standalone media URL lines -> turn media lines into embeds & keep prose lines
    const lines = rawText.split(/\r?\n/)
    const hasEmbedLine = lines.some((ln) => {
      const t = ln.trim()
      return t && !/\s/.test(t) && (extractStandaloneYoutubeId(t) || normalizeFacebookVideoUrl(t) || isDirectImageUrl(t))
    })
    if (hasEmbedLine) {
      e.preventDefault()
      for (const ln of lines) {
        const t = ln.trim()
        if (!t) continue
        if (!/\s/.test(t)) {
          const ytId = extractStandaloneYoutubeId(t)
          if (ytId) { insertHtml(youtubeBlock(ytId)); continue }
          if (normalizeFacebookVideoUrl(t)) { await insertFacebookUrl(t); continue }
          if (isDirectImageUrl(t)) { insertHtml(`<figure class="article-img"><img src="${escapeAttr(t)}" alt=""></figure><p><br></p>`); continue }
        }
        insertHtml(`<p>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
      }
    }
  }

  const onDrop = async (e) => {
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type?.startsWith('image/'))
    if (!files.length) return
    e.preventDefault()
    await uploadAndInsertFiles(files)
  }

  const Btn = ({ onClick, title, active, children }) => (
    <button type="button" title={title} aria-label={title}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`h-8 min-w-8 px-1.5 inline-flex items-center justify-center rounded-md text-gray-700 hover:bg-gray-200/70 active:scale-95 transition ${active ? 'bg-gray-200' : ''}`}>
      {children}
    </button>
  )
  const Sep = () => <span className="w-px h-5 bg-gray-300 mx-1" />

  return (
    <div ref={wrapRef} className={`bg-white ${full ? 'flex flex-col h-screen w-screen overflow-hidden' : 'rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-red-500/20 focus-within:border-red-400'}`}>
      {/* Toolbar */}
      <div className={`sticky top-0 z-10 flex flex-wrap items-center gap-0.5 px-2 py-1.5 bg-gray-50 border-b border-gray-200 ${full ? '' : 'rounded-t-xl'}`}>
        <Btn title="Undo" onClick={() => exec('undo')}><Undo2 className="w-4 h-4" /></Btn>
        <Btn title="Redo" onClick={() => exec('redo')}><Redo2 className="w-4 h-4" /></Btn>
        <Sep />
        <select title="Paragraph style" onMouseDown={saveSelection} onChange={(e) => { exec('formatBlock', e.target.value); e.target.value = '' }} defaultValue=""
          className="h-8 rounded-md bg-transparent text-[13px] font-medium text-gray-700 px-1 hover:bg-gray-200/70 cursor-pointer">
          <option value="" disabled>Paragraph</option>
          <option value="<p>">Normal text</option>
          <option value="<h2>">Heading</option>
          <option value="<h3>">Subheading</option>
        </select>
        <div className="relative">
          <Btn title="Text size" onClick={() => { saveSelection(); setMenu(menu === 'size' ? null : 'size') }}><Type className="w-4 h-4" /><span className="text-[10px] ml-0.5">▾</span></Btn>
          {menu === 'size' && (
            <div className="absolute left-0 top-9 z-20 bg-white border border-gray-200 rounded-lg shadow-lg py-1 w-32">
              {SIZES.map((s) => (
                <button key={s.v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('fontSize', s.v)}
                  className="block w-full text-left px-3 py-1.5 hover:bg-gray-100" style={{ fontSize: ['', '', 12, 15, 18, 22, 28][s.v] }}>{s.label}</button>
              ))}
            </div>
          )}
        </div>
        <Sep />
        <Btn title="Bold" onClick={() => exec('bold')}><Bold className="w-4 h-4" /></Btn>
        <Btn title="Italic" onClick={() => exec('italic')}><Italic className="w-4 h-4" /></Btn>
        <Btn title="Underline" onClick={() => exec('underline')}><Underline className="w-4 h-4" /></Btn>
        <Btn title="Strikethrough" onClick={() => exec('strikeThrough')}><Strikethrough className="w-4 h-4" /></Btn>
        <div className="relative">
          <Btn title="Text colour" onClick={() => { saveSelection(); setMenu(menu === 'color' ? null : 'color') }}>
            <span className="font-bold text-[15px] leading-none border-b-[3px] border-red-600 px-0.5">A</span>
          </Btn>
          {menu === 'color' && (
            <div className="absolute left-0 top-9 z-20 bg-white border border-gray-200 rounded-lg shadow-lg p-2 grid grid-cols-5 gap-1.5 w-[150px]">
              {COLORS.map((c) => <button key={c} type="button" title={c} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('foreColor', c)} className="w-6 h-6 rounded-full ring-1 ring-black/10" style={{ background: c }} />)}
            </div>
          )}
        </div>
        <div className="relative">
          <Btn title="Highlight" onClick={() => { saveSelection(); setMenu(menu === 'hilite' ? null : 'hilite') }}><Highlighter className="w-4 h-4" /></Btn>
          {menu === 'hilite' && (
            <div className="absolute left-0 top-9 z-20 bg-white border border-gray-200 rounded-lg shadow-lg p-2 grid grid-cols-6 gap-1.5 w-[180px]">
              {HIGHLIGHTS.map((c) => <button key={c} type="button" title={c === 'transparent' ? 'No highlight' : c} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('hiliteColor', c)} className={`w-6 h-6 rounded ring-1 ring-black/10 ${c === 'transparent' ? 'bg-[linear-gradient(135deg,#fff_45%,#ef4444_45%,#ef4444_55%,#fff_55%)]' : ''}`} style={c !== 'transparent' ? { background: c } : undefined} />)}
            </div>
          )}
        </div>
        <Btn title="Clear formatting" onClick={() => exec('removeFormat')}><Eraser className="w-4 h-4" /></Btn>
        <Sep />
        <Btn title="Align left" onClick={() => exec('justifyLeft')}><AlignLeft className="w-4 h-4" /></Btn>
        <Btn title="Align centre" onClick={() => exec('justifyCenter')}><AlignCenter className="w-4 h-4" /></Btn>
        <Btn title="Align right" onClick={() => exec('justifyRight')}><AlignRight className="w-4 h-4" /></Btn>
        <Btn title="Bulleted list" onClick={() => exec('insertUnorderedList')}><List className="w-4 h-4" /></Btn>
        <Btn title="Numbered list" onClick={() => exec('insertOrderedList')}><ListOrdered className="w-4 h-4" /></Btn>
        <Btn title="Quote" onClick={() => exec('formatBlock', '<blockquote>')}><Quote className="w-4 h-4" /></Btn>
        <Sep />
        <Btn title="Link" active={promptMode === 'link'} onClick={() => openPrompt('link')}><Link2 className="w-4 h-4" /></Btn>
        <Btn title="Insert image" onClick={() => { saveSelection(); fileRef.current?.click() }}>
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
        </Btn>
        <Btn title="Insert YouTube video" active={promptMode === 'youtube'} onClick={() => openPrompt('youtube')}><Youtube className="w-4 h-4 text-red-600" /></Btn>
        <Btn title="Insert Facebook video or reel" active={promptMode === 'facebook'} onClick={() => openPrompt('facebook')}><Facebook className="w-4 h-4 text-blue-600" /></Btn>
        {canFull && (
          <>
            <span className="flex-1" />
            <Btn title={full ? 'Exit full screen (Esc)' : 'Full screen'} onClick={() => { saveSelection(); toggleFull() }}>
              {full ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="ml-1 text-[12px] font-semibold hidden sm:inline">{full ? 'Exit' : 'Full screen'}</span>
            </Btn>
          </>
        )}
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={onPickImages} />
      </div>

      {promptMode && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-gray-100/90 border-b border-gray-200">
          <input
            ref={promptInputRef}
            type="text"
            inputMode="url"
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                submitPrompt()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setPromptMode(null)
              }
            }}
            placeholder={
              promptMode === 'youtube'
                ? 'Paste YouTube link (watch, shorts, youtu.be)…'
                : promptMode === 'facebook'
                  ? 'Paste Facebook video, reel, watch, or fb.watch link…'
                  : 'Paste link URL (https://…)…'
            }
            className="flex-1 min-w-[200px] h-8 px-2.5 text-xs bg-white border border-gray-300 rounded-md focus:outline-none focus:border-red-500"
          />
          <button
            type="button"
            disabled={promptBusy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={submitPrompt}
            className="h-8 px-3 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60"
          >
            {promptBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Insert
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setPromptMode(null); setPromptValue(''); setError('') }}
            className="h-8 px-2 rounded-md text-gray-600 hover:bg-gray-200 text-xs inline-flex items-center"
            aria-label="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && <p className="px-3 py-1.5 text-xs text-red-600 bg-red-50 border-b border-red-100">{error}</p>}

      {/* Editing surface — same classes as the article page so the preview matches */}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onFocus={ensureParagraph}
        onInput={emit}
        onPaste={onPaste}
        onDrop={onDrop}
        onBlur={() => { saveSelection(); emit() }}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        className={`rte-surface article-prose-content px-3.5 sm:px-6 py-4 outline-none text-gray-800 leading-relaxed rounded-b-xl ${full ? 'flex-1 overflow-y-auto w-full max-w-3xl mx-auto py-8' : ''}`}
        style={full ? undefined : { minHeight }}
      />
    </div>
  )
}
