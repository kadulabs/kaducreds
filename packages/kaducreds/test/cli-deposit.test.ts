import { rm, writeFile } from 'node:fs/promises'
import { afterAll, beforeEach, describe, expect, test } from 'vitest'
import { openTerminal } from './command.ts'
import { example, startAuthority } from './support.ts'
import { MAINTENANCE, startFakeWallet } from './wallet-support.ts'

// Delivering the credentials of a group, with a wallet that is not the real one.

const { run: kaducreds, at, readJson, close } = await openTerminal()
afterAll(close)
const authority = await startAuthority()
const wallet = await startFakeWallet()
await writeFile(at('root.pem'), authority.pki.root.certificate.toString('pem'))
const configure = (change: object = {}): Promise<void> =>
  writeFile(
    at('kaducreds.json'),
    JSON.stringify(
      { trust: { roots: ['root.pem'], europeanLists: false }, wallet: { url: wallet.url, ...change } },
      null,
      2,
    ),
  )
await configure()

/** A sealed credential, with an identifier of its own. */
const seal = async (file: string, id = `urn:credential:${file}`): Promise<string> => {
  await writeFile(at(file), JSON.stringify(await authority.sign({}, { ...example(), id })))
  return file
}
const [a, b, c, d] = [
  await seal('a.sealed.jsonld'),
  await seal('b.sealed.jsonld'),
  await seal('c.sealed.jsonld'),
  await seal('d.sealed.jsonld'),
]
const EMAIL = 'marcos@example.org'
const clean = () =>
  Promise.all(['a', 'b', 'c', 'd'].map((name) => rm(at(`${name}.wallet.json`), { force: true })))

beforeEach(async () => {
  await clean()
  wallet.reply()
})

test('One is left in the wallet of its email, and it is written down', async () => {
  expect(await kaducreds('deposit', a)).toEqual({ code: 0, out: `✔ ${a}: entregada\n`, error: '' })
  expect(wallet.received.map(({ query }) => query['userEmail'])).toEqual([EMAIL])
  expect(await readJson('a.wallet.json')).toEqual({
    deposits: [
      {
        credential: `urn:credential:${a}`,
        to: EMAIL,
        wallet: wallet.url,
        status: 'deposited',
        date: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
        viewerUrl: 'https://viewer.example.org/x',
      },
    ],
  })
})

test('If some of them fail, the same command again only sends those', async () => {
  wallet.reply([200, { uuid: 'x' }], [400, { code: 'CR-0007' }], [409, { code: 'CR-0001' }])
  const first = await kaducreds('deposit', a, b, c, 'missing.jsonld')
  expect(first.code).toBe(2)
  expect(first.out).toBe(`✔ ${a}: entregada\n✔ ${c}: ya estaba en su cartera\nEntregadas: 2 de 4.\n`)
  expect(first.error).toContain(`✘ ${b}: La cartera la ha rechazado: el sello no le vale`)
  expect(first.error).toContain('missing.jsonld: no existe')

  wallet.reply()
  const again = await kaducreds('deposit', a, b, c)
  expect(again).toMatchObject({ code: 0, error: '' })
  expect(again.out).toMatch(/· a\.sealed\.jsonld: se entregó el .+, y no se vuelve a enviar/)
  expect(wallet.received).toHaveLength(1)
  // The email is for the receipt, and not for the screen.
  expect(first.out + first.error + again.out).not.toContain('@')
})

test('A corrected one with the same name is sent, and the first delivery is not forgotten', async () => {
  const file = await seal('corrected.sealed.jsonld', 'urn:credential:first')
  await kaducreds('deposit', file)
  await seal(file, 'urn:credential:second')
  expect((await kaducreds('deposit', file)).out).toContain('entregada')
  expect(wallet.received).toHaveLength(2)
  const { deposits } = await readJson('corrected.wallet.json')
  expect(deposits.map(({ credential }: { credential: string }) => credential)).toEqual([
    'urn:credential:first',
    'urn:credential:second',
  ])
})

test('Trying it with a wallet of your own does not count as delivered to the student', async () => {
  await kaducreds('deposit', a, '--to', 'prueba@example.org')
  await kaducreds('deposit', a)
  expect(wallet.received.map(({ query }) => query['userEmail'])).toEqual(['prueba@example.org', EMAIL])
  const both = await kaducreds('deposit', a, b, '--to', EMAIL)
  expect(both).toMatchObject({ code: 2, out: '' })
  expect(both.error).toContain('Con «--to» sólo se puede entregar una credencial')
})

describe('--dry-run', () => {
  test('It looks at everything, and it does not send or write anything', async () => {
    await kaducreds('deposit', a)
    wallet.reply()
    const { code, out, error } = await kaducreds('deposit', a, b, 'diploma.jsonld', '--dry-run')
    expect(code).toBe(2)
    expect(out).toContain(`✔ ${b}: lista para entregar`)
    expect(out).toContain('Listas o ya entregadas: 2 de 3. No se ha enviado nada.')
    expect(error).toContain('diploma.jsonld: La credencial no está sellada')
    expect(wallet.received).toEqual([])
    await expect(readJson('b.wallet.json')).rejects.toThrow('ENOENT')
  })
})

describe('The service does not work', () => {
  test('With two in a row it stops, and nothing is written down', async () => {
    wallet.reply(MAINTENANCE, MAINTENANCE, MAINTENANCE, MAINTENANCE)
    const { code, out, error } = await kaducreds('deposit', a, b, c, d)
    expect(code).toBe(2)
    expect(wallet.received).toHaveLength(2)
    expect(error).toContain('quedan 2 sin intentar. Repite la misma orden más tarde')
    expect(out).toBe('Entregadas: 0 de 4.\n')
    await expect(readJson('a.wallet.json')).rejects.toThrow('ENOENT')
  })

  test('If in the middle it answers something else, it goes on', async () => {
    wallet.reply(MAINTENANCE, [400, { code: 'CR-0007' }], MAINTENANCE)
    expect((await kaducreds('deposit', a, b, c, d)).out).toContain('Entregadas: 1 de 4.')
    expect(wallet.received).toHaveLength(4)
  })
})

test('A receipt that is not understood: nobody knows if the student has it', async () => {
  await writeFile(at('a.wallet.json'), '{"deposits":')
  const { code, error } = await kaducreds('deposit', a)
  expect(code).toBe(2)
  expect(error).toContain('a.wallet.json no se entiende')
  expect(wallet.received).toEqual([])
})

describe('What the university decides', () => {
  test('Without a temporary wallet, who does not have any has not received it', async () => {
    await configure({ notify: false, temporaryWallet: false })
    wallet.reply([204])
    const { code, error } = await kaducreds('deposit', a)
    expect(code).toBe(2)
    expect(error).toContain('Ese correo no tiene cartera')
    expect(wallet.received[0]!.query).toMatchObject({ sendEmail: 'false', createTemporalWallet: 'false' })
    await expect(readJson('a.wallet.json')).rejects.toThrow('ENOENT')
  })

  test.each([
    // As a text it would be true, and the students would receive an email.
    [{ notify: 'false' }, 'wallet.notify: "false" no vale'],
    [{ avisar: false }, 'el campo «avisar» no existe'],
    [{ url: 'http://wallet.example.org' }, 'con https://'],
  ])('What is not understood is not ignored: %j', async (change, explained) => {
    await configure(change)
    const { code, error } = await kaducreds('deposit', a)
    expect(code).toBe(2)
    expect(error).toContain(explained)
    expect(wallet.received).toEqual([])
  })
})
