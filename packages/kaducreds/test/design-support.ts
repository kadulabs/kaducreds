import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { type Canvas, createCanvas, loadImage } from '@napi-rs/canvas'
import { afterAll } from 'vitest'
import type { Mistake } from '../src/data/mistakes.ts'
import { type LaidPage, openDesign } from '../src/design/design.ts'
import { contentOf } from '../src/diploma/content.ts'
import type { DiplomaContent } from '../src/diploma/diploma.ts'
import type { KaducredsError } from '../src/errors.ts'
import type { Institution } from '../src/institution.ts'
import { buildCredentials } from '../src/issue/build-credential.ts'
import type { Language } from '../src/languages.ts'
import { describeMistake } from '../src/messages.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import { gradesText, programmeText } from './programme-support.ts'
import { expectError } from './support.ts'

export const university: Institution = {
  name: { es: 'Universidad de Ejemplo', en: 'Example University' },
  taxId: 'Q0000000J',
  country: 'ES',
  address: 'Plaza Mayor, 1, 28000 Madrid',
  website: 'https://example.org',
  color: '#14532d',
}
export const programme = readProgramme(programmeText)
export const records = readGrades(gradesText, programme)
export const now = new Date('2026-07-05T10:00:00Z')
const credentials = new Map(
  buildCredentials(records[1]!, { institution: university, programme, now }).map(({ code, credential }) => [
    code,
    credential,
  ]),
)
export const diplomaOf = (code: string, language: Language = 'es', institution: Partial<Institution> = {}) =>
  contentOf(credentials.get(code)!, language, { ...university, ...institution })
export const microcredential = diplomaOf('COM-1')

// ---- a design for each test

const root = await mkdtemp(join(tmpdir(), 'kaducreds-design-'))
afterAll(() => rm(root, { recursive: true }))
let count = 0

/** In a directory of its own, with its files. */
export async function write(
  html: string,
  files: Readonly<Record<string, string | Uint8Array>> = {},
): Promise<string> {
  const file = join(root, String(++count), 'diploma.html')
  await mkdir(dirname(file))
  await writeFile(file, html)
  for (const [name, content] of Object.entries(files)) await writeFile(join(dirname(file), name), content)
  return file
}
export const lay = async (
  html: string,
  content: DiplomaContent = microcredential,
  files?: Readonly<Record<string, string | Uint8Array>>,
): Promise<LaidPage> => (await openDesign(await write(html, files))).lay(content)

/** What can be read, one line after the other. */
export const textOf = ({ texts }: LaidPage): string => texts.map(({ text }) => text.trim()).join(' ')
export const said = (mistakes: readonly Mistake[]): string[] => mistakes.map(describeMistake)
export async function wrongIn(html: string): Promise<string[]> {
  const error = (await expectError(
    openDesign(await write(html)),
    'design-wrong',
  )) as KaducredsError<'design-wrong'>
  return said(error.details.mistakes)
}

async function paint(image: Uint8Array): Promise<Canvas> {
  const picture = await loadImage(image)
  const canvas = createCanvas(picture.width, picture.height)
  canvas.getContext('2d').drawImage(picture, 0, 0)
  return canvas
}
/** The colour of a point, that is given as a part of the width and of the height. */
export async function colourAt(image: Uint8Array, x: number, y: number): Promise<number[]> {
  const canvas = await paint(image)
  const { data } = canvas
    .getContext('2d')
    .getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1)
  return Array.from(data.slice(0, 3))
}
export const isPng = (image: Uint8Array): boolean => image[1] === 0x50

/** All the points are different: no palette is enough for it. */
export function photograph(): Promise<Uint8Array> {
  const canvas = createCanvas(600, 424)
  const context = canvas.getContext('2d')
  const gradient = context.createLinearGradient(0, 0, 600, 424)
  for (const [place, colour] of [
    [0, '#003366'],
    [0.3, '#ff8800'],
    [0.6, '#22aa55'],
    [1, '#eeddff'],
  ] as const)
    gradient.addColorStop(place, colour)
  context.fillStyle = gradient
  context.fillRect(0, 0, 600, 424)
  return canvas.encode('jpeg', 95)
}
