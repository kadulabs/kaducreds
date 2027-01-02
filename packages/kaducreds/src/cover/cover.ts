import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ImageData, createCanvas } from '@napi-rs/canvas'
import { type MeasuredNode, type PreparedSource, Renderer, type TakumiWarning } from '@takumi-rs/core'
import { type Mistake, mistake } from '../data/mistakes.ts'
import type { DiplomaContent } from '../diploma/diploma.ts'
import { encodeFaithfulPng } from '../diploma/png.ts'
import { JPEG_QUALITY } from '../diploma/render.ts'
import { PAGE } from '../diploma/sheet.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { type PlacedText, reviewPlaces, textsOf } from './places.ts'
import { type Piece, fillMarkup, linesOf, readMarkup } from './markup.ts'
import { LOGO, names, valueOf } from './values.ts'

// The cover of a credential, that is the first page of its diploma, as the university has designed it: HTML and CSS, without programs, and with the files of its own
// directory and nothing else.

/** The first page for somebody, already arranged. */
export interface LaidCover {
  width: number
  height: number
  /** What would spoil the diploma. With any of them, it must not be used. */
  mistakes: Mistake[]
  /** What the cover says and has no effect. It can be on purpose. */
  notes: Mistake[]
  /** Where each text is, so that it can be selected in a PDF. */
  texts: PlacedText[]
  /** A PNG or a JPEG. With a `scale` of 2, each point is four. */
  draw(scale?: number): Promise<Uint8Array>
}

export interface Cover {
  file: string
  lay(content: DiplomaContent): Promise<LaidCover>
}

/** The ones of the other pages, with the names that they have for everybody. Who does not choose any has these ones. */
const FONTS = [
  { file: 'IbarraRealNova-SemiBold.ttf', name: 'Ibarra Real Nova', weight: 600, generic: 'serif' },
  { file: 'IbarraRealNova-Bold.ttf', name: 'Ibarra Real Nova', weight: 700, generic: 'serif' },
  {
    file: 'IbarraRealNova-Italic.ttf',
    name: 'Ibarra Real Nova',
    weight: 400,
    style: 'italic',
    generic: 'serif',
  },
  { file: 'PublicSans-Regular.ttf', name: 'Public Sans', weight: 400, generic: 'sans-serif' },
  { file: 'PublicSans-SemiBold.ttf', name: 'Public Sans', weight: 600, generic: 'sans-serif' },
] as const

/** A point of CSS is the 96th part of an inch. */
const CSS_WIDTH = (297 / 25.4) * 96
const DENSITY = PAGE.width / CSS_WIDTH

/**
 * As in a browser when it prints: the page is all of the paper. Without the first tag, the library would read only a fragment, and it
 * would ignore what is said of `<body>`.
 */
const BEFORE =
  '<!doctype html><style>html, body { height: 100% } body { margin: 0; box-sizing: border-box }</style>'

const LANDSCAPE = /^(a4\s+landscape|landscape(\s+a4)?|297mm\s+210mm)$/i
const PORTRAIT = /^(a4(\s+portrait)?|portrait(\s+a4)?|210mm\s+297mm)$/i
/** What a browser would read, and here is not. */
const NOT_READ = /<(script|link|iframe|object|embed)\b|@(import)\b/gi

