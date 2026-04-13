import { marked, Marked } from 'marked'
import { Capacitor } from '@capacitor/core'
import { Note } from '../types'
import { parseDueDate, parsePriority, stripMarkers, getDueDateStatus, formatDueDate } from './tasks'

marked.setOptions({
  gfm: true,
  breaks: true,
})

/**
 * Rewrite relative image src attributes to notes-asset:// URLs.
 * Electron's custom protocol serves these as local files.
 * Only rewrites srcs that don't already have a scheme.
 */
export function rewriteImagePaths(html: string, imageBaseDir: string): string {
  if (!imageBaseDir) return html
  const base = imageBaseDir.replace(/\/+$/, '')
  if (Capacitor.isNativePlatform()) {
    // On Android: convert relative srcs to Capacitor file URLs
    return html.replace(
      /(<img\s[^>]*src=")(?!https?:|file:|data:|capacitor:|_capacitor_:)([^"]+)(")/gi,
      (_m, pre, src, post) => {
        const absPath = `${base}/${src}`
        return `${pre}${Capacitor.convertFileSrc(absPath)}${post}`
      }
    )
  }
  return html.replace(
    /(<img\s[^>]*src=")(?!https?:|file:|data:|notes-asset:)([^"]+)(")/gi,
    (_m, pre, src, post) => `${pre}notes-asset://${base}/${src}${post}`
  )
}

/**
 * Convert a local image path (relative to a note's folder) to the right URL for the current platform.
 */
export function localImageUrl(src: string, imageBaseDir: string): string {
  if (!imageBaseDir || /^(https?:|file:|data:|notes-asset:|capacitor:|_capacitor_:)/i.test(src)) return src
  const base = imageBaseDir.replace(/\/+$/, '')
  if (Capacitor.isNativePlatform()) {
    return Capacitor.convertFileSrc(`${base}/${src}`)
  }
  return `notes-asset://${base}/${src}`
}

export function renderMarkdown(content: string, imageBaseDir?: string): string {
  if (!content.trim()) return ''
  const result = marked.parse(content)
  const html = typeof result === 'string' ? result : ''
  return imageBaseDir ? rewriteImagePaths(html, imageBaseDir) : html
}

/**
 * Render markdown with [[wiki-link]] support using a proper marked extension.
 * This avoids placeholder + post-processing (which breaks due to HTML-escaping).
 */
