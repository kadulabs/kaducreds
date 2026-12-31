import {
  createDecipheriv,
  createHash,
  createHmac,
  createPrivateKey,
  type KeyObject,
  pbkdf2Sync,
  timingSafeEqual,
} from 'node:crypto'
import * as asn1js from 'asn1js'
import { type Certificate, certificateFrom } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'

// The files .p12 and .pfx (RFC 7292). Node.js opens them only to use them in a TLS connection, and never gives their key.

const OID = {
  data: '1.2.840.113549.1.7.1',
  encryptedData: '1.2.840.113549.1.7.6',
  keyBag: '1.2.840.113549.1.12.10.1.1',
  shroudedKeyBag: '1.2.840.113549.1.12.10.1.2',
  certBag: '1.2.840.113549.1.12.10.1.3',
  x509Certificate: '1.2.840.113549.1.9.22.1',
  pbes2: '1.2.840.113549.1.5.13',
  pbkdf2: '1.2.840.113549.1.5.12',
  tripleDes: '1.2.840.113549.1.12.1.3',
} as const

const AES: Record<string, { name: string; keyBytes: number }> = {
  '2.16.840.1.101.3.4.1.2': { name: 'aes-128-cbc', keyBytes: 16 },
  '2.16.840.1.101.3.4.1.22': { name: 'aes-192-cbc', keyBytes: 24 },
  '2.16.840.1.101.3.4.1.42': { name: 'aes-256-cbc', keyBytes: 32 },
}
const HMAC: Record<string, string> = {
  '1.2.840.113549.2.7': 'sha1',
  '1.2.840.113549.2.9': 'sha256',
  '1.2.840.113549.2.10': 'sha384',
  '1.2.840.113549.2.11': 'sha512',
}
/** The sizes, in bytes, of the result and of the block of each hash. */
const HASH: Record<string, { name: string; result: number; block: number }> = {
  '1.3.14.3.2.26': { name: 'sha1', result: 20, block: 64 },
  '2.16.840.1.101.3.4.2.1': { name: 'sha256', result: 32, block: 64 },
  '2.16.840.1.101.3.4.2.2': { name: 'sha384', result: 48, block: 128 },
  '2.16.840.1.101.3.4.2.3': { name: 'sha512', result: 64, block: 128 },
}

const unsupported = (what: string): KaducredsError => new KaducredsError('p12-not-supported', { what })
const damaged = (): KaducredsError => new KaducredsError('p12-not-valid')

// ---- reading ASN.1 --------------------------------------------------------------------------------------------------

type Node = asn1js.BaseBlock

function parse(content: Uint8Array): Node {
  const { offset, result } = asn1js.fromBER(new Uint8Array(content))
  if (offset === -1) throw damaged()
  return result as Node
}

function childrenOf(node: Node | undefined): Node[] {
  const value = node && 'value' in node.valueBlock ? node.valueBlock.value : undefined
  if (!Array.isArray(value)) throw damaged()
  return value as Node[]
}

const childOf = (node: Node | undefined, index = 0): Node => {
  const child = childrenOf(node)[index]
  if (!child) throw damaged()
  return child
}

function oidOf(node: Node | undefined): string {
  if (!(node instanceof asn1js.ObjectIdentifier)) throw damaged()
  return node.valueBlock.toString()
}

function numberOf(node: Node | undefined): number {
  if (!(node instanceof asn1js.Integer)) throw damaged()
  return node.valueBlock.valueDec
}

/** The content of an OCTET STRING, which some programs write in pieces. */
function bytesOf(node: Node | undefined): Buffer {
  if (!node) throw damaged()
  if (node.idBlock.isConstructed) return Buffer.concat(childrenOf(node).map(bytesOf))
  const { valueHexView } = node.valueBlock as { valueHexView?: Uint8Array }
  if (!valueHexView) throw damaged()
  return Buffer.from(valueHexView)
}

// ---- keys and ciphers -----------------------------------------------------------------------------------------------

/** What each derived key is for (RFC 7292, B.3). */
const PURPOSE = { cipherKey: 1, initialVector: 2, mac: 3 } as const

/** The own way of PKCS#12 to get a key from a password (RFC 7292, B.2). */
function deriveKey(
  { name, result, block }: (typeof HASH)[string] & object,
  {
    password,
    salt,
    purpose,
    iterations,
    length,
  }: {
    password: string
    salt: Buffer
    purpose: number
    iterations: number
    length: number
  },
): Buffer {
  const fill = (source: Buffer): Buffer => Buffer.alloc(block * Math.ceil(source.length / block), source)
  // The characters go in two bytes, the highest first, and with a zero at the end.
  const text = Buffer.from(`${password}\0`, 'utf16le').swap16()
  const diversifier = Buffer.alloc(block, purpose)
  let input = Buffer.concat([fill(salt), fill(text)])
  const pieces: Buffer[] = []
  for (let size = 0; size < length; size += result) {
    let piece = createHash(name).update(diversifier).update(input).digest()
    for (let round = 1; round < iterations; round++) piece = createHash(name).update(piece).digest()
    pieces.push(piece)
    input = addToEachBlock(input, Buffer.alloc(block, piece))
  }
  return Buffer.concat(pieces).subarray(0, length)
}

