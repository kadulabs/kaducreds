import { copyFile, cp, readFile, writeFile } from 'node:fs/promises'
import { afterAll, describe, expect, test } from 'vitest'
import { openTerminal } from './command.ts'
import { examplePath } from './support.ts'

// The commands, and what is seen in the terminal.

const { run: kaducreds, at, readJson, close } = await openTerminal()
afterAll(close)

describe('from nothing to a verified credential', () => {
  test('without a configuration, sealing says how to start', async () => {
    const { code, error } = await kaducreds('sign', 'diploma.jsonld')
    expect(code).toBe(2)
    expect(error).toContain('No existe kaducreds.json')
    expect(error).toContain('kaducreds test-seal')
  })

  test('a test seal, that says what to do with it', async () => {
    const { code, out } = await kaducreds('test-seal')
    expect(code).toBe(0)
    expect(out).toContain('No tiene ningún valor')
    expect(out).toContain('--config test-seal/kaducreds.json')
  })

  test('the credential is valid, and it is sealed in another file', async () => {
    expect(await kaducreds('validate', 'diploma.jsonld')).toEqual({
      code: 0,
      out: '✔ La credencial cumple el modelo europeo.\n',
      error: '',
    })
    const config = ['--config', 'test-seal/kaducreds.json']
    const sealed = await kaducreds('sign', 'diploma.jsonld', ...config)
    expect(sealed).toEqual({ code: 0, out: '✔ diploma.jsonld → diploma.sealed.jsonld\n', error: '' })

    const { code, out } = await kaducreds('verify', 'diploma.sealed.jsonld', ...config)
    expect(code).toBe(0)
    expect(out).toContain('✔ Credencial verificada: «')
    expect(out).toContain('«Universidad de Ejemplo» (VATES-Q0000000J)')
    // It is a test seal, and it has to be seen that it is not one of the European lists.
    expect(out).toContain('no porque esté en las listas europeas')
  })

  test('what is already sealed is not lost under another one', async () => {
    const before = await readFile(at('diploma.sealed.jsonld'), 'utf8')
    const { code, error } = await kaducreds('sign', 'diploma.jsonld', '--config', 'test-seal/kaducreds.json')
    expect(code).toBe(2)
    expect(error).toContain('ya existe')
    expect(await readFile(at('diploma.sealed.jsonld'), 'utf8')).toBe(before)
  })

  test('changing it is noticed, also by another program', async () => {
    const document = await readJson('diploma.sealed.jsonld')
    document.payload = document.payload.replace('Marcos', 'Marcas')
    await writeFile(at('changed.jsonld'), JSON.stringify(document))
    const args = ['verify', 'changed.jsonld', '--config', 'test-seal/kaducreds.json']
    const { code, out } = await kaducreds(...args)
    expect(code).toBe(1)
    expect(out).toContain('✘ La credencial no es válida')
    const { result, checks } = JSON.parse((await kaducreds(...args, '--json')).out)
    expect([result, checks.seal.code]).toEqual(['rejected', 'broken'])
  })

  test('without a network and without the lists, it does not say yes or no', async () => {
    const { code, out } = await kaducreds('verify', 'diploma.sealed.jsonld', '--offline')
    expect(code).toBe(3)
    expect(out).toContain('? No se ha podido comprobar todo')
  })
})

describe('several credentials', () => {
  // Here, and not with the other tests of `issue`: the services of the test seal are always in the same port.
  test('the ones of the example are sealed all at once, and the issuer is the one of the seal', async () => {
    await cp(new URL('../../../examples', import.meta.url), at('.'), { recursive: true })
    expect((await kaducreds('issue', 'programme.json', 'grades.csv')).code).toBe(0)
    const names = ['0001-COM-1', '0002-COM-1', '0002-COM-2', '0002-COM-3', '0002-COM', '0003-COM-3']
    const config = ['--config', 'test-seal/kaducreds.json']
    const files = names.map((name) => `credentials/${name}.jsonld`)
    const sealed = await kaducreds('sign', ...files, ...config)
    expect(sealed).toMatchObject({ code: 0, error: '' })
    expect(sealed.out).toContain('Selladas 6 de 6.')
    for (const name of ['0001-COM-1', '0002-COM']) {
      const { code, out } = await kaducreds('verify', `credentials/${name}.sealed.jsonld`, ...config)
      expect(code, out).toBe(0)
      expect(out).toContain('La emite «Universidad de Ejemplo», que es quien la ha sellado.')
    }
  })

  test('one that is wrong does not stop the others', async () => {
    const { issuer: _issuer, ...wrong } = await readJson('diploma.jsonld')
    await writeFile(at('wrong.jsonld'), JSON.stringify(wrong))
    await copyFile(examplePath, at('one.jsonld'))
    await copyFile(examplePath, at('two.json'))
    const files = ['one.jsonld', 'wrong.jsonld', 'missing.jsonld', 'two.json']
    const { code, out, error } = await kaducreds('sign', ...files, '--config', 'test-seal/kaducreds.json')
    expect(code).toBe(2)
    expect(out).toBe('✔ one.jsonld → one.sealed.jsonld\n✔ two.json → two.sealed.json\nSelladas 2 de 4.\n')
    expect(error).toContain('✘ wrong.jsonld: La credencial no cumple el modelo europeo')
    expect(error).toContain('✘ missing.jsonld: No se puede leer missing.jsonld: no existe')
  })
})

describe('the options', () => {
  test('the level and the name of the file can be chosen', async () => {
    const config = ['--config', 'test-seal/kaducreds.json']
    const args = ['sign', 'diploma.jsonld', '--level', 'B', '--output', 'basic.jsonld', ...config]
    expect((await kaducreds(...args)).code).toBe(0)
    expect((await readJson('basic.jsonld')).signatures[0].header).toEqual({})
  })

  test('a seal in the name of another organisation does not seal the credentials of this one', async () => {
    const names = ['--organization', 'Otra Universidad', '--organization-id', 'VATES-Q9999999Z']
    const { out } = await kaducreds('test-seal', 'other', ...names)
    expect(out).toContain('a nombre de «Otra Universidad»')
    const args = ['sign', 'diploma.jsonld', '--output', 'other.jsonld', '--config', 'other/kaducreds.json']
    const { code, error } = await kaducreds(...args)
    expect(code).toBe(2)
    expect(error).toContain('la emite «Universidad de Ejemplo», y el sello es de «Otra Universidad»')
    expect((await kaducreds(...args, '--skip-checks')).code).toBe(0)
  })

  test('the problems of a credential can be read by another program', async () => {
    const { code, out } = await kaducreds('validate', 'wrong.jsonld', '--json')
    expect(code).toBe(1)
    expect(JSON.parse(out)).toMatchObject({ valid: false, problems: [{ property: 'issuer' }] })
  })
})
