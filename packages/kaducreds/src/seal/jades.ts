import { AsnConvert } from '@peculiar/asn1-schema'
import { GeneralName, GeneralNames } from '@peculiar/asn1-x509'
import * as asn1js from 'asn1js'
import {
  type HashName,
  type VerifiedAlgorithm,
  digest,
  isVerifiedAlgorithm,
  verifyJws,
} from '../algorithms.ts'
import { type Certificate, certificateFrom, completeChain, derOf, structureOf } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import type { SealKey } from '../keys/key.ts'
import { type RevocationProof, proveChain } from './revocation.ts'
import { type Timestamp, checkTimestamp, requestTimestamp } from './timestamp.ts'

/**
 * What a seal proves by itself, from less to more:
 *
 * - `B`: who seals, and that nothing has changed.
 * - `T`: also when, with a timestamp.
 * - `LT`: also that the certificate was right at that moment, with the answers of its authority inside.
 * - `LTA`: all of it, protected with another timestamp, so it can be verified years later.
 */
export type Level = 'B' | 'T' | 'LT' | 'LTA'
export const levels: readonly Level[] = ['B', 'T', 'LT', 'LTA']

/** A sealed credential: a JWS with the credential as it is, and not encoded (RFC 7797). */
export interface SealedDocument {
  payload: string
  signatures: Signature[]
}
interface Signature {
  protected: string
  header?: { etsiU?: (string | Component)[] }
  signature: string
}

/** Each thing that is added after signing, in the property `etsiU` (ETSI TS 119 182-1, 5.3). */
interface Component {
  sigTst?: TimestampContainer
  arcTst?: TimestampContainer
  xVals?: CertificateValue[]
  rVals?: RevocationValues
  tstVD?: { xVals?: CertificateValue[]; rVals?: RevocationValues }
}
interface TimestampContainer {
  tstTokens: { val: string }[]
}
interface CertificateValue {
  x509Cert?: { val: string }
}
interface RevocationValues {
  crlVals?: { val: string }[]
  ocspVals?: { val: string }[]
}

const base64 = (data: Uint8Array): string => Buffer.from(data).toString('base64')
const base64url = (data: Uint8Array | string): string => Buffer.from(data).toString('base64url')
const encode = (component: Component): string => base64url(JSON.stringify(component))
const decode = (component: string | Component): Component =>
  typeof component === 'string' ? JSON.parse(Buffer.from(component, 'base64url').toString('utf8')) : component

export interface SealOptions {
  key: SealKey
  level: Level
  /** The service of timestamps (RFC 3161). All the levels need it, except `B`. */
  timestampUrl?: string | undefined
  /** When it says that it is sealed. */
  date?: Date
}

/** Seal a credential, without looking at what it says. `signCredential` checks it before. */
export async function seal(
  credential: object,
  { key, level, timestampUrl, date }: SealOptions,
): Promise<SealedDocument> {
  if (level !== 'B' && !timestampUrl) throw new KaducredsError('timestamp-url-missing', { level })
  const payload = JSON.stringify(credential)
  const header = base64url(JSON.stringify(protectedHeader(key, date ?? new Date())))
  const data = Buffer.from(`${header}.${payload}`)
  const signature = await key.sign(data)
  // A device or a remote service can answer with the signature of another key.
  if (!verifyJws(key.algorithm, key.chain[0], data, signature))
    throw new KaducredsError('signature-not-of-the-seal')
  const sealed = { payload, signatures: [{ protected: header, header: {}, signature: base64url(signature) }] }
  return level === 'B' ? sealed : extendSeal(sealed, { level, timestampUrl: timestampUrl!, known: key.chain })
}

