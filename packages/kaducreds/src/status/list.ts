import { type Static, Type } from 'typebox'
import { subjectOf } from '../certificates.ts'
import { object } from '../data/fields.ts'
import { compareIssuer, textOf } from '../elm/issuer.ts'
import { KaducredsError } from '../errors.ts'
import type { Institution } from '../institution.ts'
import type { SealedDocument } from '../seal/jades.ts'
import { seal } from '../seal/jades.ts'
import { DEFAULT_LEVEL, DEFAULT_TIMESTAMP_URL, type SignOptions } from '../sign.ts'
import type { PlainStatusList } from './register.ts'

/** Where the university says which credentials are revoked. Without this, they do not say where to ask for it. */
export const StatusSchema = object('status', {
  // Without encryption, only in this machine.
  list: Type.String({
    pattern: String.raw`^(https://[^\s/?#@]+|http://(localhost|127\.0\.0\.1)(:\d+)?)/[^\s#]+$`,
  }),
  register: Type.Optional(Type.String({ pattern: '\\S' })),
})
export type StatusConfig = Static<typeof StatusSchema>

export interface StatusListOptions extends Omit<SignOptions, 'skipChecks'> {
  /** Whose list it is. Who verifies only believes the list of who sealed the credential. */
  institution: Pick<Institution, 'name' | 'taxId' | 'website'>
  /** When it is made. */
  now?: Date | undefined
}

/** Say whose a list is, and seal it. It is what has to be in its address. */
export async function sealStatusList(
  list: PlainStatusList,
  options: StatusListOptions,
): Promise<SealedDocument> {
  const {
    institution: { name, taxId, website },
    key,
    level = DEFAULT_LEVEL,
    timestampUrl = DEFAULT_TIMESTAMP_URL,
    now = new Date(),
  } = options
  const issuer = {
    legalName: typeof name === 'string' ? { es: name } : name,
    registration: { notation: taxId },
  }
  if (compareIssuer(issuer, key.chain[0]) === 'different') {
    const { organization, organizationId, name: person } = subjectOf(key.chain[0])
    throw new KaducredsError('status-list-not-of-the-seal', {
      institution: textOf(name) ?? '?',
      seal: organization ?? person,
      sealId: organizationId,
    })
  }
  const { id, type, credentialSubject } = list
  const document = {
    '@context': ['https://www.w3.org/ns/credentials/v2'],
    id,
    type,
    issuer: { id: website, name: textOf(name) },
    validFrom: now.toISOString().replace(/\.\d+Z$/, 'Z'),
    credentialSubject,
  }
  return seal(document, { key, level, timestampUrl })
}
