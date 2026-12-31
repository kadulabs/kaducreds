import type { Certificate } from './certificates.ts'
import { subjectOf } from './certificates.ts'
import { readCredential } from './elm/credential.ts'
import { compareIssuer, textOf } from './elm/issuer.ts'
import { validateCredential } from './elm/validate.ts'
import { KaducredsError } from './errors.ts'
import type { SealKey } from './keys/key.ts'
import { type Level, type SealedDocument, seal } from './seal/jades.ts'

/** A qualified service of timestamps that does not ask for an account. */
export const DEFAULT_TIMESTAMP_URL = 'http://timestamp.sectigo.com/qualified'
/** The European Commission asks for `LT` or `LTA` to put a credential in the Europass wallet. */
export const DEFAULT_LEVEL: Level = 'LTA'

export interface SignOptions {
  key: SealKey
  level?: Level | undefined
  timestampUrl?: string | undefined
  /** Do not look at what is sealed. A seal cannot be taken back, so it is only for tests. */
  skipChecks?: boolean | undefined
}

/**
 * Seal a credential. Before, it checks what cannot be corrected afterwards: that it follows the European model, and that
 * who issues it is who seals it.
 */
export async function signCredential(
  content: Uint8Array | string | object,
  { key, level = DEFAULT_LEVEL, timestampUrl = DEFAULT_TIMESTAMP_URL, skipChecks = false }: SignOptions,
): Promise<SealedDocument> {
  const { credential, sealed } = readCredential(content)
  if (sealed) throw new KaducredsError('already-sealed')
  if (!skipChecks) {
    const { valid, problems } = await validateCredential(credential)
    if (!valid) throw new KaducredsError('credential-not-valid', { problems })
    assertIssuer(credential.issuer, key.chain[0])
  }
  return seal(credential, { key, level, timestampUrl })
}

function assertIssuer(issuer: unknown, certificate: Certificate): void {
  if (compareIssuer(issuer, certificate) !== 'different') return
  const { organization, organizationId, name } = subjectOf(certificate)
  const declared = textOf((issuer as { legalName?: unknown }).legalName) ?? '?'
  throw new KaducredsError('issuer-not-of-the-seal', {
    issuer: declared,
    seal: organization ?? name,
    sealId: organizationId,
  })
}