/** The header of the credentials that the viewer of Europass accepts: docs/development/architecture.md */
function protectedHeader({ algorithm, chain }: SealKey, date: Date): object {
  const der = derOf(chain[0])
  return {
    alg: algorithm,
    kid: base64(issuerSerial(chain[0])),
    'x5t#S256': base64url(digest('sha256', der)),
    x5c: [base64(der)],
    typ: 'jose+json',
    b64: false,
    iat: Math.floor(date.getTime() / 1000),
    crit: ['b64'],
  }
}

/** Which certificate it is: `IssuerSerial`, with who issued it and its number (RFC 5035). */
function issuerSerial(certificate: Certificate): Uint8Array {
  const { issuer, serialNumber } = structureOf(certificate).tbsCertificate
  const names = AsnConvert.serialize(new GeneralNames([new GeneralName({ directoryName: issuer })]))
  const value = [asn1js.fromBER(names).result, new asn1js.Integer({ valueHex: serialNumber })]
  return new Uint8Array(new asn1js.Sequence({ value }).toBER())
}

export interface ExtendOptions {
  level: Exclude<Level, 'B'>
  timestampUrl: string
  /** Certificates that can be in the chain of the seal, and that the document does not have. */
  known?: readonly Certificate[]
}

/** Take a seal to a higher level. What it already has does not change. */
export async function extendSeal(document: SealedDocument, options: ExtendOptions): Promise<SealedDocument> {
  const { level, timestampUrl, known = [] } = options
  const [signature] = document.signatures
  if (!signature) throw new KaducredsError('not-sealed')
  const components = [...(signature.header?.etsiU ?? [])]
  const find = (name: keyof Component): Component | undefined =>
    components.map(decode).find((one) => one[name])
  const signed = Buffer.from(signature.signature, 'latin1')

  const existing = find('sigTst')?.sigTst?.tstTokens[0]?.val
  const timestamp = existing
    ? checkTimestamp(Buffer.from(existing, 'base64'), signed)
    : await requestTimestamp(timestampUrl, signed)
  if (!existing) components.push(encode({ sigTst: container(timestamp) }))

  if (level !== 'T' && !find('xVals') && !find('rVals')) {
    const inHeader = headerCertificates(signature)
    components.push(...(await validationData(inHeader, timestamp, known)))
  }
  if (level === 'LTA') {
    const archive = await requestTimestamp(timestampUrl, archivedData(document, signature, components))
    components.push(encode({ arcTst: container(archive) }))
  }
  return { ...document, signatures: [{ ...signature, header: { ...signature.header, etsiU: components } }] }
}

const container = ({ token }: Timestamp): TimestampContainer => ({ tstTokens: [{ val: base64(token) }] })

function headerCertificates(signature: Signature): [Certificate, ...Certificate[]] {
  const { x5c } = JSON.parse(Buffer.from(signature.protected, 'base64url').toString('utf8'))
  return x5c.map((one: string) => certificateFrom(Buffer.from(one, 'base64')))
}

const isEmpty = (value: object): boolean => Object.keys(value).length === 0

