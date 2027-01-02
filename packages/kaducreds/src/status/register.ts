import { randomInt } from 'node:crypto'
import { appendFile, readFile, stat } from 'node:fs/promises'
import { listOf } from '../elm/issuer.ts'
import { STATUS_CONTEXT } from '../elm/validate.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { SHORTEST_LIST, encodeList } from './bits.ts'
import { ENTRY_TYPE, LIST_TYPE } from './check.ts'

// Which place each credential has in the list of a university, and which ones are revoked. Without it, nobody could revoke any: it
// is the only file that has to be kept. It does not have anything of the students.
//
//   {"list":"https://example.org/estado.jsonld","size":131072}     the first line: of which list it is
//   {"id":"urn:credential:…","index":70114}                        a credential that is issued
//   {"revoked":"urn:credential:…","at":"2027-01-02T10:00:00.000Z"} one that is revoked

/** What a credential has to say so that anybody can ask if it is revoked. */
export interface StatusEntry {
  id: string
  type: string[]
  statusPurpose: 'revocation'
  statusListIndex: string
  statusListCredential: string
}

/** The list that is published, before saying whose it is and sealing it. */
export interface PlainStatusList {
  id: string
  type: string[]
  credentialSubject: {
    id: string
    type: 'BitstringStatusList'
    statusPurpose: 'revocation'
    encodedList: string
  }
}

export interface StatusRegister {
  /** Where the list is published. */
  readonly list: string
  /** How many credentials have a place. */
  readonly assigned: number
  readonly revoked: number
  has(id: string): boolean
  revokedSince(id: string): Date | undefined
  /** Give a place to a credential. It is already written when it answers. */
  assign(id: string): Promise<StatusEntry>
  /** The list as it is, or as it will be when these ones are also revoked. */
  listWith(alsoRevoked?: readonly string[]): PlainStatusList
  /** Write that they are revoked. Nobody knows it until the list is published. */
  revoke(ids: readonly string[], at?: Date): Promise<void>
}

interface Content {
  /** The bytes of the file when it was read. */
  bytes: number
  size: number
  places: Map<string, number>
  taken: Set<number>
  revoked: Map<string, Date>
}

/** Open the register of a list. If the file does not exist, it will when there is something to write. */
export async function openStatusRegister(file: string, list: string): Promise<StatusRegister> {
  let content = await readRegister(file, list)

  /** Another process can have written in it. */
  const refresh = async (): Promise<void> => {
    const bytes = await stat(file).then(
      ({ size }) => size,
      () => 0,
    )
    if (bytes !== content.bytes) content = await readRegister(file, list)
  }
  const add = async (...lines: object[]): Promise<void> => {
    const isNew = content.bytes === 0
    const all = isNew ? [{ list, size: content.size }, ...lines] : lines
    const text = all.map((line) => `${JSON.stringify(line)}\n`).join('')
    try {
      await appendFile(file, text)
    } catch (error) {
      throw new KaducredsError('status-register-failed', { file, reason: reasonOf(error) })
    }
    content.bytes += Buffer.byteLength(text)
  }
  const placeOf = (id: string): number => {
    const place = content.places.get(id)
    if (place === undefined) throw new KaducredsError('status-not-in-register', { id })
    return place
  }

  return {
    list,
    get assigned() {
      return content.places.size
    },
    get revoked() {
      return content.revoked.size
    },
    has: (id) => content.places.has(id),
    revokedSince: (id) => content.revoked.get(id),
    async assign(id) {
      await refresh()
      let index = content.places.get(id)
      if (index === undefined) {
        index = freePlace(content, list)
        await add({ id, index })
        content.places.set(id, index)
        content.taken.add(index)
      }
      return {
        id: `${list}#${index}`,
        // The first one is for the rules of the European model, and the second one is the one of the W3C.
        type: ['CredentialStatus', ENTRY_TYPE],
        statusPurpose: 'revocation',
        statusListIndex: String(index),
        statusListCredential: list,
      }
    },
    listWith: (alsoRevoked = []) => ({
      id: list,
      type: ['VerifiableCredential', LIST_TYPE],
      credentialSubject: {
        id: `${list}#list`,
        type: 'BitstringStatusList',
        statusPurpose: 'revocation',
        encodedList: encodeList([...content.revoked.keys(), ...alsoRevoked].map(placeOf), content.size),
      },
    }),
    async revoke(ids, at = new Date()) {
      await refresh()
      ids.forEach(placeOf)
      const missing = [...new Set(ids)].filter((id) => !content.revoked.has(id))
      if (missing.length === 0) return
      await add(...missing.map((id) => ({ revoked: id, at: at.toISOString() })))
      for (const id of missing) content.revoked.set(id, at)
    },
  }
}

/** The credential, that says now where to ask if it is revoked. */
export async function withStatus<Any extends { '@context'?: unknown; id: string }>(
  credential: Any,
  register: StatusRegister,
): Promise<Any & { '@context': unknown[]; credentialStatus: StatusEntry }> {
  const contexts = listOf(credential['@context'])
  return {
    ...credential,
    '@context': contexts.includes(STATUS_CONTEXT) ? contexts : [...contexts, STATUS_CONTEXT],
    credentialStatus: await register.assign(credential.id),
  }
}

/** By chance: in order, who has two credentials would know which one was issued before, and how many there are. */
function freePlace({ size, taken }: Content, list: string): number {
  if (taken.size >= size) throw new KaducredsError('status-list-full', { list, size })
  for (;;) {
    const index = randomInt(size)
    if (!taken.has(index)) return index
  }
}

async function readRegister(file: string, list: string): Promise<Content> {
  const content: Content = {
    bytes: 0,
    size: SHORTEST_LIST,
    places: new Map(),
    taken: new Set(),
    revoked: new Map(),
  }
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return content
    throw new KaducredsError('status-register-failed', { file, reason: reasonOf(error) })
  }
  if (text === '') return content
  content.bytes = Buffer.byteLength(text)
  const lines = text.split('\n')
  // The last one is finished too: if not, the next one would be written in the same line.
  const isFinished = lines.pop() === ''
  for (const [number, line] of lines.entries()) {
    const isRight = number === 0 ? readFirst(line, content) : readLine(line, content)
    if (isRight === false) throw new KaducredsError('status-register-wrong', { file, line: number + 1 })
    if (typeof isRight === 'string' && isRight !== list)
      throw new KaducredsError('status-register-of-another', { file, list, other: isRight })
  }
  if (!isFinished) throw new KaducredsError('status-register-wrong', { file, line: lines.length + 1 })
  return content
}

/** Of which list it is, or `false` if it is not understood. */
function readFirst(line: string, content: Content): string | false {
  const { list, size } = parse(line)
  if (typeof list !== 'string' || !Number.isInteger(size) || Number(size) < SHORTEST_LIST) return false
  content.size = Number(size)
  return list
}

function readLine(line: string, { size, places, taken, revoked }: Content): boolean {
  const { id, index, revoked: one, at } = parse(line)
  if (typeof id === 'string' && Number.isInteger(index)) {
    const place = Number(index)
    // Two in the same place would be revoked together.
    if (place < 0 || place >= size || taken.has(place) || places.has(id)) return false
    places.set(id, place)
    taken.add(place)
    return true
  }
  const date = new Date(String(at))
  if (typeof one !== 'string' || !places.has(one) || Number.isNaN(date.getTime())) return false
  revoked.set(one, date)
  return true
}

function parse(line: string): Record<string, unknown> {
  try {
    return Object(JSON.parse(line))
  } catch {
    return {}
  }
}
