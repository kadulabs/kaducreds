import type Pkcs11Module from 'pkcs11js'
import { digest, hashOf, sealAlgorithmFor, toJwsSignature } from '../algorithms.ts'
import { type Certificate, certificateFrom, completeChain } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { type SealKey, readSecret } from './key.ts'

/** A cryptographic token or an HSM: the key never leaves the device. */
export interface Pkcs11KeyConfig {
  type: 'pkcs11'
  /** The library of the manufacturer, such as `/usr/lib/libcs_pkcs11_R3.so`. */
  library: string
  /** The label of the token. If there is only one, it is not needed. */
  token?: string
  /** The label of the key. Without it, the first one that has a certificate. */
  label?: string
  /** The variable that has the PIN. */
  pinEnv?: string
}

async function loadModule(): Promise<typeof Pkcs11Module> {
  try {
    const module = await import('pkcs11js')
    return module.default
  } catch {
    // It has to be compiled in each machine, so only who uses a device installs it.
    throw new KaducredsError('pkcs11-module-missing')
  }
}

/** What the device answers, and that a person can solve. */
const KNOWN_PROBLEMS = {
  CKR_PIN_INCORRECT: 'pin-incorrect',
  CKR_PIN_LOCKED: 'pin-locked',
  CKR_PIN_EXPIRED: 'pin-expired',
  CKR_TOKEN_NOT_PRESENT: 'token-missing',
} as const
export type Pkcs11Problem = (typeof KNOWN_PROBLEMS)[keyof typeof KNOWN_PROBLEMS]

function explain(error: unknown): KaducredsError {
  if (error instanceof KaducredsError) return error
  const reason = reasonOf(error)
  const code = /CKR_\w+/.exec(reason)?.[0]
  const problem =
    code && Object.hasOwn(KNOWN_PROBLEMS, code)
      ? KNOWN_PROBLEMS[code as keyof typeof KNOWN_PROBLEMS]
      : undefined
  return new KaducredsError('pkcs11-failed', { reason, problem })
}

export async function openPkcs11Key(config: Pkcs11KeyConfig): Promise<SealKey> {
  const { library, token, label, pinEnv = 'KADUCREDS_PIN' } = config
  const pkcs11 = await loadModule()
  const device = new pkcs11.PKCS11()
  let session: Buffer | undefined
  const close = async (): Promise<void> => {
    try {
      if (session) device.C_CloseSession(session)
    } finally {
      session = undefined
      device.C_Finalize()
    }
  }
  try {
    device.load(library)
    device.C_Initialize()
  } catch (error) {
    throw explain(error)
  }
  try {
    const slots = device.C_GetSlotList(true)
    const slot = token ? slots.find((one) => device.C_GetTokenInfo(one).label.trim() === token) : slots[0]
    if (!slot) throw new KaducredsError('pkcs11-token-not-found', { token })
    session = device.C_OpenSession(slot, pkcs11.CKF_SERIAL_SESSION)
    const opened = session
    device.C_Login(opened, pkcs11.CKU_USER, readSecret(pinEnv))

    const search = (template: Pkcs11Module.Template): Buffer[] => {
      device.C_FindObjectsInit(opened, template)
      try {
        return device.C_FindObjects(opened, 100)
      } finally {
        device.C_FindObjectsFinal(opened)
      }
    }
    const attribute = (object: Buffer, type: number): Buffer => {
      const [found] = device.C_GetAttributeValue(opened, object, [{ type }])
      return Buffer.from(found!.value as Buffer)
    }
    const certificates = search([{ type: pkcs11.CKA_CLASS, value: pkcs11.CKO_CERTIFICATE }]).map(
      (object) => ({
        id: attribute(object, pkcs11.CKA_ID),
        certificate: certificateFrom(attribute(object, pkcs11.CKA_VALUE)),
      }),
    )
    const keys = search([
      { type: pkcs11.CKA_CLASS, value: pkcs11.CKO_PRIVATE_KEY },
      ...(label ? [{ type: pkcs11.CKA_LABEL, value: label }] : []),
    ])
    const pair = keys
      .map((key) => ({ key, certificate: certificateOf(certificates, attribute(key, pkcs11.CKA_ID)) }))
      .find(({ certificate }) => certificate)
    if (!pair?.certificate) throw new KaducredsError('pkcs11-key-not-found', { label })

    const { key, certificate } = pair
    const algorithm = sealAlgorithmFor(certificate)
    return {
      description: `PKCS#11 ${library}${label ? ` (${label})` : ''}`,
      algorithm,
      chain: await completeChain(
        certificate,
        certificates.map((one) => one.certificate),
      ),
      sign: async (data) => {
        try {
          if (algorithm === 'RS256') {
            device.C_SignInit(opened, { mechanism: pkcs11.CKM_SHA256_RSA_PKCS }, key)
            return Buffer.from(device.C_Sign(opened, Buffer.from(data), Buffer.alloc(1024)))
          }
          // With ECDSA the device only signs the hash, that is calculated here.
          device.C_SignInit(opened, { mechanism: pkcs11.CKM_ECDSA }, key)
          const signature = device.C_Sign(opened, digest(hashOf(algorithm), data), Buffer.alloc(256))
          return toJwsSignature(algorithm, Buffer.from(signature))
        } catch (error) {
          throw explain(error)
        }
      },
      close,
    }
  } catch (error) {
    await close()
    throw explain(error)
  }
}

/** A key and its certificate have the same identifier in the device. */
const certificateOf = (
  certificates: { id: Buffer; certificate: Certificate }[],
  id: Buffer,
): Certificate | undefined => certificates.find((one) => one.id.equals(id))?.certificate
