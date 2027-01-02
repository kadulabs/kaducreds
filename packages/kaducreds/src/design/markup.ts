import { type Mistake, closest, mistake } from '../data/mistakes.ts'

// The language of a design is HTML with the signs of Mustache: `{{name}}` is a text, what is between `{{#name}}` and `{{/name}}` is
// only there if there is one, or once for each one of a list, and with `{{^name}}`, only if there is none.

export type Piece =
  | { type: 'text'; text: string }
  | { type: 'hole'; name: string; line: number }
  | { type: 'section'; name: string; line: number; isWithout: boolean; pieces: Piece[] }

/** A list is repeated, and each thing of it has its own texts. */
export type Value = string | boolean | readonly Readonly<Record<string, string>>[]
export type Values = (name: string) => Value | undefined

/** Which names exist. */
export interface Names {
  texts: readonly string[]
  /** The ones that can only be asked for, such as a language. */
  sections: readonly string[]
  /** The ones of each thing of a list. */
  inside: Readonly<Record<string, readonly string[]>>
  /** The ones that are not in the lists, because there are too many. */
  isOther(name: string): boolean
}

const SIGN = /\{\{([#^/]?)\s*([^{}]*?)\s*\}\}/g

export function readMarkup(html: string, names: Names): { pieces: Piece[]; mistakes: Mistake[] } {
  const mistakes: Mistake[] = []
  const all: Piece[] = []
  const open: Extract<Piece, { type: 'section' }>[] = []
  const lineAt = linesOf(html)
  const add = (piece: Piece): void => void (open.at(-1)?.pieces ?? all).push(piece)
  const addText = (from: number, to: number): void => {
    const text = html.slice(from, to)
    // Two that close are normal in CSS: `@media print { p { color: black }}`.
    const broken = text.indexOf('{{')
    if (broken >= 0) mistakes.push(mistake('design-hole-broken', { line: lineAt(from + broken) }))
    if (text) add({ type: 'text', text })
  }

  let end = 0
  for (const { 0: sign, 1: kind, 2: name = '', index } of html.matchAll(SIGN)) {
    addText(end, index)
    end = index + sign.length
    const line = lineAt(index)
    if (kind === '/') {
      const section = open.pop()
      if (section?.name === name) continue
      if (section) open.push(section)
      mistakes.push(mistake('design-section-not-open', { line }, { name, open: section?.name }))
      continue
    }
    const own = open.flatMap((section) => names.inside[section.name] ?? [])
    const known = [...own, ...names.texts, ...(kind ? [...names.sections, ...Object.keys(names.inside)] : [])]
    if (!known.includes(name) && !names.isOther(name))
      mistakes.push(
        name === ''
          ? mistake('design-hole-broken', { line })
          : mistake(
              'design-name-unknown',
              { line },
              { name, similar: closest(name, known), names: names.texts },
            ),
      )
    if (!kind) add({ type: 'hole', name, line })
    else {
      const section = { type: 'section' as const, name, line, isWithout: kind === '^', pieces: [] }
      add(section)
      open.push(section)
    }
  }
  addText(end, html.length)
  mistakes.push(...open.map(({ name, line }) => mistake('design-section-open', { line }, { name })))
  return { pieces: all, mistakes }
}

/** The HTML with its texts, and where it asks for one that there is not. What a text says is never read as HTML. */
export function fillMarkup(
  pieces: readonly Piece[],
  values: Values,
): { html: string; empty: { name: string; line: number }[] } {
  const empty: { name: string; line: number }[] = []
  const write = (all: readonly Piece[], get: Values): string =>
    all
      .map((piece) => {
        if (piece.type === 'text') return piece.text
        const value = get(piece.name)
        if (piece.type === 'hole') {
          if (typeof value === 'string' && value !== '') return escape(value)
          empty.push({ name: piece.name, line: piece.line })
          return ''
        }
        const isThere = Array.isArray(value) ? value.length > 0 : Boolean(value)
        if (piece.isWithout) return isThere ? '' : write(piece.pieces, get)
        if (!isThere) return ''
        if (!Array.isArray(value)) return write(piece.pieces, get)
        return value
          .map((one: Readonly<Record<string, string>>) =>
            write(piece.pieces, (name) => one[name] ?? get(name)),
          )
          .join('')
      })
      .join('')
  return { html: write(pieces, values), empty }
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
const escape = (text: string): string => text.replaceAll(/[&<>"']/g, (sign) => ENTITIES[sign]!)

/** In which line each place of a text is, starting with 1. */
export function linesOf(text: string): (index: number) => number {
  const ends = Array.from(text.matchAll(/\n/g), ({ index }) => index)
  return (index) => 1 + ends.filter((end) => end < index).length
}
