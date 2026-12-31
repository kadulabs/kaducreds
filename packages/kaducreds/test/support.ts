import { readFile } from 'node:fs/promises'
import { afterAll, expect } from 'vitest'
import type { Certificate } from '../src/certificates.ts'
import type { Credential } from '../src/elm/credential.ts'
import type { ErrorCode } from '../src/errors.ts'
import { KaducredsError } from '../src/errors.ts'
import { type SealKey, softwareKey } from '../src/keys/key.ts'
import type { SealedDocument } from '../src/seal/jades.ts'
import { type SignOptions, signCredential } from '../src/sign.ts'
import { type Identity, type TestPki, createTestPki } from '../src/test-seal/pki.ts'
import { type TestServices, startTestServices } from '../src/test-seal/services.ts'
import { type Verification, type VerifyOptions, verifyCredential } from '../src/verify.ts'

export const examplePath = new URL('../../../examples/credential.jsonld', import.meta.url)
const exampleText = await readFile(examplePath, 'utf8')
/** A new one each time, so that a test can change it. */
export const example = (): Credential => JSON.parse(exampleText) as Credential

export interface Authority {
  pki: TestPki
  services: TestServices
  /** The key of an identity of this authority. */
  keyOf(identity: Identity, others?: readonly Certificate[]): Promise<SealKey>
  /** Seal the example, or another credential. */
  sign(options?: Partial<SignOptions>, credential?: object | string): Promise<SealedDocument>
  /** Verify trusting only in this authority. */
  verify(document: object | string, options?: VerifyOptions): Promise<Verification>
}

/** An authority with its services, that stop when the tests of the file end. */
export async function startAuthority(): Promise<Authority> {
  const services = await startTestServices()
  afterAll(services.close)
  const pki = await createTestPki(services.base)
  services.use(pki)
  const keyOf: Authority['keyOf'] = (identity, others = []) =>
    softwareKey('test', identity.key, [identity.certificate, ...others, pki.root.certificate])
  const key = await keyOf(pki.seal)
  return {
    pki,
    services,
    keyOf,
    sign: (options, credential = example()) =>
      signCredential(credential, { key, timestampUrl: services.timestampUrl, ...options }),
    verify: (document, options) =>
      verifyCredential(document, { roots: [pki.root.certificate], lists: false, ...options }),
  }
}

export async function expectError(promise: Promise<unknown>, code: ErrorCode): Promise<KaducredsError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(KaducredsError)
  expect((error as KaducredsError).code).toBe(code)
  return error as KaducredsError
}

type Component = Record<string, unknown>

/** What is added to a seal after signing it, without its encoding. */
export function componentsOf(document: SealedDocument): Component[] {
  return (document.signatures[0]!.header?.etsiU ?? []).map((one) =>
    typeof one === 'string'
      ? (JSON.parse(Buffer.from(one, 'base64url').toString()) as Component)
      : (one as Component),
  )
}

/** The same document with other components. */
export function withComponents(document: SealedDocument, components: readonly Component[]): SealedDocument {
  const etsiU = components.map((one) => Buffer.from(JSON.stringify(one)).toString('base64url'))
  return { ...document, signatures: [{ ...document.signatures[0]!, header: { etsiU } }] }
}

/** The name of the state and of the code of each check, to compare all of them at once. */
export const summaryOf = ({ checks }: Verification): Record<string, string> =>
  Object.fromEntries(Object.entries(checks).map(([name, { state, code }]) => [name, `${state} ${code}`]))
