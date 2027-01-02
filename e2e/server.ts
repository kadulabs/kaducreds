import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { softwareKey } from '../packages/kaducreds/src/keys/key.ts'
import { signCredential } from '../packages/kaducreds/src/sign.ts'
import { type Identity, createTestPki, issueCertificate } from '../packages/kaducreds/src/test-seal/pki.ts'
import { startTestServices } from '../packages/kaducreds/src/test-seal/services.ts'

// The viewer, as in a university that only trusts in an authority made for this, and the credentials that the tests open.

const directory = process.env['E2E_FILES']!
await rm(directory, { recursive: true, force: true })
await mkdir(directory, { recursive: true })
const examples = new URL('../examples/', import.meta.url)
const text = await readFile(new URL('credential.jsonld', examples), 'utf8')
const pathOf = (path: string): string => fileURLToPath(new URL(path, import.meta.url))
type Json = Record<string, unknown>

const services = await startTestServices()
const pki = await createTestPki(services.base)
services.use(pki)

async function seal(
  name: string,
  credential: object,
  { certificate, key }: Identity = pki.seal,
): Promise<object> {
  const sealed = await signCredential(credential, {
    key: await softwareKey('e2e', key, [certificate, pki.root.certificate]),
    timestampUrl: services.timestampUrl,
    // Who deceives does not look at them.
    skipChecks: true,
  })
  await writeFile(join(directory, name), JSON.stringify(sealed))
  return sealed
}
const example = (changes: Json = {}): Json => ({ ...(JSON.parse(text) as Json), ...changes })
/** A whole degree, with the microcredentials that it has inside and a diploma of some pages. */
async function degree(): Promise<object> {
  const program = pathOf('../packages/kaducreds/src/cli/main.ts')
  const output = join(directory, 'issued')
  const inputs = [pathOf('../examples/programme.json'), pathOf('../examples/grades.csv')]
  await promisify(execFile)(process.execPath, [
    program,
    'issue',
    ...inputs,
    '--config',
    pathOf('../examples/kaducreds.json'),
    '--output',
    output,
  ])
  return JSON.parse(await readFile(join(output, '0002-COM.jsonld'), 'utf8')) as object
}
/** A real company, with its real seal. */
const company = (number: string): Promise<Identity> =>
  issueCertificate(pki.root, {
    subject: `C=ES, O=Academia Inventada, 2.5.4.97=VATES-${number}, CN=Sello de la Academia Inventada`,
    extensions: pki.seal.certificate.extensions.filter(({ type }) => type === '1.3.6.1.5.5.7.1.1'),
  })

const sealed = (await seal('authentic.jsonld', example())) as { payload: string }
await Promise.all([
  writeFile(
    join(directory, 'changed.jsonld'),
    JSON.stringify({ ...sealed, payload: sealed.payload.replaceAll('Marcos', 'Marcas') }),
  ),
  writeFile(join(directory, 'not-sealed.jsonld'), text),
  seal('expired.jsonld', example({ validUntil: '2026-12-20T00:00:00+01:00' })),
  company('B00000000').then((identity) => seal('of-another.jsonld', example(), identity)),
  // With the number of the university: who is behind has to be looked at by a person.
  company('Q0000000J').then((identity) => seal('other-name.jsonld', example(), identity)),
  degree().then((credential) => seal('degree.jsonld', credential)),
  writeFile(join(directory, 'diploma.pdf'), '%PDF-1.7\n'),
])

// A web where the university leaves the credentials of who wants to share them.
const published = createServer((request, response) => {
  const name = /^\/issued\/([\w-]+\.jsonld)$/.exec(request.url!)?.[1]
  readFile(join(directory, name ?? '-')).then(
    (content) => response.end(content),
    () => response.writeHead(404).end(),
  )
})
published.listen(0, '127.0.0.1')
await once(published, 'listening')
const source = `http://127.0.0.1:${(published.address() as AddressInfo).port}/issued/`
await writeFile(join(directory, 'source'), source)

await writeFile(join(directory, 'root.pem'), pki.root.certificate.toString('pem'))
await copyFile(new URL('logo.svg', examples), join(directory, 'logo.svg'))
const config = JSON.parse(await readFile(new URL('kaducreds.json', examples), 'utf8')) as Json
await writeFile(
  join(directory, 'kaducreds.json'),
  JSON.stringify({
    ...config,
    trust: { roots: ['root.pem'], europeanLists: false },
    viewer: { sources: [source] },
  }),
)
process.env['KADUCREDS_CONFIG'] = join(directory, 'kaducreds.json')
await import('../packages/viewer/src/server/main.ts')
