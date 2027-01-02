import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { openCover } from '../src/cover/cover.ts'
import { LONG_NAME, previewDiplomas } from '../src/cover/preview.ts'
import { diplomaOf } from './cover-support.ts'

// The covers of examples/covers: with any text, any logo and any credential, nothing is cut or covered.

describe('The covers of the examples', async () => {
  const folder = new URL('../../../examples/covers/', import.meta.url)
  const names = (await readdir(folder, { withFileTypes: true })).filter((one) => one.isDirectory())
  const title = 'Diseño, desarrollo y evaluación de programas de divulgación para públicos no especializados'

  const ofExamples = (name: string) => readFile(new URL(`../${name}`, folder))
  const image = await ofExamples('logo.svg')

  test.for(names.map(({ name }) => name))('%s', async (name) => {
    const file = fileURLToPath(new URL(`${name}/cover.html`, folder))
    const cover = await openCover(file)
    const until = { name: 'until' as const, label: 'Vale hasta', value: '20 de noviembre de 2030' }
    for (const logo of [undefined, { image, forDark: false }, { image, forDark: true }])
      for (const [code, language] of [
        ['COM-1', 'es'],
        ['COM-3', 'en'],
        ['COM', 'es'],
      ] as const) {
        const content = diplomaOf(code, language, { ...(logo && { logo }) })
        const long = { ...content, title, student: LONG_NAME }
        for (const changed of [content, long, { ...long, facts: [...content.facts, until] }]) {
          const { mistakes, notes } = await cover.lay(changed)
          expect([...mistakes, ...notes], code).toEqual([])
        }
      }
    for (const own of ['own-credential.jsonld', 'attendance.jsonld']) {
      const credential = (await ofExamples(own)).toString()
      const { mistakes, notes } = await previewDiplomas({ credential }, { institution: { cover: file } })
      expect([...mistakes, ...notes]).toEqual([])
    }
  })
})
