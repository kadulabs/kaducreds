import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Static, Type } from 'typebox'
import { Value } from 'typebox/value'
import { isSafe, saveCopy } from './cache.ts'
import { object } from './data/fields.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { request } from './http.ts'
import { type Language, languages } from './languages.ts'

// ESCO: the European classification of skills and occupations.

/** The version in force. It is always said: if not, the service answers with the first one, of 2017. */
export const ESCO_VERSION = 'v1.2.1'
/** The official page to download it asks for an email, and sends the link there. This has the same. */
const ESCO_API = 'https://ec.europa.eu/esco/api'
const PAGE = 1000

/** What the university decides, in its configuration. */
export const EscoSchema = object('escoCheck', {
  check: Type.Optional(Type.Boolean()),
  version: Type.Optional(Type.String({ pattern: String.raw`^v\d+(\.\d+)*$` })),
})
export type EscoConfig = Static<typeof EscoSchema>

export interface Esco {
  version: string
  /** The official names of a skill or an occupation. `undefined` if ESCO does not have that address. */
  namesOf(uri: string): EscoNames | undefined
}
export type EscoNames = Readonly<Partial<Record<Language, string>>>

export interface EscoOptions {
  version?: string | undefined
  url?: string
  /** Where to keep it. A version does not change, so it is downloaded once. Without it, each time. */
  cacheDirectory?: string
  /** It takes some seconds. */
  onDownload?: (version: string) => void
}

const Names = Type.Object(Object.fromEntries(languages.map((one) => [one, Type.String()])))
const Copy = Type.Record(Type.String(), Names, { minProperties: 1 })
const Page = Type.Object({
  total: Type.Integer({ minimum: 1 }),
  _embedded: Type.Object({
    results: Type.Array(Type.Object({ uri: Type.String(), preferredLabel: Names })),
  }),
})

/** The whole classification, from the copy of this machine or from the service of the European Commission. */
export async function openEsco(options: EscoOptions = {}): Promise<Esco> {
  const { version = ESCO_VERSION, url = ESCO_API, cacheDirectory, onDownload } = options
  // With another language, it would be another copy.
  const name = `esco-${version}-${languages.join('-')}.json`
  let names = cacheDirectory && (await readCopy(join(cacheDirectory, name)))
  if (!names) {
    onDownload?.(version)
    try {
      if (!isSafe(url)) throw new KaducredsError('list-without-https', { url })
      names = await download(url, version)
      if (cacheDirectory) await saveCopy(cacheDirectory, name, JSON.stringify(Object.fromEntries(names)))
    } catch (error) {
      throw new KaducredsError('esco-unavailable', { version, reason: reasonOf(error) })
    }
  }
  const known = names
  return { version, namesOf: (uri) => known.get(uri) }
}

async function readCopy(file: string): Promise<Map<string, EscoNames> | undefined> {
  try {
    const copy: unknown = JSON.parse(await readFile(file, 'utf8'))
    return Value.Check(Copy, copy) ? new Map(Object.entries(copy)) : undefined
  } catch {
    return undefined // It is not there yet, or it is damaged.
  }
}

async function download(url: string, version: string): Promise<Map<string, EscoNames>> {
  const names = new Map<string, EscoNames>()
  /** Page by page: it is a service of others, and it does not go faster with many at the same time. */
  const downloadAll = async (type: 'skill' | 'occupation'): Promise<number> => {
    for (let page = 0; ; page++) {
      const query = new URLSearchParams({
        type,
        selectedVersion: version,
        language: languages[0],
        full: 'false',
        limit: String(PAGE),
        offset: String(page),
      })
      const { total, _embedded } = readPage(await request(`${url}/search?${query}`, { timeout: 90_000 }))
      for (const { uri, preferredLabel } of _embedded.results)
        names.set(uri, Object.fromEntries(languages.map((one) => [one, preferredLabel[one]])))
      if ((page + 1) * PAGE >= total) return total
    }
  }
  const totals = await Promise.all([downloadAll('skill'), downloadAll('occupation')])
  // With half of it, the other half would seem wrong.
  if (names.size !== totals[0] + totals[1]) throw new KaducredsError('esco-not-understood')
  return names
}

function readPage(content: Buffer): Static<typeof Page> {
  let page: unknown
  try {
    page = JSON.parse(content.toString('utf8'))
  } catch {
    throw new KaducredsError('esco-not-understood') // In maintenance, a web page.
  }
  if (!Value.Check(Page, page)) throw new KaducredsError('esco-not-understood')
  return page
}
