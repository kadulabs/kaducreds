import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { derOf } from '../src/certificates.ts'
import { createTestPki } from '../src/test-seal/pki.ts'
import { europeanLists, readList, wasInForce } from '../src/trust/european-lists.ts'
import { expectError } from './support.ts'

const pages: Record<string, string> = {}
let requests: string[] = []
const server = createServer((incoming, response) => {
  requests.push(incoming.url!)
  const page = pages[incoming.url!]
  response.writeHead(page === undefined ? 500 : 200).end(page)
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
const cacheDirectory = await mkdtemp(join(tmpdir(), 'kaducreds-lists-'))
afterAll(async () => {
  server.closeAllConnections()
  server.close()
  await rm(cacheDirectory, { recursive: true })
})

const pki = await createTestPki(base)
const encoded = derOf(pki.root.certificate).toString('base64')
const pointer = (country: string, url: string, type = 'application/vnd.etsi.tsl+xml'): string => `
  <OtherTSLPointer>
    <TSLLocation>${url}</TSLLocation>
    <AdditionalInformation>
      <OtherInformation><SchemeTerritory>${country}</SchemeTerritory></OtherInformation>
      <OtherInformation><ns3:MimeType>${type}</ns3:MimeType></OtherInformation>
    </AdditionalInformation>
  </OtherTSLPointer>`
const listOfLists = (...pointers: string[]): string =>
  `<TrustServiceStatusList><SchemeInformation>${pointers.join('')}</SchemeInformation></TrustServiceStatusList>`

const STATUS = 'http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus'
const service = (type: string, status: string, since: string, rest = ''): string => `
  <tsl:TSPService>
    <tsl:ServiceInformation>
      <tsl:ServiceTypeIdentifier>http://uri.etsi.org/TrstSvc/Svctype/${type}</tsl:ServiceTypeIdentifier>
      <tsl:ServiceName><tsl:Name xml:lang="es">Certificados &amp; sellos</tsl:Name></tsl:ServiceName>
      <tsl:ServiceDigitalIdentity>
        <tsl:DigitalId><tsl:X509Certificate>${encoded}</tsl:X509Certificate></tsl:DigitalId>
        <tsl:DigitalId><tsl:X509Certificate>bm90IGEgY2VydGlmaWNhdGU=</tsl:X509Certificate></tsl:DigitalId>
      </tsl:ServiceDigitalIdentity>
      <tsl:ServiceStatus>${STATUS}/${status}</tsl:ServiceStatus>
      <tsl:StatusStartingTime>${since}</tsl:StatusStartingTime>
    </tsl:ServiceInformation>${rest}
  </tsl:TSPService>`
const HISTORY = `
    <tsl:ServiceHistory>
      <tsl:ServiceHistoryInstance>
        <tsl:ServiceTypeIdentifier>http://uri.etsi.org/TrstSvc/Svctype/CA/QC</tsl:ServiceTypeIdentifier>
        <tsl:ServiceStatus>${STATUS}/granted</tsl:ServiceStatus>
        <tsl:StatusStartingTime>2018-01-01T00:00:00Z</tsl:StatusStartingTime>
      </tsl:ServiceHistoryInstance>
    </tsl:ServiceHistory>`
const COUNTRY = `<?xml version="1.0"?>
<tsl:TrustServiceStatusList xmlns:tsl="http://uri.etsi.org/02231/v2#">
  <tsl:TrustServiceProviderList>
    <tsl:TrustServiceProvider>
      <tsl:TSPInformation><tsl:TSPName><tsl:Name xml:lang="es">Prestador de Ejemplo</tsl:Name></tsl:TSPName></tsl:TSPInformation>
      <tsl:TSPServices>
        ${service('CA/QC', 'withdrawn', '2022-01-01T00:00:00Z', HISTORY)}
        ${service('TSA/QTST', 'granted', '2020-01-01T00:00:00Z')}
        ${service('Certstatus/OCSP', 'granted', '2020-01-01T00:00:00Z')}
      </tsl:TSPServices>
    </tsl:TrustServiceProvider>
  </tsl:TrustServiceProviderList>
</tsl:TrustServiceStatusList>`

beforeEach(() => {
  pages['/lists.xml'] = listOfLists(
    pointer('ES', `${base}/es.pdf`, 'application/pdf'),
    pointer('ES', `${base}/es.xml`),
    pointer('SK', 'http://example.org/sk.xml'),
  )
  pages['/es.xml'] = COUNTRY
  requests = []
})

test('the services that issue certificates and timestamps, with who gives them and since when', () => {
  const [certificates, timestamps, ...others] = readList(COUNTRY)
  expect(others).toEqual([])
  expect(certificates).toMatchObject({
    kind: 'certificates',
    provider: 'Prestador de Ejemplo',
    name: 'Certificados & sellos',
  })
  expect(timestamps!.kind).toBe('timestamps')
  // The one that cannot be read does not prevent using the other one.
  expect(certificates!.certificates.map(({ subject }) => subject)).toEqual([pki.root.certificate.subject])
  const wasAt = (date: string): boolean => wasInForce(certificates!, new Date(date))
  expect(['2017-06-01', '2020-06-01', '2023-06-01'].map(wasAt)).toEqual([false, true, false])
})

test('the list of a country is found in the list of lists, and asked for only once', async () => {
  const lists = europeanLists({ url: `${base}/lists.xml` })
  const [found] = await Promise.all([lists.country('ES'), lists.country('ES')])
  expect(found?.url).toBe(`${base}/es.xml`)
  expect(found?.services).toHaveLength(2)
  expect(await lists.country('XX')).toBeUndefined()
  expect(requests).toEqual(['/lists.xml', '/es.xml'])
})

test('a list that does not come by HTTPS is not used: anybody in the way could change it', async () => {
  const lists = europeanLists({ url: `${base}/lists.xml` })
  const error = await expectError(lists.country('SK'), 'lists-unavailable')
  expect(error.message).toContain('no usa HTTPS')
})

test('a failure is not remembered', async () => {
  const lists = europeanLists({ url: `${base}/lists.xml` })
  delete pages['/es.xml']
  await expectError(lists.country('ES'), 'lists-unavailable')
  pages['/es.xml'] = COUNTRY
  expect((await lists.country('ES'))?.services).toHaveLength(2)
})

test('they are kept in a directory, that is used without a network and when they do not answer', async () => {
  const options = { url: `${base}/lists.xml`, cacheDirectory }
  await expectError(europeanLists(options).country('ES', { offline: true }), 'lists-unavailable')
  await europeanLists(options).country('ES')
  requests = []
  expect((await europeanLists(options).country('ES', { offline: true }))?.services).toHaveLength(2)
  expect(requests).toEqual([])

  // Too old: it asks again, but an old copy is better than nothing.
  const old = new Date(Date.now() - 24 * 60 * 60 * 1000)
  for (const file of await readdir(cacheDirectory)) await utimes(join(cacheDirectory, file), old, old)
  delete pages['/lists.xml']
  delete pages['/es.xml']
  expect((await europeanLists(options).country('ES'))?.services).toHaveLength(2)
  expect(requests).toEqual(['/lists.xml', '/es.xml'])
})

test('a page that is not a list does not leave a country without providers in silence', async () => {
  pages['/lists.xml'] = '<html>Mantenimiento</html>'
  await expect(europeanLists({ url: `${base}/lists.xml` }).country('ES')).rejects.toThrow('OtherTSLPointer')
})
