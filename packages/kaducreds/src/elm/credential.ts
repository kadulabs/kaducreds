import { KaducredsError } from '../errors.ts'
import { type SealedDocument, isSealed } from '../seal/jades.ts'
import { listOf } from './issuer.ts'
import { contextUrls } from './validate.ts'

/** A European digital credential, in JSON-LD. Only the properties that are used here have a type. */
export interface Credential {
  '@context'?: unknown
  type?: string | string[]
  issuer?: unknown
  credentialSubject?: unknown
  credentialStatus?: unknown
  displayParameter?: { title?: unknown }
  validFrom?: string
  validUntil?: string
  expirationDate?: string
  [property: string]: unknown
}

export interface CredentialFile {
  credential: Credential
  sealed: SealedDocument | undefined
  /** It is in the form that the web issuer of Europass reads. */
  draft: boolean
}

/** A real one has less than twenty. With thousands, the libraries that look at it run out of memory and never answer. */
const MOST_LEVELS = 100
const TYPES = ['VerifiableCredential', 'EuropeanDigitalCredential']
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parse(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new KaducredsError('file-not-json')
  }
}

/**
 * Read a credential, sealed or not. It can also be a draft for the web issuer of Europass: `{ "credential": … }`, without
 * the `@context` that the issuer adds.
 */
export function readCredential(content: Uint8Array | string | object): CredentialFile {
  const isText = typeof content === 'string' || content instanceof Uint8Array
  const document = isText
    ? parse(typeof content === 'string' ? content : Buffer.from(content).toString('utf8'))
    : content
  if (isSealed(document))
    return { credential: assertCredential(parse(document.payload)), sealed: document, draft: false }
  const draft = isObject(document) && isObject(document['credential'])
  const credential = assertCredential(draft ? document['credential'] : document)
  return {
    credential: draft ? { '@context': contextUrls, ...credential } : credential,
    sealed: undefined,
    draft,
  }
}

export const isCredential = (value: unknown): value is Credential =>
  isObject(value) && listOf(value['type'] as string | string[]).some((type) => TYPES.includes(type))

function assertCredential(value: unknown): Credential {
  if (!isCredential(value)) throw new KaducredsError('not-a-credential')
  if (isTooDeep(value)) throw new KaducredsError('credential-too-deep', { most: MOST_LEVELS })
  return value
}

/** Level by level, and not with a function that calls itself: that one would also fail. */
function isTooDeep(value: unknown): boolean {
  let level: unknown[] = [value]
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MOST_LEVELS) return true
    level = level.flatMap((one) => (typeof one === 'object' && one !== null ? Object.values(one) : []))
  }
  return false
}
