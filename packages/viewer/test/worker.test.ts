import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Verification } from 'kaducreds'
import { afterAll, expect, test } from 'vitest'
import { example, startAuthority } from '../../kaducreds/test/support.ts'
import type { Sent } from '../src/api.ts'
import { createChecker } from '../src/server/checker.ts'

const directory = await mkdtemp(join(tmpdir(), 'kaducreds-viewer-'))
const authority = await startAuthority()
const root = join(directory, 'root.pem')
await writeFile(root, authority.pki.root.certificate.toString('pem'))
const checker = createChecker({
  worker: { roots: [root], europeanLists: false, cacheDirectory: directory },
  threads: 1,
  onFailure: (error) => expect.fail(String(error)),
})
afterAll(async () => {
  await checker.close()
  await rm(directory, { recursive: true })
})

const check = (content: string | object) =>
  checker.check(Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)))

async function resultOf(content: object): Promise<Sent<Verification>> {
  const answer = await check(content)
  if ('refusal' in answer) throw new Error(answer.refusal)
  return JSON.parse(answer.checked)
}

test('says what the library says', async () => {
  const document = await authority.sign()
  const result = await resultOf(document)
  const { credential, checks } = await authority.verify(document)
  expect(result.result).toBe('verified')
  expect(result.credential).toEqual(credential)
  expect(result.checks.seal.details.sealedAt).toBe(checks.seal.details.sealedAt?.toISOString())
})

test('says it of one that somebody has changed', async () => {
  const document = await authority.sign()
  const changed = { ...document, payload: document.payload.replace('Marcos', 'Marcas') }
  const { result, checks } = await resultOf(changed)
  expect([result, checks.seal.code]).toEqual(['rejected', 'broken'])
})

test('refuses what is not a credential, and goes on', async () => {
  const deep = JSON.parse(`${'{"a":'.repeat(3000)}1${'}'.repeat(3000)}`)
  expect([
    await check('%PDF-1.7'),
    await check({ a: 1 }),
    await check({ ...example(), deep }),
    (await resultOf(example())).checks.seal.code,
  ]).toEqual([
    { refusal: 'not-json' },
    { refusal: 'not-a-credential' },
    { refusal: 'too-deep' },
    'not-sealed',
  ])
})
