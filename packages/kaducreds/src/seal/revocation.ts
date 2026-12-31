import {
  BasicOCSPResponse,
  CertID,
  OCSPRequest,
  OCSPResponse,
  OCSPResponseStatus,
  Request,
  TBSRequest,
} from '@peculiar/asn1-ocsp'
import { AsnConvert, OctetString } from '@peculiar/asn1-schema'
import { CertificateList } from '@peculiar/asn1-x509'
import { OID, algorithmIdentifier, digest, verifySignature } from '../algorithms.ts'
import {
  type Certificate,
  accessAddresses,
  certificateFrom,
  crlAddresses,
  hasExtendedUsage,
  isIssuedBy,
  isPem,
  isSelfIssued,
  isValidAt,
  normalizeSerial,
  structureOf,
} from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { request } from '../http.ts'

/** What the authority says about a certificate, with the document that proves it. */
export interface RevocationProof {
  kind: 'ocsp' | 'crl'
  der: Buffer
  /** When the authority said it. */
  date: Date
  /** If it is revoked, from when. */
  revokedSince?: Date
}

/** The clocks of two machines are never exactly the same. */
const CLOCK_SKEW = 5 * 60 * 1000
const DAY = 24 * 60 * 60 * 1000

interface CheckOptions {
  /**
   * The moment that the answer has to cover. For the ones that were saved inside a seal, when it was sealed: a later
   * one is also right, because a certificate that is not revoked today was not revoked before.
   */
  at: Date
}

function assertCoversMoment(thisUpdate: Date, nextUpdate: Date | undefined, at: Date): void {
  if (thisUpdate.getTime() > Date.now() + CLOCK_SKEW) throw new Error('thisUpdate')
  // Without `nextUpdate`, there is always something newer: it is accepted during a day.
  const end = nextUpdate?.getTime() ?? thisUpdate.getTime() + DAY
  if (end < at.getTime() - CLOCK_SKEW) throw new Error('nextUpdate')
}

/** Check an OCSP answer: who signs it, that it is about this certificate, and that it covers the moment. */
export function checkOcsp(
  der: Buffer,
  certificate: Certificate,
  issuer: Certificate,
  { at }: CheckOptions,
): RevocationProof {
  const answer = AsnConvert.parse(der, OCSPResponse)
  if (
    answer.responseStatus !== OCSPResponseStatus.successful ||
    answer.responseBytes?.responseType !== OID.ocspBasic
  )
    throw new Error(`OCSPResponseStatus ${answer.responseStatus}`)
  const basic = AsnConvert.parse(answer.responseBytes.response.buffer, BasicOCSPResponse)
  const content = Buffer.from(basic.tbsResponseDataRaw!)
  const { responses, producedAt } = basic.tbsResponseData

  // It is signed by the issuer, or by somebody to whom the issuer has given that task, and only that one.
  const delegates = (basic.certs ?? [])
    .map((structure) => certificateFrom(new Uint8Array(AsnConvert.serialize(structure))))
    .filter((delegate) => hasExtendedUsage(delegate, OID.ocspSigningUsage))
    .filter((delegate) => isIssuedBy(delegate, issuer, { trusted: true }) && isValidAt(delegate, producedAt))
  const { algorithm } = basic.signatureAlgorithm
  const signature = Buffer.from(basic.signature)
  if (![issuer, ...delegates].some((signer) => verifySignature(signer, algorithm, content, signature)))
    throw new Error('signature')

  const serial = normalizeSerial(certificate.serialNumber)
  const response = responses.find(({ certID }) => normalizeSerial(certID.serialNumber) === serial)
  if (!response) throw new Error('certID')
  assertCoversMoment(response.thisUpdate, response.nextUpdate, at)
  const proof = { kind: 'ocsp', der, date: response.thisUpdate } as const
  const { revoked, good } = response.certStatus
  if (revoked) return { ...proof, revokedSince: revoked.revocationTime }
  if (good === undefined) throw new Error('unknown')
  return proof
}

