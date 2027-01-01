import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { mistakesOf, programmeText } from '../../packages/kaducreds/test/programme-support.ts'
import { wordExample, wordTemplate } from '../../packages/kaducreds/test/word-support.ts'
import { readProgrammeFromWord } from '../../packages/kaducreds/src/index.ts'
import { buildImage, runImage } from './docker.ts'

// The Word documents, opened and saved again by a program that is not ours.

let directory: string
let image: string

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-word-'))
  image = await buildImage('word')
  await writeFile(join(directory, 'programme.docx'), wordExample)
  await writeFile(join(directory, 'template.docx'), wordTemplate)
})
afterAll(() => rm(directory, { recursive: true }))

/** Save a document in some formats, one after the other, and get the last one. */
async function savedAs(name: string, ...formats: string[]): Promise<Buffer> {
  const steps = formats.map((format, index) => {
    const from = index === 0 ? `${name}.docx` : `/tmp/${index - 1}/${name}.${formats[index - 1]}`
    return `soffice --headless --convert-to ${format} --outdir /tmp/${index} ${from} >&2`
  })
  const last = `base64 /tmp/${formats.length - 1}/${name}.${formats.at(-1)}`
  return Buffer.from(
    await runImage(image, ['sh', '-c', [...steps, last].join(' && ')], { directory }),
    'base64',
  )
}

test.concurrent.for([[['docx']], [['odt', 'docx']]])(
  'the data are the same, saved as %j',
  async ([formats]) => {
    const saved = await savedAs('programme', ...formats!)
    const { programme, ignored } = readProgrammeFromWord(saved)
    const { $schema: _, ...example } = JSON.parse(programmeText)
    expect(programme).toEqual(example)
    expect(ignored).toEqual([])
    expect(saved.equals(wordExample)).toBe(false)
  },
)

test.concurrent('the template is still empty', async () => {
  const saved = await savedAs('template', 'docx')
  expect(mistakesOf(() => readProgrammeFromWord(saved))).toEqual(
    mistakesOf(() => readProgrammeFromWord(wordTemplate)),
  )
})
