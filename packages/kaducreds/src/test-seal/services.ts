import { randomBytes, sign } from 'node:crypto'
import { once } from 'node:events'
import { type IncomingMessage, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  Attribute,
  CertificateChoices,
  CertificateSet,
  ContentInfo,
  DigestAlgorithmIdentifiers,
  EncapsulatedContent,
  EncapsulatedContentInfo,
  IssuerAndSerialNumber,
  SignedData,
  SignerIdentifier,
  SignerInfo,
  SignerInfos,
} from '@peculiar/asn1-cms'
import { ESSCertIDv2, SigningCertificateV2 } from '@peculiar/asn1-ess'
import {
  BasicOCSPResponse,
  CertStatus,
  OCSPRequest,
  OCSPResponse,
  OCSPResponseStatus,
  ResponderID,
  ResponseBytes,
  ResponseData,
  RevokedInfo,
  SingleResponse,
} from '@peculiar/asn1-ocsp'
import { AsnConvert, OctetString } from '@peculiar/asn1-schema'
import { Accuracy, PKIStatus, PKIStatusInfo, TSTInfo, TimeStampReq, TimeStampResp } from '@peculiar/asn1-tsp'
import { Time } from '@peculiar/asn1-x509'
import * as x509 from '../x509.ts'
import * as asn1js from 'asn1js'
import { OID, algorithmIdentifier, digest } from '../algorithms.ts'
import { type Certificate, derOf, normalizeSerial, structureOf, toArrayBuffer } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { type Identity, type TestPki, signingKey } from './pki.ts'

/** What an authority and a service of timestamps have in the network, in this machine and only for the test seal. */
export interface TestServices {
  base: string
  timestampUrl: string
  /** The certificates have the address of the services inside, so in the tests these start before. */
  use(pki: TestPki): void
  revoke(certificate: Certificate, since?: Date): void
  restore(certificate: Certificate): void
  close(): Promise<void>
}

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
const POLICY = '1.3.6.1.4.1.99999.1.1' // A number that is of nobody

const signRsa = ({ key }: Identity, data: ArrayBuffer): Buffer => sign('sha256', new Uint8Array(data), key)

export async function startTestServices(port = 0): Promise<TestServices> {
  let pki: TestPki | undefined
  const revoked = new Map<string, Date>()

  const answer = async (
    path: string,
    body: Buffer,
  ): Promise<[type: string, content: Uint8Array] | undefined> => {
    if (!pki) return undefined
    switch (path) {
      case '/root.cer':
        return ['application/pkix-cert', derOf(pki.root.certificate)]
      case '/root.crl':
        return ['application/pkix-crl', await revocationList(pki.root, revoked)]
      case '/ocsp':
        return ['application/ocsp-response', ocspAnswer(pki.root, body, { revoked })]
      case '/timestamps':
        return ['application/timestamp-reply', timestampAnswer(pki.timestamps, body)]
      default:
        return undefined
    }
  }
  const server = createServer((incoming, response) => {
    readBody(incoming)
      .then((body) => answer(incoming.url ?? '', body))
      .then((result) => {
        if (result) response.writeHead(200, { 'content-type': result[0] }).end(result[1])
        else response.writeHead(404).end()
      })
      .catch((error: unknown) => response.writeHead(500).end(reasonOf(error)))
  })
  server.listen(port, '127.0.0.1')
  try {
    await once(server, 'listening')
  } catch (error) {
    throw new KaducredsError('test-services-failed', { port, reason: reasonOf(error) })
  }
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    base,
    timestampUrl: `${base}/timestamps`,
    use: (value) => {
      pki = value
    },
    revoke: (certificate, since = new Date(Date.now() - 60 * MINUTE)) => {
      revoked.set(normalizeSerial(certificate.serialNumber), since)
    },
    restore: (certificate) => {
      revoked.delete(normalizeSerial(certificate.serialNumber))
    },
    close: async () => {
      server.closeAllConnections()
      server.close()
      await once(server, 'close')
    },
  }
}

async function readBody(incoming: IncomingMessage): Promise<Buffer> {
  const pieces: Buffer[] = []
  for await (const piece of incoming) pieces.push(piece as Buffer)
  return Buffer.concat(pieces)
}

export async function revocationList(
  root: Identity,
  revoked: ReadonlyMap<string, Date>,
): Promise<Uint8Array> {
  const list = await x509.X509CrlGenerator.create({
    issuer: root.certificate.subject,
    thisUpdate: new Date(Date.now() - MINUTE),
    nextUpdate: new Date(Date.now() + 7 * DAY),
    entries: [...revoked].map(([serial, revocationDate]) => ({
      serialNumber: serial.padStart(32, '0'),
      revocationDate,
    })),
    signingKey: await signingKey(root.key),
    signingAlgorithm: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
  })
  return new Uint8Array(list.rawData)
}

/** The services only have seconds, without decimals. */
const now = (): Date => new Date(Math.floor(Date.now() / 1000) * 1000)

