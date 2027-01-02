import { type Certificate, type Subject, isValidAt, issuerNameOf, subjectOf } from './certificates.ts'
import { type Credential, readCredential } from './elm/credential.ts'
import { compareIssuer, listOf, textOf } from './elm/issuer.ts'
import { type Problem, validateCredential } from './elm/validate.ts'
import { reasonOf } from './errors.ts'
import { type Level, type SealContent, type SealedDocument, openSeal } from './seal/jades.ts'
import { type RevocationProof, askRevocation, checkCrl, checkOcsp } from './seal/revocation.ts'
import { type StatusCode, type StatusDetails, checkStatus } from './status/check.ts'
import { type EuropeanLists, europeanLists } from './trust/european-lists.ts'
import {
  type Qualification,
  type TrustResult,
  type TrustSource,
  findTrust,
  qualificationOf,
} from './trust/trust.ts'

/**
 * - `ok`: it has been checked, and it is right.
 * - `failed`: it is wrong.
 * - `unknown`: it could not be checked, for example because a service does not answer.
 * - `info`: something to know, that does not change the result.
 */
export type CheckState = 'ok' | 'failed' | 'unknown' | 'info'
export interface Check<Code extends string, Details = undefined> {
  state: CheckState
  code: Code
  details: Details
}

export interface SealTimestamp {
  kind: 'signature' | 'archive'
  valid: boolean | undefined
  date?: Date
  service?: string
  trusted?: boolean
  reason?: string
}

export interface SealDetails {
  signer: Subject
  certificateIssuer: string
  certificateValidFrom: Date
  certificateValidUntil: Date
  level: Level
  /** When it was sealed, if a timestamp in which we trust proves it. */
  sealedAt: Date | undefined
  /** When the seal says it, without any proof. */
  claimedDate: Date | undefined
  timestamps: SealTimestamp[]
  qualification: Qualification
  trust: TrustSource | undefined
  /** What the authority of the certificate says of it. `embedded` if it was inside the seal. */
  revocation: { date: Date; revokedSince?: Date; embedded: boolean } | undefined
  reason: string | undefined
}

export type SealCode =
  | 'sealed'
  | 'not-sealed'
  | 'draft'
  | 'malformed'
  | 'broken'
  | 'untrusted'
  | 'service-withdrawn'
  | 'lists-unavailable'
  | 'certificate-expired'
  | 'personal-certificate'
  | 'revoked'
  | 'revocation-unknown'

export interface Checks {
  /** It follows the European model. */
  format: Check<'valid' | 'not-valid', { problems: Problem[] }>
  /** Nobody has changed it, and we trust in the certificate of who has sealed it. */
  seal: Check<SealCode, Partial<SealDetails>>
  /** Who seals it is who the credential says that issues it. `not-proven` without a seal in which we trust. */
  issuer: Check<
    'same' | 'other-name' | 'different' | 'not-comparable' | 'not-proven',
    { issuer: string | undefined; seal: string | undefined }
  >
  /** Its dates. */
  validity: Check<'in-force' | 'expired' | 'not-yet', { from: Date | undefined; until: Date | undefined }>
  /** If who issued it has taken it back. */
  status: Check<StatusCode, StatusDetails>
  /** The accreditations that it says that the issuer has. Nobody checks them. */
  accreditation: Check<'declared' | 'without-accreditation', { titles: string[] }>
}

export interface Verification {
  /**
   * `verified` if everything has been checked and is right, `rejected` if something is wrong, and `undetermined` if
   * something could not be checked.
   */
  result: 'verified' | 'rejected' | 'undetermined'
  checks: Checks
  credential: Credential
}

export interface VerifyOptions {
  /** Certificates in which who verifies trusts, besides the European lists. */
  roots?: readonly Certificate[]
  /** `false` to trust only in `roots`. */
  lists?: EuropeanLists | false
  /** Without asking anything to the network: only with what is inside the seal, and with the lists that are kept. */
  offline?: boolean
  now?: Date
}

let defaultLists: EuropeanLists | undefined

