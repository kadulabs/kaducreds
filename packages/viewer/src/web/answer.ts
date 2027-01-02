import type { Checks } from 'kaducreds'
import type { CheckedCredential } from '../api.ts'
import type { Words } from './words/es.ts'

// What the checks mean for who is looking at the page, in the order in which it is worth reading them.

export type Result = CheckedCredential['result']
/** What everything that is on the page is marked with. An authentic one has no mark. */
export type Mark = Exclude<Result, 'verified'>

export const TONES: Readonly<Record<Result, 'valid' | 'invalid' | 'unknown'>> = {
  verified: 'valid',
  rejected: 'invalid',
  undetermined: 'unknown',
}

export type CheckName = keyof Checks
export const CHECKS: readonly CheckName[] = [
  'seal',
  'issuer',
  'validity',
  'status',
  'format',
  'accreditation',
]

export type ShownState = 'ok' | 'failed' | 'unknown' | 'info'

/** Without a good seal, who issued it is not something to know: it is something that is not known. */
export const stateOf = ({ checks }: CheckedCredential, name: CheckName): ShownState =>
  name === 'issuer' && checks.issuer.code === 'not-proven' ? 'unknown' : checks[name].state

export interface Reason {
  state: 'ok' | 'failed' | 'unknown'
  title: string
  text: string
}

/** The dates as they are in the credential: in another time zone, the same moment can be another day. */
export function datesOf({
  credential,
}: CheckedCredential): [from: string | undefined, until: string | undefined] {
  const until = credential.expirationDate ?? credential.validUntil
  return [credential.validFrom, until]
}

/**
 * Why it is the answer that it is: what is wrong, if something is; if not, what is not known, and then what is right.
 */
export function reasonsOf(checked: CheckedCredential, { reasons }: Words): Reason[] {
  const { seal, issuer, validity, status, format } = checked.checks
  const dates = datesOf(checked)
  const all: (Omit<Reason, 'state'> & { state: ShownState })[] = [
    { state: seal.state, ...reasons.seal(seal.code, seal.details) },
    { state: issuer.state, ...reasons.issuer[issuer.code](issuer.details) },
    { state: validity.state, ...reasons.validity[validity.code](...dates, status.code === 'not-revoked') },
    { state: status.state, ...reasons.status[status.code](status.details) },
    { state: format.state, ...reasons.format[format.code] },
  ]
  // It is not known if we can trust in the seal, but it is known that nothing has been changed.
  if (seal.state === 'unknown') all.push({ state: 'ok', ...reasons.seal('sealed', seal.details) })
  const withState = (state: Reason['state']): Reason[] =>
    all.flatMap((one) => (one.state === state && one.title ? { ...one, state } : []))
  return checked.result === 'rejected' ? withState('failed') : [...withState('unknown'), ...withState('ok')]
}

/** Who issued it is who it says. If it is not valid, it is for something else. */
export const isOfItsIssuer = ({ checks }: CheckedCredential): boolean =>
  checks.seal.state === 'ok' && checks.issuer.state === 'ok'

/** What to do with one that is not valid. It is not the same one of a stranger and one that has expired. */
export function adviceOf(checked: CheckedCredential, { lead }: Words): string {
  const { checks } = checked
  if (!isOfItsIssuer(checked)) return lead.rejected
  if (checks.status.code === 'revoked' || checks.status.code === 'suspended') return lead[checks.status.code]
  if (checks.validity.state === 'failed')
    return checks.validity.code === 'not-yet' ? lead['not-yet'] : lead.expired
  return lead['not-valid']
}

/** What each check says, in a sentence. */
export function checkText(checked: CheckedCredential, name: CheckName, { checks: words }: Words): string {
  const { checks } = checked
  switch (name) {
    case 'seal':
      return words.seal(checks.seal.code, checks.seal.details)
    case 'issuer':
      return words.issuer[checks.issuer.code](checks.issuer.details)
    case 'validity':
      return words.validity[checks.validity.code](...datesOf(checked))
    case 'status':
      return words.status[checks.status.code](checks.status.details)
    case 'format':
      return words.format[checks.format.code]
    case 'accreditation': {
      const { code, details } = checks.accreditation
      return code === 'declared' ? words.accreditation.declared(details.titles) : words.accreditation[code]
    }
  }
}
