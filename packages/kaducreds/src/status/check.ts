import type { Certificate } from '../certificates.ts'
import { type Credential, readCredential } from '../elm/credential.ts'
import { isSameOrganization, listOf } from '../elm/issuer.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { request } from '../http.ts'
import type { SealedDocument } from '../seal/jades.ts'
import type { TrustSource } from '../trust/trust.ts'
import { isMarked } from './bits.ts'

/** Why it is not known if a credential is revoked. */
export type WhyNotChecked =
  /** Without a good seal, the address is of a stranger, and it is not visited. */
  | 'seal-not-trusted'
  /** It says it in a way that is not the one of the W3C. */
  | 'type-unknown'
  | 'offline'
  | 'list-unavailable'
  /** What is in that address is not a list of who issued the credential, or does not have it. */
  | 'list-wrong'

export type StatusCode = 'without-status' | 'not-revoked' | 'revoked' | 'suspended' | 'not-checked'
export interface StatusDetails {
  type: string | undefined
  /** The address of the list where who issued it says which ones are revoked. */
  list?: string | undefined
  /** Only with `not-checked`. */
  why?: WhyNotChecked
  reason?: string | undefined
}
export interface StatusResult {
  state: 'ok' | 'failed' | 'unknown' | 'info'
  code: StatusCode
  details: StatusDetails
}

export const ENTRY_TYPE = 'BitstringStatusListEntry'
export const LIST_TYPE = 'BitstringStatusListCredential'

interface Entry {
  type?: string | string[]
  statusPurpose?: unknown
  statusListIndex?: unknown
  statusListCredential?: unknown
  statusSize?: unknown
}
interface List {
  type?: string | string[]
  statusPurpose?: string | string[]
  encodedList?: unknown
}

export interface StatusOptions {
  /** Who has sealed the credential, and why we trust in them. Nothing if we do not. */
  sealedBy: { certificate: Certificate; trust: TrustSource } | undefined
  /** Who has sealed a list, if its seal is right. */
  sealerOf(
    list: SealedDocument,
  ): Promise<{ certificate: Certificate } | { state: 'failed' | 'unknown'; code: string }>
  offline: boolean
  now: Date
}

class NotChecked extends Error {
  readonly why: WhyNotChecked
  constructor(why: WhyNotChecked, reason = '') {
    super(reason)
    this.why = why
  }
}

/** Ask who issued a credential if it has revoked it. */
export async function checkStatus(credential: Credential, options: StatusOptions): Promise<StatusResult> {
  // The European model only admits one.
  const [entry] = listOf(credential.credentialStatus as Entry | Entry[] | undefined)
  if (!entry) return { state: 'info', code: 'without-status', details: { type: undefined } }
  const { statusListCredential: list } = entry
  const details: StatusDetails = {
    type: listOf(entry.type).join(', '),
    list: typeof list === 'string' ? list : undefined,
  }
  try {
    const code = await ask(entry, options)
    return { state: code === 'not-revoked' ? 'ok' : 'failed', code, details }
  } catch (error) {
    if (!(error instanceof NotChecked)) throw error
    const { why, message: reason } = error
    return {
      // What is wrong is already said, and it is the seal.
      state: why === 'seal-not-trusted' ? 'info' : 'unknown',
      code: 'not-checked',
      details: { ...details, why, ...(reason && { reason }) },
    }
  }
}

async function ask(
  entry: Entry,
  { sealedBy, sealerOf, offline, now }: StatusOptions,
): Promise<'not-revoked' | 'revoked' | 'suspended'> {
  const { statusPurpose: purpose, statusListCredential: url, statusListIndex: index, statusSize = 1 } = entry
  if (!sealedBy) throw new NotChecked('seal-not-trusted')
  const isKnown = listOf(entry.type).includes(ENTRY_TYPE) && statusSize === 1
  if (!isKnown || (purpose !== 'revocation' && purpose !== 'suspension')) throw new NotChecked('type-unknown')
  if (offline) throw new NotChecked('offline')
  if (!canBeAsked(url, sealedBy.trust)) throw new NotChecked('list-wrong', String(url))

  const document = await bring(url)
  try {
    const { credential: list, sealed } = readCredential(document)
    if (!sealed) throw new Error('not-sealed')
    const sealer = await sealerOf(sealed)
    if ('state' in sealer)
      throw new NotChecked(sealer.state === 'unknown' ? 'list-unavailable' : 'list-wrong', sealer.code)
    if (!isSameOrganization(sealer.certificate, sealedBy.certificate))
      throw new Error(sealer.certificate.subject)
    const marked = isMarked(listIn(list, { url, purpose, now }).encodedList, index)
    return marked ? (purpose === 'revocation' ? 'revoked' : 'suspended') : 'not-revoked'
  } catch (error) {
    if (error instanceof NotChecked) throw error
    throw new NotChecked('list-wrong', reasonOf(error))
  }
}

/** A list that has just been published, looked at from a computer whose clock is behind. */
const CLOCKS_DIFFER = 5 * 60 * 1000

/** The list that is for that, and that is of today. */
function listIn(
  credential: Credential,
  { url, purpose, now }: { url: string; purpose: string; now: Date },
): List {
  const { id = url, type, validFrom, validUntil } = credential
  if (!listOf(type).includes(LIST_TYPE)) throw new Error(`type: ${String(type)}`)
  // If not, who keeps the web could put the list of other credentials of the same university.
  if (id !== url) throw new Error(`id: ${String(id)}`)
  if (validFrom && !(new Date(validFrom).getTime() <= now.getTime() + CLOCKS_DIFFER))
    throw new Error(`validFrom: ${validFrom}`)
  if (validUntil && !(new Date(validUntil) >= now)) throw new Error(`validUntil: ${validUntil}`)
  const list = credential.credentialSubject as List
  if (!listOf(list?.statusPurpose).includes(purpose)) throw new Error('statusPurpose')
  return list
}

/**
 * Only a web with HTTPS. In this machine, only for who is testing with an authority of their own: if not, anybody with a real
 * seal could make a server visit what only it can see.
 */
export function canBeAsked(url: unknown, trust: TrustSource): url is string {
  if (typeof url !== 'string' || !URL.canParse(url)) return false
  const { protocol, hostname } = new URL(url)
  if (protocol === 'https:') return true
  return (
    protocol === 'http:' && trust.kind === 'configuration' && ['127.0.0.1', 'localhost'].includes(hostname)
  )
}

/** The standard asks for keeping them: so, who issued them does not know each time that somebody checks one. */
const KEPT_FOR = 5 * 60 * 1000
const MOST_KEPT = 200
const MOST_BYTES = 20_000_000
const kept = new Map<string, { document: Promise<Buffer>; at: number }>()

async function bring(url: string): Promise<Buffer> {
  const before = kept.get(url)
  if (before && Date.now() - before.at < KEPT_FOR) return before.document
  kept.delete(url)
  if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!)
  const document = request(url, { maxBytes: MOST_BYTES, redirect: 'manual' }).catch((error: unknown) => {
    // The next one tries it again.
    kept.delete(url)
    throw new NotChecked(
      'list-unavailable',
      error instanceof KaducredsError ? error.message : reasonOf(error),
    )
  })
  kept.set(url, { document, at: Date.now() })
  return document
}
