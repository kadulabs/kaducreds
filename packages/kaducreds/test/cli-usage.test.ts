import { mkdir, writeFile } from 'node:fs/promises'
import { afterAll, expect, test } from 'vitest'
import { openTerminal } from './command.ts'

// The commands, and what is seen in the terminal.

const { run: kaducreds, at, close } = await openTerminal()
afterAll(close)

test.concurrent.for([
  [['firmar'], 'La orden «firmar» no existe.'],
  [['sign', 'a.jsonld', '--nivel', 'LT'], 'La opción «--nivel» no existe.'],
  [['validate', 'a.jsonld', '--level', 'LT'], 'La opción «--level» no es de la orden «validate».'],
  [['sign', 'a.jsonld', '--level'], 'A la opción «--level» le falta el valor'],
  [['validate'], 'Falta el fichero'],
  [['verify', 'a.jsonld', 'b.jsonld'], 'Sobra «b.jsonld»'],
  [['sign', 'a.jsonld', 'b.jsonld', '--output', 'c.jsonld'], 'sólo se puede sellar una'],
  [['test-seal', '--organization', 'Otra'], 'van siempre juntas'],
] as const)('%j says what is wrong', async ([args, message]) => {
  const { code, error } = await kaducreds(...args)
  expect(code).toBe(2)
  expect(error).toContain(message)
  expect(error).toContain('kaducreds --help')
})

test.concurrent('the help and the version', async () => {
  const help = await kaducreds('--help')
  expect(help.code).toBe(0)
  expect(help.out).toContain('test-seal')
  expect((await kaducreds()).code).toBe(2)
  expect((await kaducreds('--version')).out).toMatch(/^\d+\.\d+\.\d+\n$/)
})

const key = { type: 'pem', key: 'missing.pem', certificate: 'a.pem' }

test.concurrent.for([
  ['{', 'No se puede leer la configuración'],
  [{ sello: {} }, 'La opción «sello» de'],
  [{ seal: { key, nivel: 'T' } }, 'La opción «seal.nivel» de'],
  [{ seal: { key: { type: 'usb' } } }, 'El tipo de clave «usb» no existe'],
  [{ seal: { key, level: 'X' } }, 'El nivel «X» no existe'],
  [{ trust: {} }, 'falta «seal»'],
  // Its files are looked for next to it, and not where the command is run.
  [{ seal: { key } }, 'settings/missing.pem'],
] as const)('a mistake in it is said, and not ignored: %j', async ([config, message], { task }) => {
  const file = `settings/${task.id}.json`
  await mkdir(at('settings'), { recursive: true })
  await writeFile(at(file), typeof config === 'string' ? config : JSON.stringify(config))
  const { code, error } = await kaducreds('sign', 'diploma.jsonld', '--config', file)
  expect(code).toBe(2)
  expect(error).toContain(message)
})
