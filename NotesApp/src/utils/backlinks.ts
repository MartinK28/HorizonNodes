import { Note } from '../types'

const WIKI_LINK_RE = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g

/** Extract all [[Target]] / [[Target|Display]] link targets from content */
export function extractWikiLinks(content: string): string[] {
  const targets: string[] = []
  let match: RegExpExecArray | null
  const re = new RegExp(WIKI_LINK_RE.source, 'g')
  while ((match = re.exec(content)) !== null) {
    targets.push(match[1].trim())
  }
  return targets
}

/** Resolve a wiki-link target (by title or id) from all notes */
export function resolveWikiLink(target: string, allNotes: Note[]): Note | undefined {
  const lower = target.toLowerCase()
  return allNotes.find(
    n => n.title.toLowerCase() === lower || n.id === target || n.id === lower
  )
}

/**
 * Build a backlink index: for each note ID, which notes link TO it.
 * Only considers active (non-trashed, non-archived) notes as sources.
 */
export function buildBacklinkIndex(notes: Note[]): Map<string, Note[]> {
  const index = new Map<string, Note[]>()

  for (const source of notes) {
    if (source.trashed || source.archived) continue
    const targets = extractWikiLinks(source.content)
    for (const target of targets) {
      const resolved = resolveWikiLink(target, notes)
      if (!resolved || resolved.id === source.id) continue
      const existing = index.get(resolved.id) ?? []
      if (!existing.find(n => n.id === source.id)) {
        index.set(resolved.id, [...existing, source])
      }
    }
  }

  return index
}

/** Escape special regex characters in a string */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Find note titles that appear as plain text in content but are NOT
 * already linked via [[...]]. Returns notes sorted longest title first
 * (to avoid substring false positives).
 */
export function findUnlinkedMentions(
  content: string,
  currentNoteId: string,
  allNotes: Note[]
): Note[] {
  const alreadyLinked = new Set(
    extractWikiLinks(content).map(t => t.toLowerCase())
  )

  // Candidates: active notes with a non-empty title, not the current note
  const candidates = allNotes
    .filter(n => !n.trashed && !n.archived && n.id !== currentNoteId && n.title.trim())
    .sort((a, b) => b.title.length - a.title.length) // longest first

  const found: Note[] = []
  const contentWithoutLinks = content.replace(/\[\[[^\]]*\]\]/g, ' ')

  for (const candidate of candidates) {
    const title = candidate.title.trim()
    if (alreadyLinked.has(title.toLowerCase())) continue

    // Word-boundary match, case-insensitive
    const re = new RegExp(`(?<![\\w\\[])${escapeRegex(title)}(?![\\w\\]])`, 'i')
    if (re.test(contentWithoutLinks)) {
      found.push(candidate)
      alreadyLinked.add(title.toLowerCase()) // prevent double-reporting
    }
  }

  return found
}
