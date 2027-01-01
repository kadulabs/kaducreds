import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import { afterAll, describe, expect, test } from 'vitest'
import { openTerminal } from './command.ts'
import { programmeText } from './programme-support.ts'
import { WordDraft, wordExample } from './word-support.ts'

const { run: kaducreds, at, close, readJson } = await openTerminal()
afterAll(close)
const examples = new URL('../../../examples/', import.meta.url)
await writeFile(at('titulo.docx'), wordExample)
await copyFile(new URL('grades.csv', examples), at('grades.csv'))
const { $schema: _, ...example } = JSON.parse(programmeText)

describe('import', () => {
  test('The data of a Word document, ready for the other commands', async () => {
    const { code, out } = await kaducreds('import', 'titulo.docx')
    expect([code, out]).toEqual([0, expect.stringContaining('(COM): 12 ECTS')])
    expect(out).toContain('kaducreds check titulo.json notas.csv')
    expect(out).not.toContain('no se ha leído')
    const { $schema: schema, ...programme } = await readJson('titulo.json')
    expect(programme).toEqual(example)
    expect(schema).toMatch(/^https:.*\/packages\/kaducreds\/resources\/programme\.schema\.json$/)
    expect((await kaducreds('check', 'titulo.json', 'grades.csv')).code).toBe(0)

    const again = await kaducreds('import', 'titulo.docx')
    expect([again.code, again.error]).toEqual([2, expect.stringContaining('titulo.json ya existe')])
  })

  test.concurrent('In another file, and saying what has not been read', async () => {
    await mkdir(at('memoria'))
    const draft = new WordDraft()
    draft.tables.push([['Cronograma', 'Octubre']])
    await writeFile(at('memoria/memoria.docx'), draft.document)
    const { code, out } = await kaducreds('import', 'memoria/memoria.docx', '--output', 'otro.json')
    expect(code).toBe(0)
    expect(out).toContain('· La tabla «Cronograma» no es de la plantilla, y no se ha leído.')
    expect(await readJson('otro.json')).toMatchObject({ code: 'COM' })
    expect(await readdir(at('memoria'))).toEqual(['memoria.docx'])
  })

  test.concurrent('With errors, all of them, and nothing is written', async () => {
    const draft = new WordDraft()
      .set('Título', 'Empieza', 'en octubre')
      .set('Microcredencial', 'Horas de trabajo', '')
    await writeFile(at('wrong.docx'), draft.document)
    const { code, out } = await kaducreds('import', 'wrong.docx')
    expect(code).toBe(1)
    expect(out).toContain('✘ wrong.docx: hay 2 errores')
    expect(out).toContain('Título, Empieza: "en octubre" no vale')
    expect(out).toContain('Microcredencial COM-1: falta «Horas de trabajo»')
    expect(await readdir(at('.'))).not.toContain('wrong.json')
  })

  test.concurrent('With the labels of the university', async () => {
    const draft = new WordDraft()
    draft.row('Título', 'Créditos ECTS')[0] = 'Crèdits ECTS'
    for (const position of [0, 1, 2])
      draft.row('Microcredencial', 'Créditos ECTS', position)[0] = 'Crèdits ECTS'
    draft.row('Proyecto final', 'Créditos ECTS')[0] = 'Crèdits ECTS'
    draft.table('Asignatura de')[0]![3] = 'Crèdits ECTS'
    await writeFile(at('catala.docx'), draft.document)
    await writeFile(
      at('catala.config.json'),
      JSON.stringify({ word: { labels: { 'Créditos ECTS': 'Crèdits ECTS' } } }),
    )
    const { code } = await kaducreds('import', 'catala.docx', '--config', 'catala.config.json')
    expect(code).toBe(0)
    const { $schema: _schema, ...programme } = await readJson('catala.json')
    expect(programme).toEqual(example)

    await writeFile(at('wrong.config.json'), '{ "word": { "labels": {\n"Creditos ETCS": "Crèdits" } } }')
    const wrong = await kaducreds('import', 'catala.docx', '--config', 'wrong.config.json')
    expect(wrong.code).toBe(2)
    expect(wrong.error).toContain('Línea 2, word.labels.Creditos ETCS: «Creditos ETCS» no es ningún dato')
    expect(wrong.error).toContain('¿Querías decir «Créditos ECTS»?')
  })

  test.concurrent('What is not a Word document, or is not for this command', async () => {
    const notWord = await kaducreds('import', 'grades.csv')
    expect([notWord.code, notWord.error]).toEqual([2, expect.stringContaining('no es un documento de Word')])
    const missing = await kaducreds('import')
    expect([missing.code, missing.error]).toEqual([2, expect.stringContaining('Falta el documento de Word')])
    for (const args of [
      ['check', 'titulo.docx'],
      ['check', 'titulo.docx', 'grades.csv'],
    ]) {
      const { code, error } = await kaducreds(...args)
      expect([code, error]).toEqual([
        2,
        'titulo.docx es un documento de Word. Antes hay que leerlo: kaducreds import titulo.docx\n',
      ])
    }
  })
})
