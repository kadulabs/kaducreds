import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import type { Credential } from '../src/elm/credential.ts'
import { validateCredential } from '../src/elm/validate.ts'
import { prepareCredential } from '../src/prepare.ts'
import { readDocument } from '../src/reading/document.ts'
import { listOf } from '../src/reading/json.ts'
import { openStatusRegister } from '../src/status/register.ts'
import { example, expectError, startAuthority } from './support.ts'

// Credentials made with another program: what they do not have, and that nobody touches what they have.

const ownText = await readFile(new URL('../../../examples/own-credential.jsonld', import.meta.url), 'utf8')
type Own = Credential & { credentialSubject: { hasClaim: Record<string, unknown> } }
const own = (change: (credential: Own) => void = () => {}): Own => {
  const credential = JSON.parse(ownText) as Own
  change(credential)
  return credential
}
const displayOf = ({ displayParameter }: Credential) => displayParameter as Record<string, never>
const languagesDrawn = (credential: Credential): string[] =>
  listOf(displayOf(credential)['individualDisplay']).map((one) =>
    (one as { language: { id: string } }).language.id.slice(-3),
  )

describe('with the least that can be written', () => {
  test('it follows the European model, and it can be sealed and verified', async () => {
    expect((await validateCredential(own())).valid).toBe(false)
    const { credential, added } = await prepareCredential(ownText, { now: new Date('2026-12-01T10:00:00Z') })
    expect((await validateCredential(credential)).problems).toEqual([])
    expect(added).toEqual([
      '@context',
      'id',
      'credentialSchema',
      'credentialProfiles',
      'issued',
      'issuanceDate',
      'validFrom',
      'title',
      'primaryLanguage',
      'language',
      'individualDisplay',
    ])
    expect(credential).toMatchObject({
      ...own(),
      id: expect.stringMatching(/^urn:credential:/),
      issued: '2026-12-01T10:00:00Z',
      displayParameter: { title: { es: 'Taller de divulgación científica' } },
    })
    const authority = await startAuthority()
    const sealed = await authority.sign({}, credential)
    expect((await authority.verify(sealed)).result).toBe('verified')
  })

  test('the diploma is the one of any reader', async () => {
    const { credential, drawPdf } = await prepareCredential(own())
    expect(languagesDrawn(credential)).toEqual(['SPA'])
    const { diploma } = readDocument(credential, 'es')
    expect(diploma?.pages).toHaveLength(2)
    const pdf = Buffer.from(await drawPdf!()).toString('latin1')
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2)
  })
})

describe('what it has is not touched', () => {
  test('if it has everything, it is the same', async () => {
    const { credential, added, drawPdf } = await prepareCredential(example())
    expect(credential).toEqual(example())
    expect(JSON.stringify(credential)).toBe(JSON.stringify(example()))
    expect([added, drawPdf]).toEqual([[], undefined])
  })

  test('its own diploma, its dates and its title', async () => {
    const { displayParameter } = example()
    const given = own((credential) => {
      credential['issued'] = '2026-11-25T00:00:00+01:00'
      credential.displayParameter = { ...displayParameter, title: { es: 'Otro título' } }
    })
    const { credential, added } = await prepareCredential(given)
    expect(added).not.toContain('individualDisplay')
    expect(credential.displayParameter).toEqual(given.displayParameter)
    expect(credential).toMatchObject({
      issued: '2026-11-25T00:00:00+01:00',
      validFrom: '2026-11-25T00:00:00+01:00',
    })
  })

  test('a word of a vocabulary is not written in two ways', async () => {
    const { primaryLanguage } = displayOf(example())
    const spanish = { ...(primaryLanguage as unknown as object), prefLabel: { es: 'ESPAÑOL' } }
    const given = own((credential) => (credential.credentialSubject.hasClaim['language'] = spanish))
    given.displayParameter = { type: 'DisplayParameter', language: [spanish] } as object
    const { credential } = await prepareCredential(given)
    expect((await validateCredential(credential)).problems).toEqual([])
    expect(JSON.stringify(credential)).not.toContain('"español"')
  })

  test('one that is sealed', async () => {
    const { sign } = await startAuthority()
    await expectError(prepareCredential(await sign()), 'already-sealed')
  })
})

test('what nobody can know is not made up', async () => {
  const { credential } = await prepareCredential(own((given) => delete given.issuer))
  const { problems } = await validateCredential(credential)
  expect(problems.map(({ property }) => property)).toContain('issuer')
  const { sign } = await startAuthority()
  await expectError(sign({}, credential), 'credential-not-valid')
})

describe('the languages of the diploma', () => {
  const titled = (title: Record<string, string>): Own =>
    own(({ credentialSubject }) => {
      credentialSubject.hasClaim = { ...credentialSubject.hasClaim, title }
    })

  test.for([
    [{ es: 'Taller', en: 'Workshop' }, ['SPA', 'ENG']],
    [{ es: 'Taller', fr: 'Atelier' }, ['SPA']],
  ] as const)('%j', async ([title, drawn]) => {
    const { credential } = await prepareCredential(titled(title as Record<string, string>))
    expect(languagesDrawn(credential)).toEqual(drawn)
    expect((await validateCredential(credential)).valid).toBe(true)
  })

  test('in one that we do not speak, there is also one', async () => {
    const french = JSON.parse(ownText.replaceAll('"es":', '"fr":')) as Own
    const { credential } = await prepareCredential(french)
    expect(languagesDrawn(credential)).toEqual(['FRA'])
    expect((await validateCredential(credential)).valid).toBe(true)
  })

  test('the ones that it says, and not the ones that it happens to have', async () => {
    const given = titled({ es: 'Taller', en: 'Workshop' })
    const { primaryLanguage } = displayOf(example())
    given.displayParameter = { type: 'DisplayParameter', language: primaryLanguage } as object
    expect(languagesDrawn((await prepareCredential(given)).credential)).toEqual(['SPA'])
  })
})

describe('so that it can be revoked', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-prepare-'))
  afterAll(() => rm(directory, { recursive: true }))
  const list = 'https://example.org/estado.jsonld'
  const open = () => openStatusRegister(join(directory, 'register.jsonl'), list)

  test('it has a place in the list, and always the same one', async () => {
    const status = await open()
    const given = own((credential) => (credential['id'] = 'urn:credential:one'))
    const { credential, added } = await prepareCredential(given, { status })
    expect(added).toContain('credentialStatus')
    expect(credential.credentialStatus).toMatchObject({ statusListCredential: list })
    expect((await validateCredential(credential)).problems).toEqual([])
    const again = await prepareCredential(given, { status: await open() })
    expect(again.credential.credentialStatus).toEqual(credential.credentialStatus)
    expect((await open()).assigned).toBe(1)
  })

  test('one that already says where is left as it is', async () => {
    const status = await open()
    const { credential } = await prepareCredential(own(), { status })
    const before = status.assigned
    expect((await prepareCredential(credential, { status })).added).toEqual([])
    expect(status.assigned).toBe(before)
  })
})
