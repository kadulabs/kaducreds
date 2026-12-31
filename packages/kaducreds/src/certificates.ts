import { X509Certificate as NativeCertificate } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { AsnConvert } from '@peculiar/asn1-schema'
import { Certificate as CertificateStructure } from '@peculiar/asn1-x509'
import * as x509 from './x509.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { request } from './http.ts'

export type Certificate = x509.X509Certificate

export function certificateFrom(data: string | Uint8Array): Certificate {
  return new x509.X509Certificate(typeof data === 'string' ? data : toArrayBuffer(data))
}

/** All the certificates of a PEM text, in its order. */
export function certificatesFromPem(text: string): Certificate[] {
  const blocks = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? []
  return blocks.map((block) => certificateFrom(block))
}

/** The certificates of several PEM files. */
export async function readCertificates(files: readonly string[]): Promise<Certificate[]> {
  const contents = await Promise.all(
    files.map(async (file) => {
      try {
        const certificates = certificatesFromPem(await readFile(file, 'utf8'))
        if (certificates.length === 0) throw new Error('PEM')
        return certificates
      } catch (error) {
        throw new KaducredsError('certificate-file-not-readable', { file, reason: reasonOf(error) })
      }
    }),
  )
  return contents.flat()
}

/** What is downloaded can be PEM or DER, whatever its address says. */
export function certificateFromFile(content: Buffer): Certificate {
  return certificateFrom(isPem(content) ? content.toString('latin1') : content)
}

export const isPem = (content: Buffer): boolean => content.subarray(0, 32).includes('-----BEGIN')
export const derOf = (certificate: Certificate): Buffer => Buffer.from(certificate.rawData)
export const publicKeyOf = (certificate: Certificate): Buffer => Buffer.from(certificate.publicKey.rawData)
export const structureOf = (certificate: Certificate): CertificateStructure =>
  AsnConvert.parse(certificate.rawData, CertificateStructure)

/** The libraries of ASN.1 ask for the exact memory, and a Buffer can be a part of a larger one. */
export function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return new Uint8Array(data).buffer
}

export const isSelfIssued = (certificate: Certificate): boolean => certificate.subject === certificate.issuer

export const isSame = (one: Certificate, other: Certificate): boolean => derOf(one).equals(derOf(other))

export const isValidAt = (certificate: Certificate, moment: Date): boolean =>
  certificate.notBefore <= moment && moment <= certificate.notAfter

const ORGANIZATION_IDENTIFIER = '2.5.4.97'

/** Who a certificate says that it is of. */
export interface Subject {
  name: string
  organization: string | undefined
  /** Such as `VATES-Q0000000J`: the kind of register, the country and the number. */
  organizationId: string | undefined
}

export function subjectOf(certificate: Certificate): Subject {
  const field = (name: string): string | undefined => certificate.subjectName.getField(name)[0]
  const organization = field('O')
  return {
    name: field('CN') ?? organization ?? certificate.subject,
    organization,
    organizationId: field(ORGANIZATION_IDENTIFIER),
  }
}

export const issuerNameOf = (certificate: Certificate): string =>
  certificate.issuerName.getField('CN')[0] ?? certificate.issuerName.getField('O')[0] ?? certificate.issuer

/** The serial number as a hexadecimal without zeros at the left, that each program writes in its own way. */
export const normalizeSerial = (serial: string | ArrayBuffer): string =>
  (typeof serial === 'string' ? serial : Buffer.from(serial).toString('hex')).toLowerCase().replace(/^0+/, '')

export const hasExtendedUsage = (certificate: Certificate, usage: string): boolean =>
  certificate.getExtension(x509.ExtendedKeyUsageExtension)?.usages.includes(usage) ?? false

/**
 * If `issuer` has issued `certificate`: its name, its signature, and that it is an authority. Without the last one,
 * anybody with a certificate of their own could issue others in the name of a university.
 *
 * `trusted` is for an issuer in which we already trust by another way: the oldest roots do not say that they are
 * authorities, because the extension to say it did not exist.
 */
export function isIssuedBy(certificate: Certificate, issuer: Certificate, { trusted = false } = {}): boolean {
  try {
    const nativeIssuer = new NativeCertificate(derOf(issuer))
    const native = new NativeCertificate(derOf(certificate))
    const saysNothing = issuer.getExtension(x509.BasicConstraintsExtension) === null
    if (!nativeIssuer.ca && !(trusted && saysNothing)) return false
    return native.checkIssued(nativeIssuer) && native.verify(nativeIssuer.publicKey)
  } catch {
    return false
  }
}

/** The addresses that a certificate gives to ask for its issuer (`caIssuers`) or for its state (`ocsp`). */
export function accessAddresses(certificate: Certificate, kind: 'caIssuers' | 'ocsp'): string[] {
  const names = certificate.getExtension(x509.AuthorityInfoAccessExtension)?.[kind] ?? []
  return names.filter(({ type }) => type === 'url').map(({ value }) => value)
}

export function crlAddresses(certificate: Certificate): string[] {
  const points = certificate.getExtension(x509.CRLDistributionPointsExtension)?.distributionPoints ?? []
  return points
    .flatMap((point) => point.distributionPoint?.fullName ?? [])
    .map((name) => name.uniformResourceIdentifier ?? '')
    .filter((url) => /^https?:/i.test(url))
}

const LONGEST_CHAIN = 8

/**
 * From a certificate to its root, or as far as it is possible: with the ones that are already known, and downloading
 * the others from the address that each certificate gives. Only for a certificate of ours: following the addresses of
 * a stranger would let them choose what this machine visits.
 */
export async function completeChain(
  certificate: Certificate,
  known: readonly Certificate[],
): Promise<[Certificate, ...Certificate[]]> {
  const chain: [Certificate, ...Certificate[]] = [certificate]
  let current = certificate
  while (!isSelfIssued(current) && chain.length < LONGEST_CHAIN) {
    const issuer =
      known.find((candidate) => isIssuedBy(current, candidate)) ?? (await downloadIssuer(current))
    if (!issuer) break
    chain.push(issuer)
    current = issuer
  }
  return chain
}

async function downloadIssuer(certificate: Certificate): Promise<Certificate | undefined> {
  for (const url of accessAddresses(certificate, 'caIssuers')) {
    try {
      const candidate = certificateFromFile(await request(url))
      if (isIssuedBy(certificate, candidate)) return candidate
    } catch {
      // It does not answer, or what it sends is not a certificate: the next address may work.
    }
  }
  return undefined
}
