import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { softwareKey } from '../packages/kaducreds/src/keys/key.ts'
import { prepareCredential } from '../packages/kaducreds/src/prepare.ts'
import { signCredential } from '../packages/kaducreds/src/sign.ts'
import type { Institution } from '../packages/kaducreds/src/institution.ts'
import { sealStatusList } from '../packages/kaducreds/src/status/list.ts'
import { openStatusRegister } from '../packages/kaducreds/src/status/register.ts'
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

// A web where the university leaves the credentials of who wants to share them, and the list of the ones that it has revoked.
const published = createServer((request, response) => {
  const name = /^\/(status\.jsonld|issued\/[\w-]+\.jsonld)$/.exec(request.url!)?.[1]?.replace('issued/', '')
  readFile(join(directory, name ?? '-')).then(
    (content) => response.end(content),
    () => response.writeHead(404).end(),
  )
})
published.listen(0, '127.0.0.1')
await once(published, 'listening')
const web = `http://127.0.0.1:${(published.address() as AddressInfo).port}`
const source = `${web}/issued/`
await writeFile(join(directory, 'source'), source)

const config = JSON.parse(await readFile(new URL('kaducreds.json', examples), 'utf8')) as {
  institution: Institution
}
await copyFile(new URL('logo.svg', examples), join(directory, 'logo.svg'))
const status = { list: `${web}/status.jsonld`, register: 'status-register.jsonl' }
// Without ESCO: these tests cannot depend on a service of others.
const issuing = { ...config, status, esco: { check: false } }
await writeFile(join(directory, 'issue.json'), JSON.stringify(issuing))

const services = await startTestServices()
const pki = await createTestPki(services.base)
services.use(pki)

/** What is needed to seal in the name of somebody. */
const inTheNameOf = async ({ certificate, key }: Identity) => ({
  key: await softwareKey('e2e', key, [certificate, pki.root.certificate]),
  timestampUrl: services.timestampUrl,
})
async function seal(name: string, credential: object, who: Identity = pki.seal): Promise<object> {
  const sealed = await signCredential(credential, {
    ...(await inTheNameOf(who)),
    // Who deceives does not look at them.
    skipChecks: true,
  })
  await writeFile(join(directory, name), JSON.stringify(sealed))
  return sealed
}
const example = (changes: Json = {}): Json => ({ ...(JSON.parse(text) as Json), ...changes })
/** A whole degree, with the microcredentials that it has inside and a diploma of some pages. And another one that is revoked. */
async function issue(): Promise<void> {
  const program = pathOf('../packages/kaducreds/src/cli/main.ts')
  const output = join(directory, 'issued')
  const inputs = [pathOf('../examples/programme.json'), pathOf('../examples/grades.csv')]
  await promisify(execFile)(process.execPath, [
    program,
    'issue',
    ...inputs,
    '--config',
    join(directory, 'issue.json'),
    '--output',
    output,
  ])
  const read = async (name: string) =>
    JSON.parse(await readFile(join(output, name), 'utf8')) as { id: string }
  const revoked = await read('0001-COM-1.jsonld')
  const register = await openStatusRegister(join(directory, status.register), status.list)
  const list = register.listWith([revoked.id])
  const signer = await inTheNameOf(pki.seal)
  await writeFile(
    join(directory, 'status.jsonld'),
    JSON.stringify(await sealStatusList(list, { ...signer, institution: config.institution })),
  )
  await seal('degree.jsonld', await read('0002-COM.jsonld'))
  await seal('revoked.jsonld', revoked)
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
  readFile(new URL('own-credential.jsonld', examples)).then(async (content) =>
    seal('own.jsonld', (await prepareCredential(content)).credential),
  ),
  issue(),
  writeFile(join(directory, 'diploma.pdf'), '%PDF-1.7\n'),
])

await writeFile(join(directory, 'root.pem'), pki.root.certificate.toString('pem'))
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
