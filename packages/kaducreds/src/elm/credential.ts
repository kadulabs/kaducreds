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

function assertCredential(value: unknown): Credential {
  const types = isObject(value) ? listOf(value['type'] as string | string[]) : []
  if (!types.some((type) => TYPES.includes(type))) throw new KaducredsError('not-a-credential')
  return value as Credential
}
