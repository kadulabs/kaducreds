import type { JsonHint } from '../mistake-messages.ts'

/** Where each value of a JSON file is. The keys are JSON pointers: `/pages/0/title`. */
export interface Places {
  lines: ReadonlyMap<string, number>
  /** The names that are twice in the same object. `JSON.parse` keeps the last one and says nothing. */
  repeated: readonly { pointer: string; line: number }[]
}

/** Where a file stops being JSON, and what is probably wrong. `JSON.parse` does not always say the place. */
export class JsonError extends Error {
  readonly line: number
  readonly hint: JsonHint
  constructor(line: number, hint: JsonHint) {
    super(hint)
    this.line = line
    this.hint = hint
  }
}

interface Token {
  text: string
  line: number
}

const TOKEN = /"(?:[^"\\]|\\.)*"|[{}[\],:"]|[^\s{}[\],:"]+/g

export function placesOf(text: string): Places {
  const lines = new Map<string, number>()
  const repeated: { pointer: string; line: number }[] = []
  const tokens = tokensOf(text)
  let next = 0

  const peek = (): Token => {
    const token = tokens[next]
    if (!token) throw new JsonError(tokens.at(-1)?.line ?? 1, 'unfinished')
    return token
  }
  const readName = (): string => {
    const token = peek()
    if (!token.text.startsWith('"')) throw new JsonError(token.line, 'quotes')
    const name = String(simpleValue(token))
    next++
    if (peek().text !== ':') throw new JsonError(token.line, 'colon')
    next++
    return name
  }
  const read = (pointer: string): void => {
    const start = peek()
    next++
    if (start.text !== '{' && start.text !== '[') return void simpleValue(start)
    const end = start.text === '{' ? '}' : ']'
    for (let index = 0; peek().text !== end; index++) {
      if (index > 0) {
        // The comma is missing in what is before, and not where it is found.
        if (peek().text !== ',') throw new JsonError(tokens[next - 1]!.line, 'missing-comma')
        next++
        if (peek().text === end) throw new JsonError(tokens[next - 1]!.line, 'extra-comma')
      }
      const { line } = peek()
      const inside = `${pointer}/${escapePointer(start.text === '{' ? readName() : `${index}`)}`
      if (lines.has(inside)) repeated.push({ pointer: inside, line })
      lines.set(inside, line)
      read(inside)
    }
    next++
  }
  lines.set('', peek().line)
  read('')
  if (next < tokens.length) throw new JsonError(peek().line, 'more-than-one')
  return { lines, repeated }
}

function simpleValue({ text, line }: Token): unknown {
  try {
    return JSON.parse(text)
  } catch {
    if (text === ',' || text === ']' || text === '}') throw new JsonError(line, 'extra-comma')
    throw new JsonError(line, text.startsWith('"') ? 'broken-text' : 'quotes')
  }
}

function tokensOf(text: string): Token[] {
  let line = 1
  let position = 0
  return Array.from(text.matchAll(TOKEN), ({ 0: token, index }) => {
    for (; position < index; position++) if (text[position] === '\n') line++
    return { text: token, line }
  })
}

export const escapePointer = (name: string): string => name.replaceAll('~', '~0').replaceAll('/', '~1')

/** `/pages/0/title` → `pages[0].title` */
export const readablePath = (pointer: string): string =>
  pointer
    .replaceAll(/\/(\d+)(?=\/|$)/g, '[$1]')
    .replaceAll('/', '.')
    .replace(/^\./, '')
