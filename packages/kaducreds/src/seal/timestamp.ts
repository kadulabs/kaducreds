import { randomBytes } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { ContentInfo, SignedData } from '@peculiar/asn1-cms'
import { AsnConvert, OctetString } from '@peculiar/asn1-schema'
import { MessageImprint, PKIStatus, TSTInfo, TimeStampReq, TimeStampResp } from '@peculiar/asn1-tsp'
import * as asn1js from 'asn1js'
import { OID, algorithmIdentifier, digest, hashOfOid, verifySignature } from '../algorithms.ts'
import {
  type Certificate,
  certificateFrom,
  derOf,
  hasExtendedUsage,
  isValidAt,
  normalizeSerial,
  toArrayBuffer,
} from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { request } from '../http.ts'

/** A proof, signed by a third party, that something already existed at a moment (RFC 3161). */
export interface Timestamp {
  token: Buffer
  date: Date
  /** Of the service that signs it. */
  certificate: Certificate
  /** The others that come with it, to reach its root. */
  otherCertificates: Certificate[]
}

/** The free services cut the connection when they receive several requests together. */
const RETRY_AFTER = [1000, 3000, 8000, 15_000]

export async function requestTimestamp(
  url: string,
  data: Uint8Array,
  { retryAfter = RETRY_AFTER }: { retryAfter?: readonly number[] } = {},
): Promise<Timestamp> {
  const nonce = randomBytes(8)
  // A positive number, without zeros at the left: it has to come back exactly as it is sent.
  nonce[0] = (nonce[0]! & 0x7f) | 0x01
  const body = AsnConvert.serialize(
    new TimeStampReq({
      version: 1,
      messageImprint: new MessageImprint({
        hashAlgorithm: algorithmIdentifier(OID.sha512),
        hashedMessage: new OctetString(digest('sha512', data)),
      }),
      nonce: toArrayBuffer(nonce),
      certReq: true,
    }),
  )
  const answer = readAnswer(url, await send(url, new Uint8Array(body), retryAfter))
  const { nonce: returned, ...timestamp } = openTimestamp(answer, data)
  if (!returned?.equals(nonce)) throw invalid('nonce')
  return timestamp
}

async function send(url: string, body: Uint8Array, retryAfter: readonly number[]): Promise<Buffer> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request(url, {
        method: 'POST',
        body,
        type: 'application/timestamp-query',
        accept: 'application/timestamp-reply',
      })
    } catch (error) {
      const delay = retryAfter[attempt]
      if (delay === undefined)
        throw new KaducredsError('timestamp-service-failed', { url, reason: reasonOf(error) })
      await wait(delay)
    }
  }
}

function readAnswer(url: string, content: Buffer): Buffer {
  let answer: TimeStampResp
  try {
    answer = AsnConvert.parse(content, TimeStampResp)
  } catch {
    throw new KaducredsError('timestamp-service-failed', { url, reason: 'RFC 3161' })
  }
  const { status, statusString } = answer.status
  const granted = status === PKIStatus.granted || status === PKIStatus.grantedWithMods
  if (!granted || !answer.timeStampToken) {
    const reason = [`PKIStatus ${status}`, ...(statusString ?? [])].join(' ')
    throw new KaducredsError('timestamp-service-failed', { url, reason })
  }
  return Buffer.from(AsnConvert.serialize(answer.timeStampToken))
}

/**
 * Check that a timestamp is of some data, and that who signs it says so. It does not say if we should trust in that
 * service: that is the work of `trust`.
 */
export function checkTimestamp(token: Buffer, data: Uint8Array): Timestamp {
  const { nonce: _nonce, ...timestamp } = openTimestamp(token, data)
  return timestamp
}

const invalid = (reason: string): KaducredsError => new KaducredsError('timestamp-not-valid', { reason })