/** Check a credential: what it says, who has sealed it, and if we can trust in it. */
export async function verifyCredential(
  content: Uint8Array | string | object,
  options: VerifyOptions = {},
): Promise<Verification> {
  const { credential, sealed, draft } = readCredential(content)
  const now = options.now ?? new Date()
  const [format, seal] = await Promise.all([
    checkFormat(credential),
    sealed ? checkSeal(sealed, { ...options, now }) : notSealed(draft),
  ])
  const { trust } = seal.check.details
  const status = await checkStatus(credential, {
    sealedBy:
      seal.check.state === 'ok' && seal.trusted && trust ? { certificate: seal.trusted, trust } : undefined,
    sealerOf: async (list) => {
      const { check, trusted } = await checkSeal(list, { ...options, now })
      if (check.state === 'ok' && trusted) return { certificate: trusted }
      return { state: check.state === 'unknown' ? 'unknown' : 'failed', code: check.code }
    },
    offline: options.offline ?? false,
    now,
  })
  const checks: Checks = {
    format,
    seal: seal.check,
    issuer: checkIssuer(credential, seal.trusted),
    validity: checkValidity(credential, now),
    status,
    accreditation: checkAccreditation(credential),
  }
  const states = Object.values(checks).map(({ state }) => state)
  const result = states.includes('failed')
    ? 'rejected'
    : states.includes('unknown')
      ? 'undetermined'
      : 'verified'
  return { result, checks, credential }
}

async function checkFormat(credential: Credential): Promise<Checks['format']> {
  const { valid, problems } = await validateCredential(credential)
  return { state: valid ? 'ok' : 'failed', code: valid ? 'valid' : 'not-valid', details: { problems } }
}

interface SealResult {
  check: Checks['seal']
  /** Only if we trust in it: anybody can make one that says that it is of a university. */
  trusted?: Certificate
}
const notSealed = (draft: boolean): SealResult => ({
  check: { state: 'failed', code: draft ? 'draft' : 'not-sealed', details: {} },
})

async function checkSeal(
  document: SealedDocument,
  options: VerifyOptions & { now: Date },
): Promise<SealResult> {
  let content: SealContent
  try {
    content = openSeal(document)
  } catch (error) {
    return { check: { state: 'failed', code: 'malformed', details: { reason: reasonOf(error) } } }
  }
  const { certificate } = content
  const details: SealDetails = {
    signer: subjectOf(certificate),
    certificateIssuer: issuerNameOf(certificate),
    certificateValidFrom: certificate.notBefore,
    certificateValidUntil: certificate.notAfter,
    level: content.level,
    sealedAt: undefined,
    claimedDate: content.claimedDate,
    timestamps: [],
    qualification: qualificationOf(certificate),
    trust: undefined,
    revocation: undefined,
    reason: undefined,
  }
  const conclude = (state: CheckState, code: SealCode, reason?: string): SealResult => ({
    check: { state, code, details: { ...details, reason } },
    ...(details.trust && { trusted: certificate }),
  })

  const trustOf = trustFinder(content, options)
  for (const { kind, valid, timestamp, reason } of content.timestamps) {
    const shown: SealTimestamp = { kind, valid, ...(reason !== undefined && { reason }) }
    if (timestamp) {
      const trust = await trustOf(
        timestamp.certificate,
        'timestamps',
        timestamp.date,
        timestamp.otherCertificates,
      )
      Object.assign(shown, {
        date: timestamp.date,
        service: subjectOf(timestamp.certificate).name,
        trusted: trust.trusted,
      })
    }
    details.timestamps.push(shown)
  }
  const broken = content.timestamps.find(({ valid }) => valid === false)
  if (!content.intact || broken) return conclude('failed', 'broken', broken?.reason)

  // Who seals writes the date that they want. Only somebody else can prove it, and without a proof the certificate has
  // to be right today.
  details.sealedAt = details.timestamps.find(({ kind, trusted }) => kind === 'signature' && trusted)?.date
  const moment = details.sealedAt ?? options.now
  const trust = await trustOf(certificate, 'certificates', moment)
  if (!trust.trusted) {
    const code = trust.reason === 'no-path' ? 'untrusted' : trust.reason
    return conclude(code === 'lists-unavailable' ? 'unknown' : 'failed', code, trust.detail)
  }
  details.trust = trust.source
  if (!isValidAt(certificate, moment)) return conclude('failed', 'certificate-expired')
  if (trust.source.kind === 'european-list' && details.qualification.holder === 'person')
    return conclude('failed', 'personal-certificate')

  const revocation = await checkRevocation(trust.path, content, moment, options)
  if ('reason' in revocation) return conclude('unknown', 'revocation-unknown', revocation.reason)
  details.revocation = revocation
  const { revokedSince } = revocation
  // Revoked later, what it had already sealed is still right.
  return revokedSince && revokedSince <= moment ? conclude('failed', 'revoked') : conclude('ok', 'sealed')
}

