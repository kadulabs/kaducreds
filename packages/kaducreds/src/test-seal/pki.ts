import { KeyObject, createPrivateKey, randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as x509 from '../x509.ts'
import { OID } from '../algorithms.ts'
import { type Certificate, certificatesFromPem } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'

// An authority of our own, to try the seals without asking anybody for one. Nobody trusts in it, unless they say so.

export interface Identity {
  certificate: Certificate
  key: KeyObject
}

export interface TestPki {
  /** The address of its services, which is written inside the certificates. */
  base: string
  root: Identity
  seal: Identity
  /** Another seal, with ECDSA. */
  ecdsaSeal: Identity
  timestamps: Identity
}

export interface TestOrganization {
  name: string
  /** As it goes in the certificates of a Spanish organisation: `VATES-` and its tax number. */
  id: string
}

export const EXAMPLE_ORGANIZATION: TestOrganization = {
  name: 'Universidad de Ejemplo',
  id: 'VATES-Q0000000J',
}

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
const RSA_KEY = { ...RSA, publicExponent: new Uint8Array([1, 0, 1]), modulusLength: 2048 }
const ECDSA_KEY = { name: 'ECDSA', namedCurve: 'P-256' }
const DAY = 24 * 60 * 60 * 1000

/** Its first byte is 01, so that all the programs write it in the same way. */
const serialNumber = (): string => `01${randomBytes(15).toString('hex')}`
const fromNow = (days: number): Date => new Date(Date.now() + days * DAY)
/** A comma or a plus sign inside a name would divide it. */
const escape = (text: string): string => text.replaceAll(/[\\,+"<>;=]/g, String.raw`\$&`)

export const signingKey = (key: KeyObject): Promise<CryptoKey> =>
  crypto.subtle.importKey('pkcs8', key.export({ type: 'pkcs8', format: 'der' }), RSA, true, ['sign'])

export interface CertificateRequest {
  subject: string
  extensions?: x509.Extension[]
  /** From when and until when, in days from now. */
  days?: [from: number, until: number]
  ecdsa?: boolean
}

/** A new key, and a certificate for it that `issuer` signs. */
export async function issueCertificate(issuer: Identity, request: CertificateRequest): Promise<Identity> {
  const { subject, extensions = [], days = [-1, 730], ecdsa = false } = request
  const keys = await crypto.subtle.generateKey(ecdsa ? ECDSA_KEY : RSA_KEY, true, ['sign', 'verify'])
  const certificate = await x509.X509CertificateGenerator.create({
    serialNumber: serialNumber(),
    subject,
    issuer: issuer.certificate.subject,
    notBefore: fromNow(days[0]),
    notAfter: fromNow(days[1]),
    publicKey: keys.publicKey,
    signingKey: await signingKey(issuer.key),
    signingAlgorithm: RSA,
    extensions: [
      await x509.AuthorityKeyIdentifierExtension.create(issuer.certificate, false),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      ...extensions,
    ],
  })
  return { certificate, key: KeyObject.from(keys.privateKey) }
}

export async function createTestPki(base: string, organization = EXAMPLE_ORGANIZATION): Promise<TestPki> {
  const name = (role: string, id = ''): string =>
    `C=ES, O=${escape(organization.name)}${id}, CN=${role} (SIN VALOR)`
  const rootKeys = await crypto.subtle.generateKey(RSA_KEY, true, ['sign', 'verify'])
  const rootCertificate = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: serialNumber(),
    name: name('AUTORIDAD DE PRUEBA'),
    notBefore: fromNow(-1),
    notAfter: fromNow(3650),
    keys: rootKeys,
    signingAlgorithm: RSA,
    extensions: [
      new x509.BasicConstraintsExtension(true, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
      await x509.SubjectKeyIdentifierExtension.create(rootKeys.publicKey),
    ],
  })
  const root = { certificate: rootCertificate, key: KeyObject.from(rootKeys.privateKey) }
  const crl = new x509.CRLDistributionPointsExtension([`${base}/root.crl`])
  const sealExtensions = [
    crl,
    new x509.KeyUsagesExtension(
      x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.nonRepudiation,
      true,
    ),
    new x509.AuthorityInfoAccessExtension({ ocsp: [`${base}/ocsp`], caIssuers: [`${base}/root.cer`] }),
  ]
  const id = `, 2.5.4.97=${escape(organization.id)}`
  return {
    base,
    root,
    seal: await issueCertificate(root, { subject: name('SELLO DE PRUEBA', id), extensions: sealExtensions }),
    ecdsaSeal: await issueCertificate(root, {
      subject: name('SELLO DE PRUEBA ECDSA', id),
      extensions: sealExtensions,
      ecdsa: true,
    }),
    timestamps: await issueCertificate(root, {
      subject: name('SELLOS DE TIEMPO DE PRUEBA'),
      extensions: [
        crl,
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
        new x509.ExtendedKeyUsageExtension([OID.timeStampingUsage], true),
        new x509.AuthorityInfoAccessExtension({ caIssuers: [`${base}/root.cer`] }),
      ],
    }),
  }
}

const IDENTITIES = { root: 'root', seal: 'seal', ecdsaSeal: 'seal-ecdsa', timestamps: 'timestamps' } as const
const BASE_FILE = 'services.json'

/** Each identity in two files: `<name>.pem`, with its certificate and its root, and `<name>.key.pem`. */
export async function saveTestPki(pki: TestPki, directory: string): Promise<void> {
  await mkdir(directory, { recursive: true })
  const root = pki.root.certificate.toString('pem')
  for (const [role, file] of Object.entries(IDENTITIES)) {
    const { certificate, key } = pki[role as keyof typeof IDENTITIES]
    const pem = role === 'root' ? root : `${certificate.toString('pem')}\n${root}`
    await writeFile(join(directory, `${file}.pem`), `${pem}\n`)
    const keyFile = join(directory, `${file}.key.pem`)
    await writeFile(keyFile, key.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600 })
    await chmod(keyFile, 0o600)
  }
  await writeFile(join(directory, BASE_FILE), `${JSON.stringify({ base: pki.base })}\n`)
}

export async function loadTestPki(directory: string): Promise<TestPki> {
  const read = (file: string): Promise<string> => readFile(join(directory, file), 'utf8')
  const identity = async (file: string): Promise<Identity> => ({
    certificate: certificatesFromPem(await read(`${file}.pem`))[0]!,
    key: createPrivateKey(await read(`${file}.key.pem`)),
  })
  try {
    return {
      base: (JSON.parse(await read(BASE_FILE)) as { base: string }).base,
      root: await identity(IDENTITIES.root),
      seal: await identity(IDENTITIES.seal),
      ecdsaSeal: await identity(IDENTITIES.ecdsaSeal),
      timestamps: await identity(IDENTITIES.timestamps),
    }
  } catch (error) {
    throw new KaducredsError('test-seal-not-found', { directory, reason: reasonOf(error) })
  }
}