export interface OcspAnswerOptions {
  revoked?: ReadonlyMap<string, Date>
  /** Somebody that answers in the name of the authority. */
  delegate?: Identity
  /** A second before, so the answer is never later than a timestamp that is asked for after it. */
  moment?: Date
}

export function ocspAnswer(root: Identity, body: Buffer, options: OcspAnswerOptions = {}): Uint8Array {
  const { revoked = new Map(), delegate, moment = new Date(now().getTime() - 1000) } = options
  const signer = delegate ?? root
  const responses = AsnConvert.parse(body, OCSPRequest).tbsRequest.requestList.map(({ reqCert }) => {
    const revocationTime = revoked.get(normalizeSerial(reqCert.serialNumber))
    return new SingleResponse({
      certID: reqCert,
      certStatus: new CertStatus(
        revocationTime ? { revoked: new RevokedInfo({ revocationTime }) } : { good: null },
      ),
      thisUpdate: moment,
      nextUpdate: new Date(moment.getTime() + DAY),
    })
  })
  const tbsResponseData = new ResponseData({
    responderID: new ResponderID({ byName: structureOf(signer.certificate).tbsCertificate.subject }),
    producedAt: moment,
    responses,
  })
  const basic = new BasicOCSPResponse({
    tbsResponseData,
    signatureAlgorithm: algorithmIdentifier(OID.sha256WithRsa),
    signature: toArrayBuffer(signRsa(signer, AsnConvert.serialize(tbsResponseData))),
    ...(delegate && { certs: [structureOf(delegate.certificate)] }),
  })
  const responseBytes = new ResponseBytes({
    responseType: OID.ocspBasic,
    response: new OctetString(AsnConvert.serialize(basic)),
  })
  const answer = new OCSPResponse({ responseStatus: OCSPResponseStatus.successful, responseBytes })
  return new Uint8Array(AsnConvert.serialize(answer))
}

const octets = (data: Uint8Array): ArrayBuffer => AsnConvert.serialize(new OctetString(data))

export function timestampAnswer(service: Identity, body: Buffer): Uint8Array {
  const { messageImprint, nonce, certReq } = AsnConvert.parse(body, TimeStampReq)
  const structure = structureOf(service.certificate)
  const { issuer, serialNumber } = structure.tbsCertificate
  const genTime = now()
  const content = AsnConvert.serialize(
    new TSTInfo({
      version: 1,
      policy: POLICY,
      messageImprint,
      serialNumber: toArrayBuffer(randomBytes(16).fill(1, 0, 1)),
      genTime,
      accuracy: new Accuracy({ seconds: 1 }),
      ...(nonce && { nonce }),
    }),
  )
  const certHash = new OctetString(digest('sha256', derOf(service.certificate)))
  const signedAttrs = [
    [OID.contentType, new asn1js.ObjectIdentifier({ value: OID.timestampInfo }).toBER()],
    [OID.signingTime, AsnConvert.serialize(new Time(genTime))],
    [OID.messageDigest, octets(digest('sha256', new Uint8Array(content)))],
    [
      OID.signingCertificateV2,
      AsnConvert.serialize(new SigningCertificateV2({ certs: [new ESSCertIDv2({ certHash })] })),
    ],
  ]
    .map(
      ([attrType, value]) =>
        new Attribute({ attrType: attrType as string, attrValues: [value as ArrayBuffer] }),
    )
    // In DER, the elements of a SET go in the order of their bytes.
    .map((attribute) => ({ attribute, der: AsnConvert.serialize(attribute) }))
    .toSorted((one, other) => Buffer.compare(Buffer.from(one.der), Buffer.from(other.der)))
  const signed = new asn1js.Set({ value: signedAttrs.map(({ der }) => asn1js.fromBER(der).result) }).toBER()
  const signer = new SignerInfo({
    version: 1,
    sid: new SignerIdentifier({ issuerAndSerialNumber: new IssuerAndSerialNumber({ issuer, serialNumber }) }),
    digestAlgorithm: algorithmIdentifier(OID.sha256),
    signedAttrs: signedAttrs.map(({ attribute }) => attribute),
    signatureAlgorithm: algorithmIdentifier(OID.sha256WithRsa),
    signature: new OctetString(signRsa(service, signed)),
  })
  const data = new SignedData({
    version: 3,
    digestAlgorithms: new DigestAlgorithmIdentifiers([algorithmIdentifier(OID.sha256)]),
    encapContentInfo: new EncapsulatedContentInfo({
      eContentType: OID.timestampInfo,
      eContent: new EncapsulatedContent({ single: new OctetString(content) }),
    }),
    ...(certReq && {
      certificates: new CertificateSet([new CertificateChoices({ certificate: structure })]),
    }),
    signerInfos: new SignerInfos([signer]),
  })
  const answer = new TimeStampResp({
    status: new PKIStatusInfo({ status: PKIStatus.granted }),
    timeStampToken: new ContentInfo({ contentType: OID.signedData, content: AsnConvert.serialize(data) }),
  })
  return new Uint8Array(AsnConvert.serialize(answer))
}
