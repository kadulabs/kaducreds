import { copyFile, readdir, writeFile } from 'node:fs/promises'
import { afterAll, describe, expect, test } from 'vitest'
import { openTerminal } from './command.ts'
import { programmeText, programmeWith, replaced } from './programme-support.ts'
import { wordExample } from './word-support.ts'

const examples = new URL('../../../examples/', import.meta.url)
const withWrongName = replaced(programmeText, '"editar vídeos"', '"editar audios"')
const withoutEsco = programmeWith((programme) => {
  delete programme.occupations
  for (const outcome of programme.learningOutcomes) delete outcome.esco
})

async function terminalWithFiles(options?: Parameters<typeof openTerminal>[0]) {
  const terminal = await openTerminal(options)
  afterAll(terminal.close)
  await writeFile(terminal.at('titulo.docx'), wordExample)
  await writeFile(terminal.at('titulo.json'), programmeText)
  await writeFile(terminal.at('wrong.json'), withWrongName)
  await writeFile(terminal.at('sin-esco.json'), withoutEsco)
  await writeFile(terminal.at('off.json'), '{ "esco": { "check": false } }')
  for (const name of ['grades.csv', 'kaducreds.json', 'logo.svg'])
    await copyFile(new URL(name, examples), terminal.at(name))
  return terminal
}

describe('In a computer that has ESCO', async () => {
  const { run: kaducreds, at } = await terminalWithFiles()

  test.concurrent('What does not agree is one more mistake, and it does not need internet', async () => {
    const right = await kaducreds('check', 'titulo.json')
    expect([right.code, right.error]).toEqual([0, ''])
    const { code, out } = await kaducreds('check', 'wrong.json')
    expect(code).toBe(1)
    expect(out).toContain('✘ wrong.json: hay un error')
    expect(out).toContain('esa dirección es la de «editar vídeos», y no la de «editar audios»')
    const issued = await kaducreds('issue', 'wrong.json', 'grades.csv')
    expect([issued.code, issued.error]).toEqual([2, expect.stringContaining('«editar vídeos»')])
  })

  test.concurrent('The configuration decides if it is checked', async () => {
    expect((await kaducreds('check', 'wrong.json', '--config', 'off.json')).code).toBe(0)
    await writeFile(at('bad.json'), '{ "esco": {\n"check": "no" } }')
    const { code, error } = await kaducreds('check', 'titulo.json', '--config', 'bad.json')
    expect([code, error]).toEqual([2, expect.stringContaining('Línea 2, esco.check: "no" no vale')])
  })
})

describe('In a computer that has never had it, and is without internet', async () => {
  const { run: kaducreds, at } = await terminalWithFiles({ withEsco: false })
  const notChecked = expect.stringMatching(
    /^Descargando ESCO v1\.2\.1.*\n\? No se ha podido consultar ESCO v1\.2\.1: .+\n {2}Lo que el título dice de ESCO está sin comprobar\. .*"esco": \{ "check": false \}\n$/,
  )

  test.concurrent('The rest is done, and it is said', async () => {
    const check = await kaducreds('check', 'titulo.json')
    expect(check).toEqual({ code: 3, out: expect.stringContaining('(COM): 12 ECTS'), error: notChecked })
    const json = await kaducreds('check', 'titulo.json', '--json')
    expect([json.code, JSON.parse(json.out)]).toEqual([
      3,
      { correct: true, notChecked: ['esco'], programme: { code: 'COM', ects: 12 } },
    ])

    const imported = await kaducreds('import', 'titulo.docx', '--output', 'importado.json')
    expect(imported).toMatchObject({ code: 3, error: notChecked })
    const issued = await kaducreds('issue', 'titulo.json', 'grades.csv')
    expect(issued).toMatchObject({ code: 3, error: notChecked })
    expect(issued.out).toContain('Aún no valen: hay que sellarlas')
    expect((await readdir(at('credentials'))).length).toBeGreaterThan(0)
  })

  test.concurrent('What is wrong is wrong, with ESCO or without it', async () => {
    await writeFile(at('ects.json'), replaced(programmeText, '"ects": 12', '"ects": 13'))
    const { code, out } = await kaducreds('check', 'ects.json')
    expect([code, out]).toEqual([1, expect.stringContaining('el título dice 13 ECTS')])
  })

  test.concurrent('It is not downloaded if nobody needs it', async () => {
    for (const args of [['sin-esco.json'], ['titulo.json', '--config', 'off.json']]) {
      const { code, error } = await kaducreds('check', ...args)
      expect([code, error]).toEqual([0, ''])
    }
  })
})