function trustFinder({ otherCertificates }: SealContent, { roots = [], lists, offline }: VerifyOptions) {
  const usedLists = lists === false ? undefined : (lists ?? (defaultLists ??= europeanLists()))
  return (
    certificate: Certificate,
    purpose: 'certificates' | 'timestamps',
    at: Date,
    others: readonly Certificate[] = [],
  ): Promise<TrustResult> =>
    findTrust(certificate, {
      purpose,
      at,
      known: [...others, ...otherCertificates],
      roots,
      lists: usedLists,
      offline,
    })
}

type RevocationResult = NonNullable<SealDetails['revocation']> | { reason: string }

/** Ask for each certificate of the path, except the last one, in which we already trust. */
async function checkRevocation(
  path: readonly Certificate[],
  { revocationValues }: SealContent,
  moment: Date,
  { offline = false, now }: VerifyOptions & { now: Date },
): Promise<RevocationResult> {
  let first: RevocationResult | undefined
  for (const [index, certificate] of path.slice(0, -1).entries()) {
    const issuer = path[index + 1]!
    const embedded = (): RevocationResult | undefined =>
      findEmbedded(revocationValues, certificate, issuer, moment)
    // An authority forgets the certificates that have expired, so then the answer that was kept is worth more.
    const kept = offline || certificate.notAfter < now ? embedded() : undefined
    const result = kept ?? (offline ? { reason: 'offline' } : await ask(certificate, issuer))
    const known = 'reason' in result ? (embedded() ?? result) : result
    if ('reason' in known || (known.revokedSince && known.revokedSince <= moment)) return known
    first ??= known
  }
  // Without anybody over it, it is a certificate that who verifies has chosen.
  return first ?? { date: now, embedded: false }
}

async function ask(certificate: Certificate, issuer: Certificate): Promise<RevocationResult> {
  try {
    return { ...summaryOf(await askRevocation(certificate, issuer)), embedded: false }
  } catch (error) {
    return { reason: reasonOf(error) }
  }
}

function findEmbedded(
  values: SealContent['revocationValues'],
  certificate: Certificate,
  issuer: Certificate,
  at: Date,
): RevocationResult | undefined {
  for (const { kind, der } of values) {
    try {
      const proof = (kind === 'ocsp' ? checkOcsp : checkCrl)(der, certificate, issuer, { at })
      return { ...summaryOf(proof), embedded: true }
    } catch {
      // It is about another certificate: a seal has the ones of all of them together.
    }
  }
  return undefined
}

const summaryOf = ({ date, revokedSince }: RevocationProof): { date: Date; revokedSince?: Date } => ({
  date,
  ...(revokedSince && { revokedSince }),
})

function checkIssuer({ issuer }: Credential, certificate: Certificate | undefined): Checks['issuer'] {
  const name = textOf((issuer as { legalName?: unknown } | undefined)?.legalName)
  if (!certificate) return { state: 'info', code: 'not-proven', details: { issuer: name, seal: undefined } }
  const { organization, name: sealName } = subjectOf(certificate)
  const code = compareIssuer(issuer, certificate)
  const states = {
    same: 'ok',
    'other-name': 'unknown',
    different: 'failed',
    'not-comparable': 'unknown',
  } as const
  return { state: states[code], code, details: { issuer: name, seal: organization ?? sealName } }
}

function dateOf(text: string | undefined): Date | undefined {
  const date = new Date(text ?? Number.NaN)
  return Number.isNaN(date.getTime()) ? undefined : date
}

function checkValidity({ validFrom, validUntil, expirationDate }: Credential, now: Date): Checks['validity'] {
  const details = { from: dateOf(validFrom), until: dateOf(expirationDate ?? validUntil) }
  if (details.until && details.until < now) return { state: 'failed', code: 'expired', details }
  if (details.from && details.from > now) return { state: 'failed', code: 'not-yet', details }
  return { state: 'ok', code: 'in-force', details }
}

function checkAccreditation(credential: Credential): Checks['accreditation'] {
  const titles = new Set<string>()
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null) return
    if (Array.isArray(value)) return value.forEach(visit)
    for (const [name, child] of Object.entries(value)) {
      if (name === 'accreditation')
        for (const { title } of listOf(child as { title?: unknown })) titles.add(textOf(title) ?? '?')
      visit(child)
    }
  }
  visit({ issuer: credential.issuer, subject: credential.credentialSubject })
  const code = titles.size > 0 ? 'declared' : 'without-accreditation'
  return { state: 'info', code, details: { titles: [...titles] } }
}