/** Add a number, and one more, to each block, as if it were a large number. */
function addToEachBlock(input: Buffer, number: Buffer): Buffer<ArrayBuffer> {
  const output = Buffer.from(input)
  for (let start = 0; start < output.length; start += number.length) {
    let carry = 1
    for (let index = number.length - 1; index >= 0; index--) {
      const sum = output[start + index]! + number[index]! + carry
      output[start + index] = sum & 0xff
      carry = sum >> 8
    }
  }
  return output
}

function decrypt(algorithm: Node, content: Buffer, password: string): Buffer {
  const [kind, parameters] = childrenOf(algorithm)
  const oid = oidOf(kind)
  const open = (name: string, key: Buffer, initialVector: Buffer): Buffer => {
    const decipher = createDecipheriv(name, key, initialVector)
    return Buffer.concat([decipher.update(content), decipher.final()])
  }
  if (oid === OID.pbes2) {
    const [derivation, cipher] = childrenOf(parameters)
    if (oidOf(childOf(derivation)) !== OID.pbkdf2) throw unsupported(oidOf(childOf(derivation)))
    const options = childrenOf(childOf(derivation, 1))
    const hmacNode = options.find((option) => option instanceof asn1js.Sequence)
    const hmac = hmacNode ? HMAC[oidOf(childOf(hmacNode))] : 'sha1'
    const aes = AES[oidOf(childOf(cipher))]
    if (!hmac || !aes) throw unsupported(oidOf(childOf(cipher)))
    const key = pbkdf2Sync(password, bytesOf(options[0]), numberOf(options[1]), aes.keyBytes, hmac)
    return open(aes.name, key, bytesOf(childOf(cipher, 1)))
  }
  if (oid === OID.tripleDes) {
    const [salt, iterations] = [bytesOf(childOf(parameters)), numberOf(childOf(parameters, 1))]
    const derive = (purpose: number, length: number): Buffer =>
      deriveKey(HASH['1.3.14.3.2.26']!, { password, salt, purpose, iterations, length })
    return open('des-ede3-cbc', derive(PURPOSE.cipherKey, 24), derive(PURPOSE.initialVector, 8))
  }
  // Above all RC2 with 40 bits, that Windows used for years.
  throw unsupported(oid)
}

/** It says if the password is right before trying to open anything with it. */
function checkPassword(macData: Node, content: Buffer, password: string): void {
  const [digestInfo, salt, iterations] = childrenOf(macData)
  const oid = oidOf(childOf(childOf(digestInfo)))
  const hash = HASH[oid]
  if (!hash) throw unsupported(oid)
  const key = deriveKey(hash, {
    password,
    salt: bytesOf(salt),
    purpose: PURPOSE.mac,
    iterations: iterations ? numberOf(iterations) : 1,
    length: hash.result,
  })
  const expected = bytesOf(childOf(digestInfo, 1))
  const mac = createHmac(hash.name, key).update(content).digest()
  if (mac.length !== expected.length || !timingSafeEqual(mac, expected))
    throw new KaducredsError('p12-wrong-password')
}

// ---- the file -------------------------------------------------------------------------------------------------------

export interface Pkcs12Content {
  key: KeyObject
  certificates: Certificate[]
}

export function readPkcs12(file: Uint8Array, password: string): Pkcs12Content {
  const [, authenticated, macData] = childrenOf(parse(file))
  if (oidOf(childOf(authenticated)) !== OID.data) throw unsupported(oidOf(childOf(authenticated)))
  const content = bytesOf(childOf(childOf(authenticated, 1)))
  if (macData) checkPassword(macData, content, password)

  const bags = childrenOf(parse(content)).flatMap((part) => {
    const kind = oidOf(childOf(part))
    const inside = childOf(childOf(part, 1))
    if (kind === OID.data) return childrenOf(parse(bytesOf(inside)))
    if (kind !== OID.encryptedData) return []
    const [, algorithm, encrypted] = childrenOf(childOf(inside, 1))
    return childrenOf(parse(decrypt(algorithm!, bytesOf(encrypted), password)))
  })

  let key: KeyObject | undefined
  const certificates: Certificate[] = []
  for (const bag of bags) {
    const kind = oidOf(childOf(bag))
    const value = childOf(childOf(bag, 1))
    if (kind === OID.shroudedKeyBag)
      key = privateKey(decrypt(childOf(value), bytesOf(childOf(value, 1)), password))
    else if (kind === OID.keyBag) key = privateKey(Buffer.from(value.toBER(false)))
    else if (kind === OID.certBag && oidOf(childOf(value)) === OID.x509Certificate)
      certificates.push(certificateFrom(bytesOf(childOf(childOf(value, 1)))))
  }
  if (!key) throw new KaducredsError('p12-without-key')
  return { key, certificates }
}

function privateKey(content: Buffer): KeyObject {
  try {
    return createPrivateKey({ key: content, format: 'der', type: 'pkcs8' })
  } catch (error) {
    throw unsupported(reasonOf(error))
  }
}