export function renderMarkdownWithLinks(content: string, notes: Note[], imageBaseDir?: string): string {
  if (!content.trim()) return ''

  const m = new Marked({ gfm: true, breaks: true })

  m.use({
    extensions: [
      {
        name: 'wikiLink',
        level: 'inline',
        start(src: string) { return src.indexOf('[[') },
        tokenizer(src: string) {
          const match = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(src)
          if (match) {
            return {
              type: 'wikiLink',
              raw: match[0],
              target: match[1].trim(),
              display: (match[2] || match[1]).trim(),
            }
          }
          return undefined
        },
        renderer(token: Record<string, unknown>) {
          const target = token.target as string
          const display = token.display as string
          const resolved = notes.find(
            n => n.title.toLowerCase() === target.toLowerCase()
              || n.id === target
              || n.id === target.toLowerCase()
          )
          if (resolved) {
            const safeId = resolved.id.replace(/"/g, '&quot;')
            const safeDisplay = display.replace(/</g, '&lt;').replace(/>/g, '&gt;')
            return `<a class="wiki-link" data-note-id="${safeId}" href="#">${safeDisplay}</a>`
          }
          const safeDisplay = display.replace(/</g, '&lt;').replace(/>/g, '&gt;')
          return `<span class="wiki-link-broken" title="Notiz nicht gefunden">${safeDisplay}</span>`
        },
      },
    ],
  })

  const result = m.parse(content)
  const html = typeof result === 'string' ? result : ''
  return imageBaseDir ? rewriteImagePaths(html, imageBaseDir) : html
}

/**
 * Render markdown with [[wiki-links]] AND interactive task checkboxes.
 * Checkboxes emit data-note-id + data-line so clicks can toggle them.
 */
export function renderMarkdownWithTasks(content: string, notes: Note[], noteId: string, imageBaseDir?: string): string {
  if (!content.trim()) return ''
  try {

  // Pre-process: track line numbers for each checkbox occurrence
  // We need line indices to map rendered checkboxes back to content lines.
  const lines = content.split('\n')
  // Build a mapping: for each "- [ ]" or "- [x]" line, remember its line index
  // We'll encode the line index in the content before passing to marked,
  // then strip it in the renderer.
  // Strategy: replace "- [ ] text" with "- [ ]TASKLINE{N} text" temporarily
  let lineTagged = lines.map((line, i) => {
    if (/^\s*- \[[ xX]\] /.test(line)) {
      // Insert TASKLINE marker AFTER the "- [ ] " prefix so GFM still recognises the task item
      return line.replace(/^(\s*- \[[ xX]\] )/, `$1TASKLINE${i} `)
    }
    return line
  }).join('\n')

  const m = new Marked({ gfm: true, breaks: true })

  // Wiki-link extension
  const wikiLinkExt = {
    name: 'wikiLink',
    level: 'inline' as const,
    start(src: string) { return src.indexOf('[[') },
    tokenizer(src: string) {
      const match = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(src)
      if (match) {
        return { type: 'wikiLink', raw: match[0], target: match[1].trim(), display: (match[2] || match[1]).trim() }
      }
      return undefined
    },
    renderer(token: Record<string, unknown>) {
      const target = token.target as string
      const display = token.display as string
      const resolved = notes.find(
        n => n.title.toLowerCase() === target.toLowerCase() || n.id === target || n.id === target.toLowerCase()
      )
      if (resolved) {
        const safeId = resolved.id.replace(/"/g, '&quot;')
        const safeDisplay = display.replace(/</g, '&lt;').replace(/>/g, '&gt;')
        return `<a class="wiki-link" data-note-id="${safeId}" href="#">${safeDisplay}</a>`
      }
      const safeDisplay = display.replace(/</g, '&lt;').replace(/>/g, '&gt;')
      return `<span class="wiki-link-broken" title="Notiz nicht gefunden">${safeDisplay}</span>`
    },
  }

  m.use({ extensions: [wikiLinkExt] })

  // Post-process rendered HTML to transform task checkboxes
  let html = m.parse(lineTagged) as string

  // Replace TASKLINE{N} markers in rendered HTML
  // marked renders "- [ ]TASKLINE5 text" as list items containing input[type=checkbox]
  // We need to find these and inject our data attributes
  html = html.replace(
    /<li><input([^>]*)>\s*TASKLINE(\d+)\s*(.*?)<\/li>/gs,
    (_match, inputAttrs, lineStr, rest) => {
      const lineIndex = parseInt(lineStr)
      const safeNoteId = noteId.replace(/"/g, '&quot;')
      const checked = inputAttrs.includes('checked')

      // Parse due date and priority from the rest of the text (strip HTML tags for parsing)
      const plainText = rest.replace(/<[^>]+>/g, '')
      const dueDate = parseDueDate(plainText)
      const priority = parsePriority(plainText)
      const displayText = stripMarkers(plainText).replace(/</g, '&lt;').replace(/>/g, '&gt;')

      const dueDateStatus = getDueDateStatus(dueDate)
      const dueBadge = dueDate
        ? `<span class="due-badge ${dueDateStatus}">${formatDueDate(dueDate)}</span>`
        : ''
      const priorityDot = priority !== 'none'
        ? `<span class="priority-dot priority-${priority}" title="${priority}">●</span>`
        : ''

      return `<li class="task-item${checked ? ' task-done' : ''}" data-task-line="${lineIndex}">` +
        `<input type="checkbox" class="task-checkbox" data-note-id="${safeNoteId}" data-line="${lineIndex}"${checked ? ' checked' : ''}>` +
        `<span class="task-text${checked ? ' task-strikethrough' : ''}">${priorityDot}${displayText}</span>` +
        `${dueBadge}</li>`
    }
  )

    return imageBaseDir ? rewriteImagePaths(html, imageBaseDir) : html
  } catch (err) {
    console.error('renderMarkdownWithTasks failed:', err)
    return renderMarkdownWithLinks(content, notes, imageBaseDir)
  }
}

export function getPreviewText(content: string, maxLength = 200): string {
  return content
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, _t, d) => d || _t)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`{3}[\s\S]*?`{3}/g, '')
    .replace(/`(.+?)`/g, '$1')
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
    .replace(/!\[.*?\]\(.+?\)/g, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .trim()
    .slice(0, maxLength)
}
