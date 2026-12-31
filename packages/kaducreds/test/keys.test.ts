import { execFile, execFileSync } from 'node:child_process'
import { constants, createHash, privateEncrypt } from 'node:crypto'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { derOf } from '../src/certificates.ts'
import type { ErrorCode } from '../src/errors.ts'
import type { CscKeyConfig } from '../src/keys/csc.ts'
import { type KeyConfig, openKey } from '../src/keys/index.ts'
import { createTestSeal } from '../src/test-seal/index.ts'
import { type Identity, issueCertificate, saveTestPki } from '../src/test-seal/pki.ts'
import { expectError, startAuthority } from './support.ts'

const authority = await startAuthority()
const { pki, sign, verify } = authority
const PASSWORD = 'contraseña de prueba'

let directory: string
const at = (file: string): string => join(directory, file)
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-'))
  await saveTestPki(pki, directory)
})
afterAll(() => rm(directory, { recursive: true }))
afterEach(() => vi.unstubAllEnvs())

async function expectToSeal(config: KeyConfig): Promise<void> {
  const key = await openKey(config)
  try {
    expect(await verify(await sign({ key }))).toMatchObject({ result: 'verified' })
  } finally {
    await key.close()
  }
}

describe('a key in a text file', () => {
  test('it seals', async () => {
    await expectToSeal({ type: 'pem', key: at('seal.key.pem'), certificate: at('seal.pem') })
  })

  test('with the certificate of another key, it says so', async () => {
    const config = { type: 'pem', key: at('seal.key.pem'), certificate: at('timestamps.pem') } as const
    await expectError(openKey(config), 'key-without-certificate')
  })

  test('without the file of the key or of the certificate, it says which one', async () => {
    const missing = at('missing.pem')
    const withoutKey = openKey({ type: 'pem', key: missing, certificate: at('seal.pem') })
    expect((await expectError(withoutKey, 'key-file-not-readable')).message).toContain(missing)
    const withoutCertificate = openKey({ type: 'pem', key: at('seal.key.pem'), certificate: missing })
    expect((await expectError(withoutCertificate, 'certificate-file-not-readable')).message).toContain(
      missing,
    )
  })
})

describe('a .p12 file', () => {
  /** Made with OpenSSL, that knows nothing of this code. */
  async function exportWith(file: string, options: readonly string[] = [], name = 'seal'): Promise<string> {
    const args = [
      'pkcs12',
      '-export',
      '-inkey',
      at(`${name}.key.pem`),
      '-in',
      at(`${name}.pem`),
      '-out',
      at(file),
    ]
    await promisify(execFile)('openssl', [...args, '-passout', `pass:${PASSWORD}`, ...options])
    return at(file)
  }

  test.for([
    ['AES, as it is made today', []],
    ['AES, and its integrity with SHA-512', ['-macalg', 'sha512']],
    [
      '3DES, as the old programs do',
      ['-certpbe', 'PBE-SHA1-3DES', '-keypbe', 'PBE-SHA1-3DES', '-macalg', 'sha1'],
    ],
    ['the certificates without a cipher', ['-certpbe', 'NONE']],
  ] as const)('%s', async ([, options]) => {
    vi.stubEnv('KADUCREDS_PASSWORD', PASSWORD)
    await expectToSeal({ type: 'p12', file: await exportWith('seal.p12', options) })
  })

  test('with an ECDSA key', async () => {
    vi.stubEnv('KADUCREDS_PASSWORD', PASSWORD)
    await expectToSeal({ type: 'p12', file: await exportWith('ecdsa.p12', [], 'seal-ecdsa') })
  })

  test('the password comes only from a variable, and its name can change', async () => {
    const file = await exportWith('seal.p12')
    const error = await expectError(openKey({ type: 'p12', file }), 'secret-missing')
    expect(error.message).toContain('KADUCREDS_PASSWORD')
    vi.stubEnv('SEAL_PASSWORD', PASSWORD)
    await expectToSeal({ type: 'p12', file, passwordEnv: 'SEAL_PASSWORD' })
  })

  test('a wrong password and a damaged file are different things', async () => {
    vi.stubEnv('KADUCREDS_PASSWORD', 'otra')
    await expectError(openKey({ type: 'p12', file: await exportWith('seal.p12') }), 'p12-wrong-password')
    await writeFile(at('damaged.p12'), 'nothing')
    await expectError(openKey({ type: 'p12', file: at('damaged.p12') }), 'p12-not-valid')
    await expectError(openKey({ type: 'p12', file: at('missing.p12') }), 'key-file-not-readable')
  })

  test('the ciphers that anybody can break are not supported', async () => {
    vi.stubEnv('KADUCREDS_PASSWORD', PASSWORD)
    const file = await exportWith('old.p12', ['-legacy'])
    const error = await expectError(openKey({ type: 'p12', file }), 'p12-not-supported')
    expect(error.message).toContain('Vuelve a exportarlo')
  })

  test('a file with only certificates has no key', async () => {
    vi.stubEnv('KADUCREDS_PASSWORD', PASSWORD)
    const file = await exportWith('certificates.p12', ['-nokeys'])
    await expectError(openKey({ type: 'p12', file }), 'p12-without-key')
  })
})