/** Read a cover, or say everything that is wrong in it: an error `cover-wrong`, with its `mistakes`. */
export async function openCover(file: string): Promise<Cover> {
  let source: string
  try {
    source = await readFile(file, 'utf8')
  } catch (error) {
    throw new KaducredsError('cover-not-readable', { file, reason: reasonOf(error) })
  }
  // What is in a comment is for people. The lines are still the same ones.
  const html = source
    .replaceAll(/<!--.*?-->/gs, blank)
    .replaceAll(/<style\b.*?<\/style>/gis, (style) => style.replaceAll(/\/\*.*?\*\//gs, blank))
  const lineAt = linesOf(html)
  const { pieces, mistakes } = readMarkup(html, names)
  for (const { 1: tag, 2: rule, index } of html.matchAll(NOT_READ)) {
    const what = tag ? `<${tag.toLowerCase()}>` : `@${rule}`
    mistakes.push(mistake('cover-not-read', { line: lineAt(index) }, { what }))
  }
  const size = /@page\b[^{]*\{[^}]*?\bsize\s*:\s*([^;}]+)/i.exec(html)
  const written = size?.[1]?.trim() ?? 'A4 landscape'
  const isPortrait = PORTRAIT.test(written)
  if (!isPortrait && !LANDSCAPE.test(written))
    mistakes.push(mistake('cover-page-wrong', { line: lineAt(size!.index) }, { value: written }))
  if (mistakes.length > 0)
    throw new KaducredsError('cover-wrong', {
      file,
      mistakes: mistakes.toSorted((one, other) => one.line! - other.line!),
    })

  const renderer = new Renderer()
  for (const { file: font, ...details } of FONTS) {
    const path = fileURLToPath(new URL(`../../resources/fonts/${font}`, import.meta.url))
    await renderer.registerFont({ ...details, data: await readFile(path) })
  }
  const { width, height } = isPortrait ? { width: PAGE.height, height: PAGE.width } : PAGE
  return { file, lay: (content) => lay(content, { file, html, pieces, renderer, width, height }) }
}

const blank = (text: string): string => text.replaceAll(/[^\n]/g, '')

interface Opened {
  file: string
  html: string
  pieces: readonly Piece[]
  renderer: Renderer
  width: number
  height: number
}

type WhyNot = 'missing' | 'outside' | 'remote' | 'unreadable'

async function lay(content: DiplomaContent, opened: Opened): Promise<LaidCover> {
  const { file, html: source, pieces, renderer, width, height } = opened
  const { html, empty } = fillMarkup(pieces, (name) => valueOf(content, name))
  const lineAt = linesOf(source)
  const lineOf = (text: string | RegExp): { line?: number } => {
    const index = typeof text === 'string' ? source.indexOf(text) : source.search(text)
    return index < 0 ? {} : { line: lineAt(index) }
  }

  const [asked, failed] = [new Set<string>(), new Map<string, WhyNot>()]
  const load = async (input: string | URL | Request): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input)
    asked.add(url)
    if (url === LOGO) return new Response(Buffer.from(content.institution.logo!.image))
    const found = await readOwn(dirname(file), url)
    if (typeof found !== 'string') return new Response(new Uint8Array(found))
    failed.set(url, found)
    return new Response(null, { status: 404 })
  }
  const warnings: TakumiWarning[] = []
  const onWarning = (warning: TakumiWarning): void => void warnings.push(warning)
  const prepare = (scale: number): Promise<PreparedSource> =>
    renderer.prepare(BEFORE + html, {
      width: width * scale,
      height: height * scale,
      devicePixelRatio: DENSITY * scale,
      lang: content.language,
      images: { fetch: load, throwOnError: false },
      onWarning,
    })
  const prepared = await prepare(1)
  const texts = textsOf((await renderer.measure(prepared, { onWarning })) as MeasuredNode)
  const paint = async (own: PreparedSource): Promise<Uint8ClampedArray> =>
    onPaper(await renderer.render(own, { format: 'raw', onWarning }))
  const pixels = await paint(prepared)

  const mistakes = [
    ...empty.map(({ name, line }) => mistake('cover-value-empty', { line }, { name })),
    ...[...failed].map(([url, why]) => mistake('cover-file-wrong', lineOf(url), { file: url, why })),
    ...reviewPlaces(texts, { width, height }, (text) => nameOf(text, pieces, content)),
  ]
  const notes: Mistake[] = []
  for (const { code, message } of warnings) {
    const [, quoted = message] = /["`](.+?)["`]/s.exec(message) ?? []
    if (code === 'missing-glyph') mistakes.push(mistake('cover-letters-missing', {}, { letters: quoted }))
    else if (code === 'image-decode-failed') {
      const url = [...asked].filter((one) => message.includes(one)).toSorted(longestFirst)[0] ?? quoted
      const image = url === LOGO ? '{{logo}}' : url
      mistakes.push(mistake('cover-file-wrong', lineOf(image), { file: image, why: 'unreadable' }))
    } else if (code === 'unresolved-font-family')
      notes.push(mistake('cover-font-missing', lineOf(quoted), { name: quoted }))
    else if (code === 'unsupported-css' || code === 'invalid-css')
      notes.push(mistake('cover-css-ignored', lineOf(declarationOf(quoted)), { name: quoted }))
  }
  return {
    width,
    height,
    mistakes: arranged(mistakes),
    notes: arranged(notes),
    texts,
    async draw(scale = 1) {
      const own = scale === 1 ? pixels : await paint(await prepare(scale))
      return (
        encodeFaithfulPng(own, width * scale, height * scale) ??
        encodeJpeg(own, width * scale, height * scale)
      )
    },
  }
}

/** `colr`, or `width: 10mn`, as it can be written in a stylesheet. */
const declarationOf = (text: string): RegExp => {
  const [property, ...value] = text.split(':')
  const words = value.join(':').trim().split(/\s+/).map(RegExp.escape)
  return new RegExp(`(?<![\\w-])${RegExp.escape(property!)}\\s*:\\s*${words.join('\\s+')}`)
}

/** Where the cover paints nothing it is transparent, and the paper is white. */
function onPaper(pixels: Uint8Array): Uint8ClampedArray {
  const result = new Uint8ClampedArray(pixels)
  for (let at = 3; at < result.length; at += 4) {
    const alpha = result[at]! / 255
    if (alpha === 1) continue
    for (let channel = at - 3; channel < at; channel++)
      result[channel] = result[channel]! * alpha + 255 * (1 - alpha)
    result[at] = 255
  }
  return result
}

function encodeJpeg(pixels: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  const canvas = createCanvas(width, height)
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
  return canvas.encode('jpeg', JPEG_QUALITY)
}

/** A file of the directory of the cover, or why not. */
async function readOwn(directory: string, url: string): Promise<Uint8Array | WhyNot> {
  if (/^(https?:)?\/\//i.test(url)) return 'remote'
  let path: string
  try {
    path = decodeURIComponent(url.replace(/[?#].*$/s, ''))
  } catch {
    return 'missing'
  }
  const inside = relative(directory, join(directory, path))
  if (isAbsolute(path) || /^[a-z][\w+.-]*:/i.test(path) || inside.startsWith('..')) return 'outside'
  try {
    return await readFile(join(directory, path))
  } catch {
    return 'missing'
  }
}

const clean = (text: string): string => text.replaceAll(/\s+/g, ' ').trim().toLowerCase()

/** `es` is inside almost any text. */
const NOT_TEXTS = new Set(['language', 'color', 'secondaryColor', 'logo'])

/** Which text it is, for who corrects the cover: the name of its data, or itself, but only if it is written in the cover. */
function nameOf(text: string, pieces: readonly Piece[], content: DiplomaContent): string {
  const all = partsOf(pieces)
  const line = clean(text)
  const holes = all.flatMap((piece) => (piece.type === 'hole' ? piece.name : []))
  // The ones of a list do not have a name of their own in the cover.
  const asked = new Set(
    holes.includes('value') ? [...holes, ...content.facts.flatMap(({ name }) => name ?? [])] : holes,
  )
  const texts = [...asked].flatMap((name) => {
    const value = valueOf(content, name)
    return typeof value === 'string' && !NOT_TEXTS.has(name) ? { name, value: clean(value) } : []
  })
  // The name of the university is in the notice: a line of it is of the notice, and not of the name.
  const parts = texts.filter(({ value }) => value.includes(line))
  const found = parts.length > 0 ? parts : texts.filter(({ value }) => value !== '' && line.includes(value))
  if (found.length > 0) return found.map(({ name }) => `{{${name}}}`).join(', ')
  const own = [
    ...all.flatMap((piece) => (piece.type === 'text' ? piece.text : [])),
    ...content.facts.map(({ label }) => label),
  ]
  // Cut with three dots, for example, it could be the name of somebody.
  return own.some((one) => clean(one).includes(line)) ? `«${text.trim()}»` : 'un texto'
}

const partsOf = (pieces: readonly Piece[]): Exclude<Piece, { type: 'section' }>[] =>
  pieces.flatMap((piece) => (piece.type === 'section' ? partsOf(piece.pieces) : [piece]))

const longestFirst = (one: string, other: string): number => other.length - one.length

/** In the order of the lines, and at the end, what is in none. */
const arranged = (all: readonly Mistake[]): Mistake[] =>
  [...new Map(all.map((one) => [JSON.stringify(one), one])).values()].toSorted(
    (one, other) => (one.line ?? Infinity) - (other.line ?? Infinity) || 0,
  )
