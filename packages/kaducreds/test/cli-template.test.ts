import { cp, readFile, readdir, writeFile } from 'node:fs/promises'
import { afterAll, expect, test } from 'vitest'
import { openTerminal } from './command.ts'

// A certificate for each person of a table, as a person does it.

const { run: kaducreds, at, close, readJson } = await openTerminal()
afterAll(close)
await cp(new URL('../../../examples', import.meta.url), at('.'), { recursive: true })
const files = ['attendance.jsonld', 'attendance.csv']

test.concurrent('What the table needs, and if it is right', async () => {
  const alone = await kaducreds('check', 'attendance.jsonld')
  expect(alone.code).toBe(0)
  expect(alone.out).toContain('necesita las columnas «id», «nombre», «apellidos», «fecha» y «horas».')
  expect(alone.out).toContain('pueden tener celdas vacías: «correo» y «póster».')
  const both = await kaducreds('check', ...files)
  expect([both.code, both.out.includes('✔ La tabla está bien: 3 credenciales.')]).toEqual([0, true])
  const json = JSON.parse((await kaducreds('check', ...files, '--json')).out)
  expect(json).toMatchObject({ correct: true, credentials: ['0201', '0202', '0203'], unused: [] })
  expect(json.columns[3]).toEqual({ name: 'correo', optional: true })
})

test.concurrent('One for each row, with its diploma', async () => {
  const { code, out, error } = await kaducreds('issue', ...files, '--output', 'all')
  expect([code, error]).toEqual([0, ''])
  expect(out).toContain('3 credenciales de 3 estudiantes, con su PDF. Aún no valen')
  expect(out).toContain('kaducreds sign all/*.jsonld')
  expect((await readdir(at('all'))).toSorted()).toEqual(
    ['0201', '0202', '0203'].flatMap((id) => [`${id}-attendance.jsonld`, `${id}-attendance.pdf`]),
  )
  expect(await readJson('all/0202-attendance.jsonld')).toMatchObject({
    credentialSubject: { fullName: { es: 'Inés Muestra Ejemplo' } },
  })
  expect((await kaducreds('validate', 'all/0202-attendance.jsonld')).code).toBe(0)

  // Another time in the same place, nothing is touched.
  const again = await kaducreds('issue', ...files, '--output', 'all')
  expect(again).toMatchObject({ code: 2, out: '' })
  expect(again.error).toContain('ya existe')
})

test.concurrent('With something wrong, it is said and nothing is written', async () => {
  const table = await readFile(at('attendance.csv'), 'utf8')
  await writeFile(at('wrong.csv'), table.replace(';8;\n', ';;\n').replace('póster', 'póster;grupo'))
  const checked = await kaducreds('check', 'attendance.jsonld', 'wrong.csv')
  expect(checked.code).toBe(1)
  expect(checked.out).toContain('✘ wrong.csv: hay')
  const json = JSON.parse((await kaducreds('check', 'attendance.jsonld', 'wrong.csv', '--json')).out)
  expect(json).toMatchObject({
    correct: false,
    file: 'wrong.csv',
    mistakes: [{ code: 'cells-count' }, {}, {}],
  })
  const issued = await kaducreds('issue', 'attendance.jsonld', 'wrong.csv', '--output', 'none')
  expect(issued).toMatchObject({ code: 2, out: '' })
  expect(await readdir(at('.'))).not.toContain('none')
})

test.concurrent('A template is never sealed', async () => {
  const { code, error } = await kaducreds('prepare', 'attendance.jsonld', '--output', 'never')
  expect(code).toBe(2)
  expect(error).toContain('Es un modelo, con huecos')
  expect(await readdir(at('.'))).not.toContain('never')
})