/** The certificates and the answers about their revocation, of the seal and of the service of timestamps. */
async function validationData(
  inHeader: [Certificate, ...Certificate[]],
  timestamp: Timestamp,
  known: readonly Certificate[],
): Promise<string[]> {
  const sealChain = await completeChain(inHeader[0], [...inHeader, ...known])
  const sealProofs = await proveChain(sealChain)
  const timestampChain = await completeChain(timestamp.certificate, [
    ...timestamp.otherCertificates,
    ...sealChain,
  ])
  const timestampProofs = await proveChain(timestampChain)

  // Each one only goes once, although it is in the two chains.
  const seen = new Set(inHeader.map((one) => base64(derOf(one))))
  const onlyNew = (value: string): boolean => !seen.has(value) && Boolean(seen.add(value))
  const certificateValues = (chain: Certificate[]): CertificateValue[] =>
    chain
      .map((one) => base64(derOf(one)))
      .filter(onlyNew)
      .map((val) => ({ x509Cert: { val } }))
  const revocationValues = (proofs: RevocationProof[]): RevocationValues => {
    const values = proofs
      .map(({ kind, der }) => ({ kind, val: base64(der) }))
      .filter(({ val }) => onlyNew(val))
    const crlVals = values.filter(({ kind }) => kind === 'crl').map(({ val }) => ({ val }))
    const ocspVals = values.filter(({ kind }) => kind === 'ocsp').map(({ val }) => ({ val }))
    return { ...(crlVals.length > 0 && { crlVals }), ...(ocspVals.length > 0 && { ocspVals }) }
  }

  const xVals = certificateValues(sealChain)
  const rVals = revocationValues(sealProofs)
  const timestampCertificates = certificateValues(timestampChain)
  const timestampRevocations = revocationValues(timestampProofs)
  const tstVD = {
    ...(timestampCertificates.length > 0 && { xVals: timestampCertificates }),
    ...(!isEmpty(timestampRevocations) && { rVals: timestampRevocations }),
  }
  return [
    ...(xVals.length > 0 ? [encode({ xVals })] : []),
    ...(isEmpty(rVals) ? [] : [encode({ rVals })]),
    ...(isEmpty(tstVD) ? [] : [encode({ tstVD })]),
  ]
}

/** What the timestamp of an archive covers: the credential, its signature and all that was added before. */
function archivedData(
  { payload }: SealedDocument,
  signature: Signature,
  components: readonly (string | Component)[],
): Buffer {
  return Buffer.from(`${payload}.${signature.protected}.${signature.signature}.${components.join('')}`)
}

export interface CheckedTimestamp {
  kind: 'signature' | 'archive'
  /** `undefined` if it is of a kind that cannot be checked here. */
  valid: boolean | undefined
  timestamp?: Timestamp
  reason?: string
}

/** What a seal says, and if it is intact. Not if who seals is who they say: that is the work of `trust`. */
export interface SealContent {
  intact: boolean
  level: Level
  algorithm: VerifiedAlgorithm
  certificate: Certificate
  /** The others that come in the document. Anybody can have put them there. */
  otherCertificates: Certificate[]
  /** When it says that it was sealed. Only a timestamp proves it. */
  claimedDate: Date | undefined
  timestamps: CheckedTimestamp[]
  revocationValues: Pick<RevocationProof, 'kind' | 'der'>[]
}

export function isSealed(document: unknown): document is SealedDocument {
  const { payload, signatures } = (document ?? {}) as Partial<SealedDocument>
  return typeof payload === 'string' && Array.isArray(signatures)
}

const THUMBPRINTS: Record<string, HashName> = { S256: 'sha256', S384: 'sha384', S512: 'sha512' }

const malformed = (reason: string): KaducredsError => new KaducredsError('seal-not-understood', { reason })

