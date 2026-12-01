// Adapted from anomalyco/opencode packages/util/src/patch.ts at
// ec1c269ff43bee3a793bd156689318eb08d0a9d1 (MIT, Copyright 2025 opencode).
// Effect Result/Schema errors are replaced with native errors; see UPSTREAM.md.
export interface Chunk { oldLines: string[]; newLines: string[]; context?: string; eof?: boolean }
export type Hunk = { type: 'add'; path: string; content: string } | { type: 'delete'; path: string } |
  { type: 'update'; path: string; move?: string; chunks: Chunk[] }
const boundary = (line: string) => /^\*\*\* (?:Add File: |Delete File: |Update File: |End Patch$)/.test(line)

export function parsePatch(text: string): Hunk[] {
  const lines = text.trim().split('\n').map(line => line.replace(/\r$/, ''))
  if (lines[0] !== '*** Begin Patch' || lines.at(-1) !== '*** End Patch') throw new Error('Patch must begin with *** Begin Patch and end with *** End Patch.')
  const hunks: Hunk[] = []
  let index = 1
  while (index < lines.length - 1) {
    const header = lines[index++]!
    const match = header.match(/^\*\*\* (Add|Delete|Update) File: (.+)$/)
    if (!match) throw new Error(`Invalid patch header at line ${index}: ${header}`)
    const path = match[2]!.trim()
    if (!path) throw new Error('Patch path must not be empty.')
    if (match[1] === 'Delete') { hunks.push({ type: 'delete', path }); continue }
    if (match[1] === 'Add') {
      let content = ''
      while (index < lines.length - 1 && !boundary(lines[index]!)) {
        const line = lines[index++]!
        if (!line.startsWith('+')) throw new Error(`Expected + in Add File at line ${index}.`)
        content += `${line.slice(1)}\n`
      }
      hunks.push({ type: 'add', path, content })
      continue
    }
    let move: string | undefined
    if (lines[index]?.startsWith('*** Move to:')) {
      move = lines[index++]!.slice('*** Move to:'.length).trim()
      if (!move) throw new Error('Move destination must not be empty.')
    }
    const chunks: Chunk[] = []
    while (index < lines.length - 1 && !boundary(lines[index]!)) {
      const line = lines[index++]!
      if (line === '@@' || line.startsWith('@@ ')) {
        chunks.push({ oldLines: [], newLines: [], context: line.slice(3) || undefined })
        continue
      }
      if (line === '*** End of File') {
        if (!chunks.length) throw new Error('End of File requires an update chunk.')
        chunks.at(-1)!.eof = true
        continue
      }
      if (!chunks.length) chunks.push({ oldLines: [], newLines: [] })
      const chunk = chunks.at(-1)!
      if (chunk.eof && !line.trim()) continue
      if (chunk.eof) throw new Error('Expected @@ after End of File.')
      if (line === '' || line.startsWith(' ')) {
        chunk.oldLines.push(line.slice(1)); chunk.newLines.push(line.slice(1))
      } else if (line.startsWith('-')) chunk.oldLines.push(line.slice(1))
      else if (line.startsWith('+')) chunk.newLines.push(line.slice(1))
      else throw new Error(`Invalid update line ${index}: ${line}`)
    }
    if (!chunks.length || chunks.some(chunk => !chunk.oldLines.length && !chunk.newLines.length)) throw new Error(`Empty update for ${path}.`)
    hunks.push({ type: 'update', path, move, chunks })
  }
  if (!hunks.length) throw new Error('Patch contains no file operations.')
  return hunks
}

const normalize = (value: string) => value.trim().replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"').replace(/[‐‑‒–—―−]/g, '-').replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, ' ')
function seek(lines: string[], pattern: string[], start: number, eof = false): number {
  if (!pattern.length) return -1
  const comparisons = [(s: string) => s, (s: string) => s.trimEnd(), (s: string) => s.trim(), normalize]
  const end = lines.length - pattern.length
  const first = eof ? end : start
  if (first < start) return -1
  for (const compare of comparisons) {
    for (let offset = first; offset <= end; offset++) {
      if (pattern.every((line, i) => compare(line) === compare(lines[offset + i]!))) return offset
    }
  }
  return -1
}

export function derive(original: string, chunks: Chunk[], path: string): string {
  const bom = original.startsWith('\ufeff')
  const source = bom ? original.slice(1) : original
  const lines = source.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const replacements: { start: number; remove: number; insert: string[] }[] = []
  let index = 0
  for (const chunk of chunks) {
    if (chunk.context) {
      const context = seek(lines, [chunk.context], index)
      if (context === -1) throw new Error(`Context not found in ${path}: ${chunk.context}`)
      index = context + 1
    }
    if (!chunk.oldLines.length) { replacements.push({ start: lines.length, remove: 0, insert: chunk.newLines }); continue }
    let old = chunk.oldLines, next = chunk.newLines
    let found = seek(lines, old, index, chunk.eof)
    if (found === -1 && old.at(-1) === '') {
      old = old.slice(0, -1)
      if (next.at(-1) === '') next = next.slice(0, -1)
      found = seek(lines, old, index, chunk.eof)
    }
    if (found === -1) throw new Error(`Expected lines not found in ${path}:\n${chunk.oldLines.join('\n')}`)
    replacements.push({ start: found, remove: old.length, insert: next })
    index = found + old.length
  }
  for (const replacement of replacements.sort((a, b) => a.start - b.start).reverse()) lines.splice(replacement.start, replacement.remove, ...replacement.insert)
  if (lines.at(-1) !== '') lines.push('')
  return `${bom ? '\ufeff' : ''}${lines.join('\n')}`
}
