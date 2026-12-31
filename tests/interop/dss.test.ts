import { chmod, copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { componentsOf, examplePath, startAuthority } from '../../packages/kaducreds/test/support.ts'
import { type SealedDocument, levels } from '../../packages/kaducreds/src/seal/jades.ts'
import { saveTestPki } from '../../packages/kaducreds/src/test-seal/pki.ts'
import { buildImage, run, runImage } from './docker.ts'

// Our seals, verified by the library of the European Commission, and its seals, verified by us.

const { pki, services, sign, verify, keyOf } = await startAuthority()
let directory: string
let image: string

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-dss-'))
  await saveTestPki(pki, directory)
  image = await buildImage('dss')
})
afterAll(() => rm(directory, { recursive: true }))

const linesOf = (text: string): string[] => text.split('\n').filter(Boolean)
async function validate(documents: readonly SealedDocument[]): Promise<Record<string, unknown>[]> {
  const files = await Promise.all(
    documents.map(async (document, index) => {
      await writeFile(join(directory, `${index}.jsonld`), JSON.stringify(document))
      return `${index}.jsonld`
    }),
  )
  const output = await runImage(image, ['validate', 'root.pem', ...files], { directory })
  return linesOf(output).map((line) => JSON.parse(line))
}

test('it accepts our seals of all the levels, with RSA and with ECDSA', async () => {
  const ecdsa = await keyOf(pki.ecdsaSeal)
  const documents = [
    ...(await Promise.all(levels.map((level) => sign({ level })))),
    ...(await Promise.all(levels.map((level) => sign({ level, key: ecdsa })))),
  ]
  const expected = levels.map((level) => ({
    indication: 'TOTAL_PASSED',
    format: `JAdES-BASELINE-${level}`,
    intact: true,
    timestamps: { B: [], T: [true], LT: [true], LTA: [true, true] }[level],
    problems: [],
  }))
  expect(await validate(documents)).toEqual([...expected, ...expected])
})

test('it rejects the same changes as us', async () => {
  const document = await sign()
  const changed = { ...document, payload: document.payload.replace('Marcos', 'Marcas') }
  const [result] = await validate([changed])
  expect(result).toMatchObject({ indication: 'TOTAL_FAILED', intact: false })
  expect(await verify(changed)).toMatchObject({ result: 'rejected' })
})

test('we accept its seals of all the levels', async () => {
  await copyFile(examplePath, join(directory, 'credential.jsonld'))
  const p12 = ['pkcs12', '-export', '-inkey', 'seal.key.pem', '-in', 'seal.pem', '-out', 'seal.p12']
  await run('openssl', [...p12, '-passout', 'pass:test'], { cwd: directory })
  // Who reads it in the container is somebody else.
  await chmod(join(directory, 'seal.p12'), 0o644)
  const args = ['sign', 'root.pem', 'seal.p12', 'test', services.timestampUrl, 'credential.jsonld', ...levels]
  const documents = linesOf(await runImage(image, args, { directory })).map(
    (line) => JSON.parse(line) as SealedDocument,
  )
  expect(documents).toHaveLength(levels.length)
  for (const [index, document] of documents.entries()) {
    const { result, checks } = await verify(document)
    expect([result, checks.seal.details.level]).toEqual(['verified', levels[index]])
    expect(checks.seal.details.timestamps?.every(({ valid }) => valid)).toBe(true)
  }
  expect(componentsOf(documents.at(-1)!).some(({ arcTst }) => arcTst)).toBe(true)
})
