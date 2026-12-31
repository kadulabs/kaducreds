import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Certificate, certificateFrom } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { request } from '../http.ts'

/** The list of the European Commission, with the address of the list of each country. */
const LIST_OF_LISTS = 'https://ec.europa.eu/tools/lotl/eu-lotl.xml'
const XML_LIST = 'application/vnd.etsi.tsl+xml'
const SERVICE_KINDS: Record<string, TrustService['kind']> = {
  'http://uri.etsi.org/TrstSvc/Svctype/CA/QC': 'certificates',
  'http://uri.etsi.org/TrstSvc/Svctype/TSA/QTST': 'timestamps',
}
/** The last ones are from before the eIDAS regulation, which changed their names. */
const IN_FORCE = /\/(granted|undersupervision|accredited|supervisionincessation)$/
const HOUR = 60 * 60 * 1000

/** A service that a country supervises: one that issues qualified certificates, or qualified timestamps. */
export interface TrustService {
  kind: 'certificates' | 'timestamps'
  provider: string
  name: string
  certificates: Certificate[]
  /** From the oldest to the newest. */
  states: { inForce: boolean; since: Date }[]
}

export function wasInForce({ states }: TrustService, at: Date): boolean {
  return states.findLast(({ since }) => since <= at)?.inForce ?? false
}

export interface CountryList {
  url: string
  services: TrustService[]
}

export interface EuropeanLists {
  /** The services of a country, by its code of two letters. `undefined` if the country has no list. */
  country(code: string, options?: { offline?: boolean | undefined }): Promise<CountryList | undefined>
}

export interface EuropeanListsOptions {
  url?: string
  /** Where to keep them, because some take a while: the Spanish one has 3 MB. Without it, only in memory. */
  cacheDirectory?: string
  /** Until when a copy is right. */
  maxAge?: number
}

/**
 * The lists of trusted providers of the European countries. They are asked for by HTTPS to the official addresses. Their
 * own signature (XAdES) is not verified: docs/development/decisions.md
 */
export function europeanLists(options: EuropeanListsOptions = {}): EuropeanLists {
  const { url = LIST_OF_LISTS, cacheDirectory, maxAge = 12 * HOUR } = options
  const memory = new Map<string, { until: number; content: Promise<unknown> }>()

  async function get<Content>(
    address: string,
    read: (xml: string) => Content,
    offline: boolean,
  ): Promise<Content> {
    const known = memory.get(address)
    if (known && known.until > Date.now()) return known.content as Promise<Content>
    const content = getText(address, offline).then(read)
    memory.set(address, { until: Date.now() + maxAge, content })
    content.catch(() => memory.delete(address))
    return content
  }

  async function getText(address: string, offline: boolean): Promise<string> {
    const name = `${createHash('sha256').update(address).digest('hex').slice(0, 24)}.xml`
    const file = cacheDirectory && join(cacheDirectory, name)
    const age = file ? await ageOf(file) : undefined
    if (file && age !== undefined && age < maxAge) return readFile(file, 'utf8')
    try {
      if (offline) throw new KaducredsError('offline')
      if (!isSafe(address)) throw new KaducredsError('list-without-https', { url: address })
      const text = (await request(address, { timeout: 90_000 })).toString('utf8')
      if (cacheDirectory && file) await save(cacheDirectory, file, text)
      return text
    } catch (error) {
      // An old copy is better than nothing: a provider is seldom removed, and its state has a date.
      if (file && age !== undefined) return readFile(file, 'utf8')
      throw new KaducredsError('lists-unavailable', { url: address, reason: reasonOf(error) })
    }
  }

  return {
    async country(code, { offline = false } = {}) {
      const addresses = await get(url, readListOfLists, offline)
      const address = addresses[code]
      return address === undefined
        ? undefined
        : { url: address, services: await get(address, readList, offline) }
    },
  }
}

/** Without HTTPS, anybody in the way could add a provider. In this same machine there is nobody in the way. */
const isSafe = (address: string): boolean => /^(https:|http:\/\/127\.0\.0\.1[:/])/.test(address)

async function ageOf(file: string): Promise<number | undefined> {
  try {
    return Date.now() - (await stat(file)).mtimeMs
  } catch {
    return undefined
  }
}

/** Two programs can do it at the same time, and none of them can read half a file. */
async function save(directory: string, file: string, text: string): Promise<void> {
  const temporary = `${file}.${process.pid}`
  await mkdir(directory, { recursive: true })
  await writeFile(temporary, text)
  await rename(temporary, file)
}

// ---- reading them ---------------------------------------------------------------------------------------------------
// The elements that are needed are few and always the same. Only the prefix of their names changes: `tsl:`, `ns3:`…

const element = (name: string): string => String.raw`(?:[\w-]+:)?${name}`
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (text: string): string =>
  text.replaceAll(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, decimal, hexadecimal, name) =>
    name
      ? (ENTITIES[name] ?? all)
      : String.fromCodePoint(decimal ? Number(decimal) : Number.parseInt(hexadecimal, 16)),
  )

function textsOf(xml: string, name: string): string[] {
  const pattern = new RegExp(`<${element(name)}(?:\\s[^>]*)?>([^<]*)</${element(name)}>`, 'g')
  return [...xml.matchAll(pattern)].map((match) => decode(match[1]!).trim())
}
const textOf = (xml: string, name: string): string | undefined => textsOf(xml, name)[0]
const blocksOf = (xml: string, name: string): string[] =>
  xml.split(new RegExp(`<${element(name)}(?:\\s[^>]*)?>`)).slice(1)

/** The address of the list of each country. Many publish it as a PDF too. */
export function readListOfLists(xml: string): Record<string, string> {
  const addresses: Record<string, string> = {}
  for (const pointer of blocksOf(xml, 'OtherTSLPointer')) {
    const code = textOf(pointer, 'SchemeTerritory')
    const url = textOf(pointer, 'TSLLocation')
    if (code && url && textOf(pointer, 'MimeType') === XML_LIST) addresses[code] ??= url
  }
  if (Object.keys(addresses).length === 0) throw new Error('OtherTSLPointer')
  return addresses
}

/** The services of the list of a country that issue certificates or timestamps. */
export function readList(xml: string): TrustService[] {
  return blocksOf(xml, 'TrustServiceProvider').flatMap((provider) =>
    blocksOf(provider, 'TSPService').flatMap((service): TrustService[] => {
      const [current = '', history = ''] = service.split(new RegExp(`<${element('ServiceHistory')}>`))
      const kind = SERVICE_KINDS[textOf(current, 'ServiceTypeIdentifier') ?? '']
      if (!kind) return []
      const states = [current, ...blocksOf(history, 'ServiceHistoryInstance')]
        .map((block) => ({
          inForce: IN_FORCE.test(textOf(block, 'ServiceStatus') ?? ''),
          since: new Date(textOf(block, 'StatusStartingTime') ?? Number.NaN),
        }))
        .filter(({ since }) => !Number.isNaN(since.getTime()))
        .toSorted((one, other) => one.since.getTime() - other.since.getTime())
      const certificates = textsOf(current, 'X509Certificate').flatMap((text) => {
        try {
          return [certificateFrom(Buffer.from(text, 'base64'))]
        } catch {
          return [] // One that cannot be read does not prevent the others from being used.
        }
      })
      const [providerName = '', name = ''] = [textOf(provider, 'Name'), textOf(current, 'Name')]
      return [{ kind, provider: providerName, name, certificates, states }]
    }),
  )
}
