import { digest, hashOf, sealAlgorithmFor, toJwsSignature } from '../algorithms.ts'
import { certificateFrom, completeChain } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { request } from '../http.ts'
import { type SealKey, readSecret } from './key.ts'

/**
 * A key that keeps a qualified provider, and that signs through the network, with the API of the Cloud Signature
 * Consortium, version 2. Only the hash of the credential leaves the university, and not the credential.
 */
export interface CscKeyConfig {
  type: 'csc'
  url: string
  /** The identifier that the provider gives to the seal. */
  credential: string
  clientId?: string
  /** The variable that has the secret of the client. */
  clientSecretEnv?: string
  /** The variable that has the token, if the provider gives one instead of a client. */
  accessTokenEnv?: string
  /** The variable that has the PIN of the seal, if the provider asks for it. */
  pinEnv?: string
  /** If each signature has to be authorized. Some providers do not ask for it with the seals. */
  authorize?: boolean
}

const HASH_OID = {
  sha256: '2.16.840.1.101.3.4.2.1',
  sha384: '2.16.840.1.101.3.4.2.2',
  sha512: '2.16.840.1.101.3.4.2.3',
}
const SIGNATURE_OID = {
  RS256: '1.2.840.113549.1.1.11',
  ES256: '1.2.840.10045.4.3.2',
  ES384: '1.2.840.10045.4.3.3',
  ES512: '1.2.840.10045.4.3.4',
}

interface CredentialInfo {
  key?: { status?: string }
  cert?: { certificates?: string[] }
}

export async function openCscKey(config: CscKeyConfig): Promise<SealKey> {
  const { credential, pinEnv, authorize = true } = config
  const base = config.url.replace(/\/+$/, '')
  const token = await accessToken(base, config)
  const ask = async <Answer>(path: string, body: object): Promise<Answer> => {
    const content = JSON.stringify({ credentialID: credential, ...body })
    return askJson(`${base}/csc/v2/${path}`, {
      body: content,
      type: 'application/json',
      authorization: `Bearer ${token}`,
    })
  }

  const { key, cert } = await ask<CredentialInfo>('credentials/info', { certificates: 'chain' })
  const certificates = (cert?.certificates ?? []).map((one) => certificateFrom(Buffer.from(one, 'base64')))
  const [certificate] = certificates
  if (!certificate) throw new KaducredsError('csc-without-certificate', { credential })
  if (key?.status && key.status !== 'enabled')
    throw new KaducredsError('csc-key-not-enabled', { credential, status: key.status })
  const algorithm = sealAlgorithmFor(certificate)

  return {
    description: `${base} (${credential})`,
    algorithm,
    chain: await completeChain(certificate, certificates),
    sign: async (data) => {
      const hash = {
        hashes: [digest(hashOf(algorithm), data).toString('base64')],
        hashAlgorithmOID: HASH_OID[hashOf(algorithm)],
      }
      const authorization = authorize
        ? await ask<{ SAD?: string }>('credentials/authorize', {
            numSignatures: 1,
            ...hash,
            ...(pinEnv && { PIN: readSecret(pinEnv) }),
          })
        : {}
      const { signatures } = await ask<{ signatures?: string[] }>('signatures/signHash', {
        ...hash,
        ...(authorization.SAD && { SAD: authorization.SAD }),
        signAlgo: SIGNATURE_OID[algorithm],
      })
      if (!signatures?.[0]) throw new KaducredsError('csc-failed', { url: base, reason: 'signatures' })
      return toJwsSignature(algorithm, Buffer.from(signatures[0], 'base64'))
    },
    close: async () => {},
  }
}

async function accessToken(base: string, config: CscKeyConfig): Promise<string> {
  if (config.accessTokenEnv) return readSecret(config.accessTokenEnv)
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.clientId ?? '',
    client_secret: readSecret(config.clientSecretEnv ?? 'KADUCREDS_CLIENT_SECRET'),
  })
  const url = `${base}/oauth2/token`
  const answer = await askJson<{ access_token?: string }>(url, {
    body,
    type: 'application/x-www-form-urlencoded',
  })
  if (!answer.access_token) throw new KaducredsError('csc-failed', { url, reason: 'access_token' })
  return answer.access_token
}

async function askJson<Answer>(
  url: string,
  options: { body: string | URLSearchParams; type: string; authorization?: string },
): Promise<Answer> {
  try {
    const content = await request(url, {
      method: 'POST',
      timeout: 30_000,
      accept: 'application/json',
      ...options,
    })
    return JSON.parse(content.toString('utf8')) as Answer
  } catch (error) {
    throw new KaducredsError('csc-failed', { url, reason: reasonOf(error) })
  }
}
