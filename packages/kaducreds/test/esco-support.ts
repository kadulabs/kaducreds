import { mkdtemp, rm } from 'node:fs/promises'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'
import { type Esco, openEsco } from '../src/esco.ts'
import type { Programme } from '../src/programme/schema.ts'
import { programmeText } from './programme-support.ts'

interface Concept {
  uri: string
  preferredLabel: Record<string, string>
}

const { occupations = [], learningOutcomes } = JSON.parse(programmeText) as Programme
const asConcept = ({ uri, label }: { uri: string; label: unknown }): Concept => ({
  uri,
  preferredLabel: { ...(label as Record<string, string>), de: 'Auf Deutsch' },
})
/** What the example cites, as if ESCO had nothing else. Its names are the official ones of the version 1.2.1. */
export const exampleConcepts = {
  skill: learningOutcomes.flatMap(({ esco = [] }) => esco).map(asConcept),
  occupation: occupations.map(asConcept),
}

export const skillUri = (number: number): string =>
  `http://data.europa.eu/esco/skill/00000000-0000-0000-0000-${String(number).padStart(12, '0')}`

export interface FakeEsco {
  url: string
  /** The query of each request. */
  received: Record<string, string>[]
  concepts: { skill: Concept[]; occupation: Concept[] }
  /** Something that changes what it answers: the status and the body. */
  answer:
    ((body: { total: number; _embedded: { results: Concept[] } }) => readonly [number, unknown]) | undefined
  close(): Promise<void>
}

/** The service of ESCO, as it answers, without the service. */
export async function startFakeEsco(): Promise<FakeEsco> {
  const fake: Omit<FakeEsco, 'url' | 'close'> = {
    received: [],
    concepts: structuredClone(exampleConcepts),
    answer: undefined,
  }
  const server: Server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://esco')
    const query = Object.fromEntries(searchParams)
    fake.received.push(query)
    const all = fake.concepts[query['type'] as 'skill' | 'occupation']
    const [limit, page] = [Number(query['limit']), Number(query['offset'])]
    const body = { total: all.length, _embedded: { results: all.slice(page * limit, (page + 1) * limit) } }
    const [status, content] = pathname === '/api/search' ? (fake.answer?.(body) ?? [200, body]) : [404, {}]
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(typeof content === 'string' ? content : JSON.stringify(content))
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  return Object.assign(fake, {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`,
    close: () => new Promise<void>((done) => void server.close(() => done())),
  })
}

/** Leave in a directory the copy that a computer has after the first time. */
export async function saveEscoCopy(cacheDirectory: string): Promise<Esco> {
  const service = await startFakeEsco()
  try {
    return await openEsco({ url: service.url, cacheDirectory })
  } finally {
    await service.close()
  }
}

export async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-esco-'))
  afterAll(() => rm(directory, { recursive: true }))
  return directory
}
