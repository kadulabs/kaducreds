import { parentPort, workerData } from 'node:worker_threads'
import {
  type ErrorCode,
  KaducredsError,
  type VerifyOptions,
  europeanLists,
  readCertificates,
  validateCredential,
  verifyCredential,
} from 'kaducreds'
import type { Refusal } from '../api.ts'

// It checks one credential each time, in a thread of its own: what comes from outside can block it, and not the page.

export interface WorkerOptions {
  /** Files with the certificates in which the university trusts, besides the European lists. */
  roots: string[]
  europeanLists: boolean
  cacheDirectory: string
}
export type Answer = { checked: string } | { refusal: Refusal }

const REFUSALS: Partial<Record<ErrorCode, Refusal>> = {
  'file-not-json': 'not-json',
  'not-a-credential': 'not-a-credential',
  'credential-too-deep': 'too-deep',
}

const { roots, europeanLists: withLists, cacheDirectory } = workerData as WorkerOptions
const trust: VerifyOptions = {
  roots: await readCertificates(roots),
  lists: withLists && europeanLists({ cacheDirectory }),
}

// The first time it reads the European rules, which takes two seconds. Better before somebody is waiting.
await validateCredential({ type: ['VerifiableCredential', 'EuropeanDigitalCredential'] })

async function check(content: Uint8Array): Promise<Answer> {
  try {
    return { checked: JSON.stringify(await verifyCredential(content, trust)) }
  } catch (error) {
    const refusal = error instanceof KaducredsError && REFUSALS[error.code as ErrorCode]
    if (!refusal) throw error
    return { refusal }
  }
}

parentPort!.on('message', (content: Uint8Array) => {
  check(content).then(
    (answer) => parentPort!.postMessage(answer),
    (error: unknown) => {
      // Out of the promise, so that the thread ends and another one takes its place.
      setImmediate(() => {
        throw error
      })
    },
  )
})