/** Check a list of revoked certificates, and look for this one in it. */
export function checkCrl(
  der: Buffer,
  certificate: Certificate,
  issuer: Certificate,
  { at }: CheckOptions,
): RevocationProof {
  const list = AsnConvert.parse(der, CertificateList)
  const { tbsCertList } = list
  if (!sameName(tbsCertList.issuer, structureOf(issuer).tbsCertificate.subject)) throw new Error('issuer')
  if (
    !verifySignature(
      issuer,
      list.signatureAlgorithm.algorithm,
      Buffer.from(list.tbsCertListRaw!),
      Buffer.from(list.signature),
    )
  )
    throw new Error('signature')
  assertCoversCertificate(tbsCertList.crlExtensions, certificate)
  const thisUpdate = tbsCertList.thisUpdate.getTime()
  assertCoversMoment(thisUpdate, tbsCertList.nextUpdate?.getTime(), at)
  const serial = normalizeSerial(certificate.serialNumber)
  const entry = tbsCertList.revokedCertificates?.find(
    ({ userCertificate }) => normalizeSerial(userCertificate) === serial,
  )
  const proof = { kind: 'crl', der, date: thisUpdate } as const
  return entry ? { ...proof, revokedSince: entry.revocationDate.getTime() } : proof
}

const sameName = (one: object, other: object): boolean =>
  Buffer.from(AsnConvert.serialize(one)).equals(Buffer.from(AsnConvert.serialize(other)))

const ISSUING_DISTRIBUTION_POINT = '2.5.29.28'

/** Some authorities divide their list in several. Not being in another part means nothing. */
function assertCoversCertificate(
  extensions: { extnID: string; extnValue: OctetString }[] | undefined,
  certificate: Certificate,
): void {
  const point = extensions?.find(({ extnID }) => extnID === ISSUING_DISTRIBUTION_POINT)
  if (!point) return
  const content = Buffer.from(point.extnValue.buffer).toString('latin1')
  const addressed = /https?:\/\//i.test(content)
  if (addressed && !crlAddresses(certificate).some((url) => content.includes(url)))
    throw new Error('issuingDistributionPoint')
}

function ocspRequest(certificate: Certificate, issuer: Certificate): Uint8Array {
  const { tbsCertificate } = structureOf(certificate)
  const issuerKey = structureOf(issuer).tbsCertificate.subjectPublicKeyInfo.subjectPublicKey
  // SHA-1 only names the issuer here, and it is what all the services understand.
  const reqCert = new CertID({
    hashAlgorithm: algorithmIdentifier(OID.sha1),
    issuerNameHash: new OctetString(
      digest('sha1', new Uint8Array(AsnConvert.serialize(tbsCertificate.issuer))),
    ),
    issuerKeyHash: new OctetString(digest('sha1', new Uint8Array(issuerKey))),
    serialNumber: tbsCertificate.serialNumber,
  })
  const tbsRequest = new TBSRequest({ requestList: [new Request({ reqCert })] })
  return new Uint8Array(AsnConvert.serialize(new OCSPRequest({ tbsRequest })))
}

/** Ask the authority now if a certificate is revoked: first with OCSP, and if it cannot be, with its CRL. */
export async function askRevocation(certificate: Certificate, issuer: Certificate): Promise<RevocationProof> {
  const failures: string[] = []
  for (const url of accessAddresses(certificate, 'ocsp')) {
    try {
      const der = await request(url, {
        method: 'POST',
        body: ocspRequest(certificate, issuer),
        type: 'application/ocsp-request',
        accept: 'application/ocsp-response',
      })
      return checkOcsp(der, certificate, issuer, { at: new Date() })
    } catch (error) {
      failures.push(`OCSP ${url}: ${reasonOf(error)}`)
    }
  }
  for (const url of crlAddresses(certificate)) {
    try {
      const content = await request(url)
      const der = isPem(content) ? pemToDer(content) : content
      return checkCrl(der, certificate, issuer, { at: new Date() })
    } catch (error) {
      failures.push(`CRL ${url}: ${reasonOf(error)}`)
    }
  }
  throw new KaducredsError('revocation-unavailable', { certificate: certificate.subject, failures })
}

const pemToDer = (content: Buffer): Buffer =>
  Buffer.from(content.toString('latin1').replaceAll(/-----[^-]+-----|\s/g, ''), 'base64')

/** The proofs for each certificate of a chain, except its root. It fails if any of them is revoked. */
export async function proveChain(chain: readonly Certificate[]): Promise<RevocationProof[]> {
  const root = chain.at(-1)!
  if (!isSelfIssued(root))
    throw new KaducredsError('chain-incomplete', { certificate: chain[0]!.subject, missing: root.issuer })
  const proofs: RevocationProof[] = []
  for (const [index, certificate] of chain.slice(0, -1).entries()) {
    const proof = await askRevocation(certificate, chain[index + 1]!)
    if (proof.revokedSince)
      throw new KaducredsError('certificate-revoked', {
        certificate: certificate.subject,
        since: proof.revokedSince,
      })
    proofs.push(proof)
  }
  return proofs
}