describe('the test seal', () => {
  test('it seals with its own services, that stop with it', async () => {
    const folder = at('test-seal')
    const file = await createTestSeal(folder, { port: 18_979 })
    const { seal: config, trust } = JSON.parse(await readFile(file, 'utf8'))
    expect(trust).toEqual({ roots: ['root.pem'], europeanLists: false })
    const key = await openKey({ ...config.key, directory: folder })
    const document = await sign({ key, timestampUrl: config.timestampUrl })
    await key.close()
    expect((await verify(document, { roots: [key.chain.at(-1)!] })).result).toBe('verified')
    await expect(fetch(config.timestampUrl)).rejects.toThrow('fetch failed')
  })

  test('only its owner can read its keys', async () => {
    expect((await stat(at('seal.key.pem'))).mode & 0o077).toBe(0)
  })

  test('without it, it says how to create it', async () => {
    const error = await expectError(
      openKey({ type: 'test', directory: at('nothing') }),
      'test-seal-not-found',
    )
    expect(error.message).toContain('kaducreds test-seal')
  })
})

describe('a remote key, with the API of the Cloud Signature Consortium', () => {
  interface Provider {
    identity: Identity
    answers: Record<string, object>
    requests: { path: string; body: Record<string, unknown>; authorization: string | undefined }[]
  }
  let provider: Provider
  let server: Server
  let url: string

  beforeAll(async () => {
    server = createServer(async (incoming, response) => {
      const text = (await incoming.toArray()).join('')
      const path = incoming.url!
      const isForm = incoming.headers['content-type'] === 'application/x-www-form-urlencoded'
      const body = isForm ? Object.fromEntries(new URLSearchParams(text)) : JSON.parse(text)
      provider.requests.push({ path, body, authorization: incoming.headers.authorization })
      const answer = { ...answers(body), ...provider.answers }[path]
      response.writeHead(answer ? 200 : 400).end(JSON.stringify(answer ?? { error: 'invalid_request' }))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => server.close())

  const answers = (body: { hashes?: string[] }): Provider['answers'] => ({
    '/oauth2/token': { access_token: 'the-token' },
    '/csc/v2/credentials/info': {
      key: { status: 'enabled' },
      cert: { certificates: [derOf(provider.identity.certificate).toString('base64')] },
    },
    '/csc/v2/credentials/authorize': { SAD: 'the-authorization' },
    '/csc/v2/signatures/signHash': { signatures: (body.hashes ?? []).map(signHash) },
  })
  /** The provider only receives the hash, so it signs it without calculating it again. */
  function signHash(hash: string): string {
    const { key } = provider.identity
    const value = Buffer.from(hash, 'base64')
    // Node.js always calculates it. OpenSSL signs what it is given.
    if (key.asymmetricKeyType === 'ec')
      return execFileSync('openssl', ['pkeyutl', '-sign', '-inkey', at('seal-ecdsa.key.pem')], {
        input: value,
      }).toString('base64')
    const digestInfo = Buffer.from('3031300d060960864801650304020105000420', 'hex')
    const padded = { key, padding: constants.RSA_PKCS1_PADDING }
    return privateEncrypt(padded, Buffer.concat([digestInfo, value])).toString('base64')
  }
  const start = (identity: Identity, change: Provider['answers'] = {}): CscKeyConfig => {
    provider = { identity, answers: change, requests: [] }
    vi.stubEnv('KADUCREDS_CLIENT_SECRET', 'the-secret')
    vi.stubEnv('SEAL_PIN', '1234')
    return { type: 'csc', url: `${url}/`, credential: 'seal-1', clientId: 'university', pinEnv: 'SEAL_PIN' }
  }

  test('it seals, and only the hash leaves this machine', async () => {
    const key = await openKey(start(pki.seal))
    const document = await sign({ key })
    expect(await verify(document)).toMatchObject({ result: 'verified' })

    const [token, info, authorize, signHashRequest] = provider.requests
    expect(token!.body).toMatchObject({ client_id: 'university', client_secret: 'the-secret' })
    expect(info!.authorization).toBe('Bearer the-token')
    const signed = `${document.signatures[0]!.protected}.${document.payload}`
    const hashes = [createHash('sha256').update(signed).digest('base64')]
    expect(authorize!.body).toMatchObject({ credentialID: 'seal-1', hashes, PIN: '1234', numSignatures: 1 })
    expect(signHashRequest!.body).toMatchObject({ hashes, SAD: 'the-authorization' })
    expect(JSON.stringify(provider.requests)).not.toContain('Marcos')
  })

  test('without authorizing each signature, if the provider does not ask for it', async () => {
    const key = await openKey({ ...start(pki.seal), authorize: false })
    expect(await verify(await sign({ key }))).toMatchObject({ result: 'verified' })
    expect(provider.requests.map(({ path }) => path)).not.toContain('/csc/v2/credentials/authorize')
  })

  test('with ECDSA, whose signature can come inside another structure', async () => {
    const key = await openKey(start(pki.ecdsaSeal))
    expect(key.algorithm).toBe('ES256')
    expect(await verify(await sign({ key }))).toMatchObject({ result: 'verified' })
  })

  test.for<[string, object, ErrorCode]>([
    ['/oauth2/token', {}, 'csc-failed'],
    ['/csc/v2/credentials/info', {}, 'csc-without-certificate'],
    ['/csc/v2/credentials/info', { key: { status: 'disabled' } }, 'csc-key-not-enabled'],
  ])('if %s answers %j, it says it', async ([path, answer, code]) => {
    const config = start(pki.seal)
    const info = answers({})[path]
    provider.answers = { [path]: 'key' in answer ? { ...info, ...answer } : answer }
    await expectError(openKey(config), code)
  })

  test('if it signs with another key, nothing is sealed', async () => {
    const key = await openKey(start(pki.seal))
    provider.identity = await issueCertificate(pki.root, { subject: 'CN=Other' })
    await expectError(sign({ key }), 'signature-not-of-the-seal')
  })
})

test('a type of key that does not exist', async () => {
  const error = await expectError(openKey({ type: 'usb' } as unknown as KeyConfig), 'key-type-unknown')
  expect(error.message).toContain('p12, pkcs11, csc, pem, test')
})