function openTimestamp(token: Buffer, data: Uint8Array): Timestamp & { nonce: Buffer | undefined } {
  let signed: SignedData
  let content: Buffer
  let info: TSTInfo
  try {
    const envelope = AsnConvert.parse(token, ContentInfo)
    signed = AsnConvert.parse(envelope.content, SignedData)
    content = Buffer.from(signed.encapContentInfo.eContent!.single!.buffer)
    info = AsnConvert.parse(content, TSTInfo)
  } catch {
    throw invalid('RFC 3161')
  }
  if (signed.encapContentInfo.eContentType !== OID.timestampInfo) throw invalid('eContentType')

  const { hashAlgorithm, hashedMessage } = info.messageImprint
  const dataHash = hashOfOid(hashAlgorithm.algorithm)
  if (!dataHash) throw invalid(hashAlgorithm.algorithm)
  if (!digest(dataHash, data).equals(Buffer.from(hashedMessage.buffer))) throw invalid('messageImprint')

  const signer = signed.signerInfos[0]
  const attributes = signedAttributes(token)
  if (!signer?.signedAttrs || !attributes) throw invalid('signedAttrs')
  const certificates = (signed.certificates ?? []).flatMap(({ certificate }) =>
    certificate ? [certificateFrom(new Uint8Array(AsnConvert.serialize(certificate)))] : [],
  )
  const serial = signer.sid.issuerAndSerialNumber?.serialNumber
  const certificate = certificates.find(
    ({ serialNumber }) => serial && normalizeSerial(serialNumber) === normalizeSerial(serial),
  )
  if (!certificate) throw invalid('certificates')

  const attribute = (type: string): ArrayBuffer | undefined =>
    signer.signedAttrs!.find(({ attrType }) => attrType === type)?.attrValues[0]
  const signerHash = hashOfOid(signer.digestAlgorithm.algorithm)
  const messageDigest = attribute(OID.messageDigest)
  if (!signerHash || !messageDigest) throw invalid('messageDigest')
  const signedDigest = Buffer.from(AsnConvert.parse(messageDigest, OctetString).buffer)
  if (!digest(signerHash, content).equals(signedDigest)) throw invalid('messageDigest')

  const signature = Buffer.from(signer.signature.buffer)
  if (!verifySignature(certificate, signer.signatureAlgorithm.algorithm, attributes, signature, signerHash))
    throw invalid('signature')

  const certificateId = attribute(OID.signingCertificateV2)
  if (certificateId && !identifies(certificateId, certificate)) throw invalid('signingCertificateV2')
  if (!hasExtendedUsage(certificate, OID.timeStampingUsage)) throw invalid('extendedKeyUsage')
  if (!isValidAt(certificate, info.genTime)) throw invalid('genTime')
  return {
    token,
    date: info.genTime,
    certificate,
    otherCertificates: certificates.filter((other) => other !== certificate),
    nonce: info.nonce && Buffer.from(info.nonce),
  }
}

const childrenOf = (node: asn1js.AsnType | undefined): asn1js.AsnType[] =>
  node instanceof asn1js.Constructed ? (node.valueBlock.value as asn1js.AsnType[]) : []

/**
 * The attributes exactly as they were signed. Writing them again from what has been read could give other bytes. The
 * signature covers them as a SET (0x31), and in the message they are marked as [0].
 */
function signedAttributes(token: Buffer): Buffer | undefined {
  const envelope = childrenOf(asn1js.fromBER(new Uint8Array(token)).result)
  const signers = childrenOf(childrenOf(envelope[1])[0]).at(-1)
  const attributes = childrenOf(childrenOf(signers)[0]).find(
    ({ idBlock }) => idBlock.tagClass === 3 && idBlock.tagNumber === 0,
  )
  if (!attributes) return undefined
  const content = Buffer.from(attributes.valueBeforeDecodeView)
  content[0] = 0x31
  return content
}

/**
 * The timestamp says of which certificate it is, so that nobody can change it for another one with the same key:
 * `SigningCertificateV2 { certs { { hashAlgorithm?, certHash, issuerSerial? } } }` (RFC 5035).
 */
function identifies(attribute: ArrayBuffer, certificate: Certificate): boolean {
  const id = childrenOf(childrenOf(childrenOf(asn1js.fromBER(attribute).result)[0])[0])
  const certHash = id.find((field) => field instanceof asn1js.OctetString)
  const [algorithm] = id[0] === certHash ? [] : childrenOf(id[0])
  // Without an algorithm, it is SHA-256.
  const hash = hashOfOid(
    algorithm instanceof asn1js.ObjectIdentifier ? algorithm.valueBlock.toString() : OID.sha256,
  )
  return Boolean(
    hash &&
    certHash &&
    digest(hash, derOf(certificate)).equals(Buffer.from(certHash.valueBlock.valueHexView)),
  )
}
