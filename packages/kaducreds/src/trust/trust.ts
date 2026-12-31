import * as x509 from '../x509.ts'
import * as asn1js from 'asn1js'
import { type Certificate, isIssuedBy, isSame, isValidAt, subjectOf } from '../certificates.ts'
import { hasCode } from '../errors.ts'
import { type EuropeanLists, type TrustService, wasInForce } from './european-lists.ts'

/** Why we trust in a certificate. */
export type TrustSource =
  /** Because who verifies has said so. */
  | { kind: 'configuration'; name: string }
  /** Because its provider is in the list of a European country. */
  | { kind: 'european-list'; country: string; provider: string; service: string }

export type TrustResult =
  | { trusted: true; source: TrustSource; path: [Certificate, ...Certificate[]] }
  | { trusted: false; reason: 'no-path' | 'service-withdrawn' | 'lists-unavailable'; detail?: string }

export interface TrustOptions {
  /** What the certificate is used for. */
  purpose: TrustService['kind']
  /** The moment in which it has to be right. */
  at: Date
  /** Other certificates that can be in the way. Anybody can have written them: they are only used if they fit. */
  known: readonly Certificate[]
  roots: readonly Certificate[]
  lists: EuropeanLists | undefined
  offline?: boolean | undefined
}

interface Anchor {
  certificate: Certificate
  source: TrustSource
  inForce: boolean
}

const LONGEST_PATH = 8

/**
 * Look for a path from a certificate to somebody in whom we trust. It never visits the addresses that the certificate
 * gives: until there is a path, they are of a stranger.
 */
export async function findTrust(certificate: Certificate, options: TrustOptions): Promise<TrustResult> {
  const anchors: Anchor[] = options.roots.map((root) => ({
    certificate: root,
    source: { kind: 'configuration', name: subjectOf(root).name },
    inForce: true,
  }))
  const direct = findPath(certificate, anchors, options)
  if (direct) return { trusted: true, ...direct }
  if (!options.lists) return { trusted: false, reason: 'no-path' }

  const country = countryOf(certificate)
  if (!country) return { trusted: false, reason: 'no-path' }
  try {
    const list = await options.lists.country(country, { offline: options.offline })
    const services = (list?.services ?? []).filter(({ kind }) => kind === options.purpose)
    const listed = services.flatMap((service): Anchor[] =>
      service.certificates.map((one) => ({
        certificate: one,
        source: { kind: 'european-list', country, provider: service.provider, service: service.name },
        inForce: wasInForce(service, options.at),
      })),
    )
    const inForce = listed.filter((anchor) => anchor.inForce)
    const found = findPath(certificate, inForce, options)
    if (found) return { trusted: true, ...found }
    const withdrawn = findPath(certificate, listed, options)
    if (withdrawn?.source.kind === 'european-list')
      return { trusted: false, reason: 'service-withdrawn', detail: withdrawn.source.service }
    return { trusted: false, reason: 'no-path' }
  } catch (error) {
    if (!hasCode(error, 'lists-unavailable')) throw error
    return { trusted: false, reason: 'lists-unavailable', detail: error.message }
  }
}

function findPath(
  certificate: Certificate,
  anchors: readonly Anchor[],
  { known, at }: TrustOptions,
): { source: TrustSource; path: [Certificate, ...Certificate[]] } | undefined {
  const follow = (path: [Certificate, ...Certificate[]]): ReturnType<typeof findPath> => {
    const last = path.at(-1)!
    const between = path.length - 1
    for (const { certificate: anchor, source } of anchors) {
      if (isSame(last, anchor)) return { source, path }
      if (allowsBelow(anchor, between) && isIssuedBy(last, anchor, { trusted: true }))
        return { source, path: [...path, anchor] }
    }
    if (path.length === LONGEST_PATH) return undefined
    for (const candidate of known) {
      if (path.some((one) => isSame(one, candidate)) || !isValidAt(candidate, at)) continue
      const issued = allowsBelow(candidate, between) && isIssuedBy(last, candidate)
      const found = issued && follow([...path, candidate])
      if (found) return found
    }
    return undefined
  }
  return follow([certificate])
}

/** An authority can say how many others there can be between it and the certificate (RFC 5280, 4.2.1.9). */
function allowsBelow(issuer: Certificate, authorities: number): boolean {
  const limit = issuer.getExtension(x509.BasicConstraintsExtension)?.pathLength
  return limit === undefined || authorities <= limit
}

/** Greece is the only one with another code in the lists. */
function countryOf(certificate: Certificate): string | undefined {
  const code = certificate.issuerName.getField('C')[0] ?? certificate.subjectName.getField('C')[0]
  return code?.toUpperCase() === 'GR' ? 'EL' : code?.toUpperCase()
}

// ---- what a qualified certificate says of itself (ETSI EN 319 412-5) -------------------------------------------------

const QC_STATEMENTS = '1.3.6.1.5.5.7.1.3'
const QC_COMPLIANCE = '0.4.0.1862.1.1'
const QC_TYPE = '0.4.0.1862.1.6'
const QC_TYPE_SIGNATURE = '0.4.0.1862.1.6.1'
const QC_TYPE_SEAL = '0.4.0.1862.1.6.2'

export interface Qualification {
  /** It is a qualified certificate, as the eIDAS regulation defines them. */
  qualified: boolean
  /** Who it is issued to: an organisation, a person, or it does not say it. */
  holder: 'organization' | 'person' | undefined
}

export function qualificationOf(certificate: Certificate): Qualification {
  const extension = certificate.extensions.find(({ type }) => type === QC_STATEMENTS)
  const oids = extension ? oidsIn(asn1js.fromBER(new Uint8Array(extension.value)).result) : []
  const isOf = (type: string): boolean => oids.includes(QC_TYPE) && oids.includes(type)
  const holder = isOf(QC_TYPE_SEAL) ? 'organization' : isOf(QC_TYPE_SIGNATURE) ? 'person' : undefined
  return { qualified: oids.includes(QC_COMPLIANCE), holder }
}

function oidsIn(node: asn1js.AsnType): string[] {
  if (node instanceof asn1js.ObjectIdentifier) return [node.valueBlock.toString()]
  return node instanceof asn1js.Constructed
    ? node.valueBlock.value.flatMap((child) => oidsIn(child as asn1js.AsnType))
    : []
}
