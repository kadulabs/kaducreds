import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { afterAll, expect, test } from 'vitest'
import { openTerminal } from './command.ts'

// How a diploma is going to be, as who designs its cover sees it each time that they change something.

const { run: kaducreds, at, close } = await openTerminal()
afterAll(close)
await cp(new URL('../../../examples', import.meta.url), at('.'), { recursive: true })
await mkdir(at('cover'))
await writeFile(at('cover/cover.html'), '<p style="font-size:60px;white-space:nowrap">{{student}}</p>')
const config = JSON.parse(await readFile(at('kaducreds.json'), 'utf8'))
const withCover = { institution: { ...config.institution, cover: 'cover/cover.html' } }
await writeFile(at('own.json'), JSON.stringify(withCover))
await writeFile(at('empty.json'), '{}')
const isPdf = async (file: string): Promise<boolean> =>
  (await readFile(at(file))).subarray(0, 5).toString() === '%PDF-'

test('While it is being designed', async () => {
  const first = await kaducreds('preview', 'microcredential.json', '--config', 'own.json')
  expect([first.code, first.error]).toEqual([1, ''])
  expect(first.out).toMatch(
    /^✘ .*cover\/cover\.html: hay un error\n {2}- Página 2, página 4: \{\{student}} no cabe/,
  )
  expect(first.out).toContain('Cómo queda está en diploma-preview.pdf: 4 portadas')
  expect(await isPdf('diploma-preview.pdf')).toBe(true)
  const { mtimeMs } = await stat(at('diploma-preview.pdf'))

  // It is corrected, and the same command writes over it.
  await writeFile(at('cover/cover.html'), '<p style="colr:red">{{student}}</p>')
  const second = await kaducreds('preview', 'microcredential.json', '--config', 'own.json')
  expect([second.code, second.error]).toEqual([0, ''])
  expect(second.out).toMatch(/^· Línea 1: «colr» no tiene efecto.*\n✔ diploma-preview\.pdf: 4 portadas/)
  expect((await stat(at('diploma-preview.pdf'))).mtimeMs).toBeGreaterThan(mtimeMs)
})

test.concurrent('Another cover, without changing the configuration', async () => {
  await writeFile(at('other.html'), '<p>{{grade}}</p>')
  for (const settings of ['own.json', 'empty.json']) {
    const args = ['--config', settings, '--cover', 'other.html', '--output', `${settings}.pdf`]
    const { code, out } = await kaducreds('preview', 'own-credential.jsonld', ...args)
    expect([code, out]).toEqual([
      1,
      expect.stringMatching(/^✘ other\.html: .*\n {2}- Línea 1: «\{\{grade}}» está vacío/),
    ])
  }
})

test.concurrent('Nothing that is not a preview is lost', async () => {
  const grades = await readFile(at('grades.csv'), 'utf8')
  const { code, error } = await kaducreds('preview', 'microcredential.json', '--output', 'grades.csv')
  expect([code, error]).toEqual([
    2,
    expect.stringContaining('grades.csv ya existe, y no es una vista previa'),
  ])
  expect(await readFile(at('grades.csv'), 'utf8')).toBe(grades)

  // Nor the diploma of somebody, that is also a PDF.
  await kaducreds('prepare', 'own-credential.jsonld', '--output', 'made')
  const diploma = await readFile(at('made/own-credential.pdf'))
  const again = await kaducreds('preview', 'own-credential.jsonld', '--output', 'made/own-credential.pdf')
  expect(again.code).toBe(2)
  expect((await readFile(at('made/own-credential.pdf'))).equals(diploma)).toBe(true)
})

test.concurrent('Of a credential and of a template, also without any configuration', async () => {
  for (const file of ['own-credential.jsonld', 'attendance.jsonld']) {
    const { code, out } = await kaducreds(
      'preview',
      file,
      '--config',
      'empty.json',
      '--output',
      `${file}.pdf`,
    )
    expect([code, out]).toEqual([
      0,
      `✔ ${file}.pdf: 2 portadas, con un nombre corriente y con uno muy largo, y detrás las demás páginas.\n`,
    ])
    expect(await isPdf(`${file}.pdf`)).toBe(true)
  }
})

test.concurrent('What it needs, if it is not there', async () => {
  expect((await kaducreds('preview')).code).toBe(2)
  expect((await kaducreds('preview', 'grades.csv')).code).toBe(2)
  const without = await kaducreds('preview', 'microcredential.json', '--config', 'empty.json')
  expect([without.code, without.error]).toEqual([2, expect.stringContaining('institution')])
  await writeFile(
    at('none.json'),
    JSON.stringify({ institution: { ...config.institution, cover: 'none.html' } }),
  )
  const missing = await kaducreds(
    'preview',
    'microcredential.json',
    '--config',
    'none.json',
    '--output',
    'none.pdf',
  )
  expect([missing.code, missing.error]).toEqual([2, expect.stringContaining('No se puede leer la portada')])
})
