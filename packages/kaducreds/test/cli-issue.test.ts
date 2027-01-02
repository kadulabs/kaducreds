import { cp, readFile, readdir, writeFile } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openTerminal } from './command.ts'
import { gradesText, replaced } from './programme-support.ts'

// From the data of a programme to the credentials that anybody can verify, as a person does it.

const { run: kaducreds, at, close, readJson } = await openTerminal()
afterAll(close)
await cp(new URL('../../../examples', import.meta.url), at('.'), { recursive: true })
const files = ['programme.json', 'grades.csv']

describe('check', () => {
  test.concurrent('What each student has passed, without their names', async () => {
    const { code, out } = await kaducreds('check', ...files)
    expect(code).toBe(0)
    expect(out).toContain(
      '✔ «Comunicación de la ciencia» (COM): 12 ECTS. Las credenciales salen en español e inglés.',
    )
    expect(out).toContain('✔ Notas de 3 estudiantes: 6 credenciales.')
    expect(out).toContain('0002: COM-1, COM-2, COM-3 y COM\n')
    expect(out).toContain('COM-2, sin superar: la calificación es 4,3 / 10')
    expect(out).toContain('COM-1, sin superar: no cumple ASISTENCIA')
    expect(out).toContain('no consta que cumpla los requisitos de acceso')
    expect(out).toContain('Sin el título: faltan COM-1, COM-2 y PROYECTO\n')
    expect(out).not.toMatch(/Marcos|Inés|Noa/)
  })

  test.concurrent('Only the programme', async () => {
    const { code, out } = await kaducreds('check', 'programme.json')
    expect([code, out.includes('estudiantes')]).toEqual([0, false])
  })

  test.concurrent('Of a microcredential that is not part of any degree', async () => {
    const own = ['microcredential.json', 'microcredential-grades.csv']
    const { code, out } = await kaducreds('check', ...own)
    expect(code).toBe(0)
    expect(out).toContain(
      '✔ Una microcredencial suelta, que no es de ningún título. Las credenciales salen en español e inglés.\n  DATOS  2 ECTS  Publicar datos de investigación',
    )
    expect(out).toContain('✔ Notas de 2 estudiantes: una credencial.')
    expect(out).toContain('0101: DATOS')
    expect(out).toContain('DATOS, sin superar: la calificación es 4,4 / 10')
    expect(out).not.toContain('Sin el título')

    const json = JSON.parse((await kaducreds('check', ...own, '--json')).out)
    expect(json).not.toHaveProperty('programme')
    expect(json.students[0]).toMatchObject({ id: '0101', credentials: ['DATOS'] })
    expect(json.students[0]).not.toHaveProperty('award')
  })

  test.concurrent('With errors, all of them and where', async () => {
    const wrong = replaced(replaced(gradesText, 'COM-1;7,75', 'COM-1;'), '2026-07-01', '01/07/2026')
    await writeFile(at('wrong.csv'), wrong)
    const { code, out } = await kaducreds('check', 'programme.json', 'wrong.csv')
    expect(code).toBe(1)
    expect(out).toContain('✘ wrong.csv: hay 2 errores')
    expect(out).toContain('Línea 3: falta la nota de «SE 1»')
    expect(out).toContain('Línea 8: «01/07/2026» no es una fecha')

    const json = await kaducreds('check', 'programme.json', 'wrong.csv', '--json')
    expect(json.code).toBe(1)
    expect(JSON.parse(json.out)).toMatchObject({
      correct: false,
      file: 'wrong.csv',
      mistakes: [
        { line: 3, code: 'mark-missing' },
        { line: 8, code: 'date-wrong' },
      ],
    })
  })

  test.concurrent('For another program', async () => {
    const { out } = await kaducreds('check', ...files, '--json')
    expect(JSON.parse(out)).toMatchObject({
      correct: true,
      programme: { code: 'COM', ects: 12 },
      students: [
        {
          id: '0001',
          credentials: ['COM-1'],
          results: [{ unit: 'COM-1', passed: true, mark: 8.5 }, { mark: 4.3 }],
        },
        { id: '0002', credentials: ['COM-1', 'COM-2', 'COM-3', 'COM'], award: { awarded: true } },
        { id: '0003', credentials: ['COM-3'] },
      ],
    })
    expect(out).not.toMatch(/Marcos|Inés|Noa/)
  })
})

test('Without a configuration, it says which file has to be written', async () => {
  const empty = await openTerminal()
  await cp(new URL('../../../examples/programme.json', import.meta.url), empty.at('programme.json'))
  const { code, error } = await empty.run('issue', 'programme.json', 'programme.json')
  await empty.close()
  expect(code).toBe(2)
  expect(error).toContain('No existe kaducreds.json, donde se dice cuál es la universidad')
})

describe('issue', () => {
  let first: Awaited<ReturnType<typeof kaducreds>>
  beforeAll(async () => {
    first = await kaducreds('issue', ...files)
  })

  const names = ['0001-COM-1', '0002-COM', '0002-COM-1', '0002-COM-2', '0002-COM-3', '0003-COM-3']

  test('A credential and a PDF of each thing that is passed', async () => {
    expect(first).toMatchObject({ code: 0, error: '' })
    expect(first.out).toContain(
      '6 credenciales de 3 estudiantes, con su PDF. Aún no valen: hay que sellarlas.',
    )
    expect((await readdir(at('credentials'))).toSorted()).toEqual(
      names.flatMap((name) => [`${name}.jsonld`, `${name}.pdf`]).toSorted(),
    )
  })

  test('Another time in the same place, it does not touch anything', async () => {
    const file = at('credentials/0001-COM-1.jsonld')
    const before = await readFile(file, 'utf8')
    const { code, error } = await kaducreds('issue', ...files)
    expect(code).toBe(2)
    expect(error).toContain('ya existe y no se ha tocado')
    expect(await readFile(file, 'utf8')).toBe(before)
  })

  test('A credential of the example does not take more than 2 MB', async () => {
    const text = await readFile(at('credentials/0002-COM-1.jsonld'))
    expect(text.length).toBeLessThan(2_000_000)
    const { displayParameter } = await readJson('credentials/0002-COM-1.jsonld')
    expect(displayParameter.individualDisplay).toHaveLength(2)
  })

  test.concurrent.for([
    [['programme.json'], 'Hacen falta dos ficheros'],
    [[...files, 'other.csv'], 'Sobra «other.csv»'],
    [[...files, '--config', 'seal-only.json'], 'no está la universidad que emite las credenciales'],
    [['programme.json', 'no.csv'], 'No se puede leer no.csv: no existe'],
    [['programme.json', 'programme.json'], '✘ programme.json: hay'],
  ] as const)('What cannot be done is said: %j', async ([args, message]) => {
    await writeFile(at('seal-only.json'), '{}')
    const { code, error } = await kaducreds('issue', ...args)
    expect(code).toBe(2)
    expect(error).toContain(message)
  })
})