/** Read a seal and check that nothing has changed. It fails if the document cannot be understood. */
export function openSeal(document: SealedDocument): SealContent {
  const [signature, another] = document.signatures
  if (!signature) throw new KaducredsError('not-sealed')
  // Checking only the first one, and saying nothing about the others, would be misleading.
  if (another) throw malformed('signatures')

  let header: Record<string, unknown>
  let certificates: Certificate[]
  let components: Component[]
  const raw = signature.header?.etsiU ?? []
  try {
    header = JSON.parse(Buffer.from(signature.protected, 'base64url').toString('utf8'))
    certificates = (header['x5c'] as string[]).map((one) => certificateFrom(Buffer.from(one, 'base64')))
    components = raw.map(decode)
  } catch (error) {
    throw malformed(reasonOf(error))
  }
  const [certificate] = certificates
  if (!certificate) throw malformed('x5c')
  const { alg, crit, b64, iat, sigT } = header
  if (!isVerifiedAlgorithm(alg)) throw malformed(`alg ${String(alg)}`)
  if (b64 !== false) throw malformed('b64')
  // Who signs lists here what cannot be ignored (RFC 7515, 4.1.11). These are the ones that we take into account.
  const unknown = (Array.isArray(crit) ? crit : []).find((name) => !['b64', 'sigT', 'iat'].includes(name))
  if (unknown !== undefined) throw malformed(`crit ${String(unknown)}`)

  const signed = Buffer.from(signature.signature, 'latin1')
  const intact =
    hasRightThumbprint(header, certificate) &&
    verifyJws(
      alg,
      certificate,
      Buffer.from(`${signature.protected}.${document.payload}`),
      Buffer.from(signature.signature, 'base64url'),
    )
  const timestamps = components.flatMap((component, index): CheckedTimestamp[] => {
    if (component.sigTst) return checkAll('signature', component.sigTst, signed)
    if (!component.arcTst) return []
    const before = raw.slice(0, index)
    // Without encoding, what is signed depends on how the JSON is written, and this does not support it.
    if (before.some((one) => typeof one !== 'string'))
      return [{ kind: 'archive', valid: undefined, reason: 'etsiU' }]
    return checkAll('archive', component.arcTst, archivedData(document, signature, before))
  })
  const claimed =
    typeof iat === 'number' ? iat * 1000 : typeof sigT === 'string' ? Date.parse(sigT) : Number.NaN
  return {
    intact,
    level: levelOf(components),
    algorithm: alg,
    certificate,
    otherCertificates: [...certificates.slice(1), ...embeddedCertificates(components)],
    claimedDate: Number.isNaN(claimed) ? undefined : new Date(claimed),
    timestamps,
    revocationValues: embeddedRevocations(components),
  }
}

function checkAll(
  kind: CheckedTimestamp['kind'],
  { tstTokens }: TimestampContainer,
  data: Buffer,
): CheckedTimestamp[] {
  return tstTokens.map(({ val }) => {
    try {
      return { kind, valid: true, timestamp: checkTimestamp(Buffer.from(val, 'base64'), data) }
    } catch (error) {
      return { kind, valid: false, reason: reasonOf(error) }
    }
  })
}

function hasRightThumbprint(header: Record<string, unknown>, certificate: Certificate): boolean {
  const other = header['x5t#o'] as { digAlg: string; digVal: string } | undefined
  const expected = other?.digVal ?? header['x5t#S256']
  const hash = other ? THUMBPRINTS[other.digAlg] : 'sha256'
  // It can be missing: the whole certificate is also in what is signed.
  return expected === undefined || Boolean(hash && expected === base64url(digest(hash, derOf(certificate))))
}

function levelOf(components: readonly Component[]): Level {
  if (components.some(({ arcTst }) => arcTst)) return 'LTA'
  if (components.some(({ xVals, rVals }) => xVals ?? rVals)) return 'LT'
  return components.some(({ sigTst }) => sigTst) ? 'T' : 'B'
}

function embeddedCertificates(components: readonly Component[]): Certificate[] {
  return components
    .flatMap(({ xVals, tstVD }) => [...(xVals ?? []), ...(tstVD?.xVals ?? [])])
    .flatMap(({ x509Cert }) => {
      try {
        return x509Cert ? [certificateFrom(Buffer.from(x509Cert.val, 'base64'))] : []
      } catch {
        return [] // It helps to reach the root. If it cannot be read, it does not help.
      }
    })
}

function embeddedRevocations(components: readonly Component[]): SealContent['revocationValues'] {
  return components
    .flatMap(({ rVals, tstVD }) => [rVals ?? {}, tstVD?.rVals ?? {}])
    .flatMap(({ ocspVals, crlVals }) => [
      ...(ocspVals ?? []).map(({ val }) => ({ kind: 'ocsp' as const, der: Buffer.from(val, 'base64') })),
      ...(crlVals ?? []).map(({ val }) => ({ kind: 'crl' as const, der: Buffer.from(val, 'base64') })),
    ])
}
