import { setTimeout as sleep } from 'node:timers/promises'
import { type Static, Type } from 'typebox'
import { object } from './data/fields.ts'
import { type Credential, readCredential } from './elm/credential.ts'
import { listOf } from './elm/issuer.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { type Answer, exchange } from './http.ts'
import { type VerifyOptions, verifyCredential } from './verify.ts'

/** The wallet of the European Commission. Any university can leave credentials in it, without an account. */
export const EUROPASS_WALLET = 'https://europa.eu/europass/wallet'

/** What the university decides, in its configuration. */
export const WalletSchema = object('wallet', {
  // Without encryption, only in this machine.
  url: Type.Optional(
    Type.String({ pattern: String.raw`^(https://|http://(localhost|127\.0\.0\.1)(:\d+)?(/|$))\S*$` }),
  ),
  notify: Type.Optional(Type.Boolean()),
  temporaryWallet: Type.Optional(Type.Boolean()),
})
export type WalletConfig = Static<typeof WalletSchema>

export interface DepositOptions {
  /** The email of who receives it, or the address of their wallet. If it is not said, the email of the credential. */
  to?: string | undefined
  wallet?: WalletConfig | undefined
  /** In which seals we trust. Europass only admits the ones of the European lists. */
  trust?: VerifyOptions | undefined
  /** How many milliseconds to wait before each new attempt. */
  waits?: readonly number[] | undefined
}

export interface Deposit {
  /** `without-wallet`: that email does not have any, and `temporaryWallet` is `false`. It has not been delivered. */
  status: 'deposited' | 'already-there' | 'without-wallet'
  /** Where the student sees it. Who has this address also sees it. */
  viewerUrl?: string
}

const WAITS = [2000, 4000, 8000, 16_000, 32_000]
/** The service checks the seal before answering. */
const TIMEOUT = 180_000
const LONGEST_WAIT = 120_000

/**
 * Leave a sealed credential in the Europass wallet of a student. It cannot be taken back: only the student can remove it. So
 * before, it is verified.
 */
export async function depositCredential(
  content: Uint8Array | string | object,
  options: DepositOptions = {},
): Promise<Deposit> {
  const { wallet = {}, trust, waits = WAITS } = options
  const { url = EUROPASS_WALLET, notify = true, temporaryWallet = true } = wallet
  const recipient = await checkDeposit(content, { to: options.to, wallet, trust })
  // What it does when it is not said is not what its documentation says, so it is always said.
  const query = new URLSearchParams({
    [recipient.includes('@') ? 'userEmail' : 'walletAddress']: recipient,
    sendEmail: String(notify),
    createTemporalWallet: String(temporaryWallet),
  })
  const address = `${url.replace(/\/$/, '')}/api/v2/credentials?${query}`
  for (let attempt = 0; ; attempt++) {
    const result = await send(address, bytesOf(content), recipient)
    if ('status' in result) return result
    const wait = waits[attempt]
    if (!result.retry || wait === undefined)
      throw new KaducredsError('wallet-unavailable', { reason: result.reason })
    await sleep(Math.min(result.wait ?? wait, LONGEST_WAIT))
  }
}

/** Everything that is looked at before sending a credential, without sending it. It says who would receive it. */
export async function checkDeposit(
  content: Uint8Array | string | object,
  { to, wallet, trust }: Omit<DepositOptions, 'waits'> = {},
): Promise<string> {
  const { credential, sealed } = readCredential(content)
  if (!sealed) throw new KaducredsError('not-sealed')
  const recipient = recipientOf(credential, to)
  const { format, seal, issuer, validity, status } = (await verifyCredential(content, trust)).checks
  const states = [format.state, seal.state, issuer.state, validity.state]
  // One that does not say where to ask for it can be delivered.
  if (status.code !== 'without-status') states.push(status.state)
  if (states.some((state) => state !== 'ok'))
    throw new KaducredsError(states.includes('failed') ? 'deposit-not-valid' : 'deposit-not-verified')
  if ((wallet?.url ?? EUROPASS_WALLET) === EUROPASS_WALLET && seal.details.trust?.kind !== 'european-list')
    throw new KaducredsError('deposit-seal-not-european')
  return recipient
}

/** Who receives a credential if nobody says another thing: the email that it has. */
export function recipientOf({ credentialSubject }: Credential, to?: string): string {
  if (to) return to
  const points = listOf((credentialSubject as { contactPoint?: ContactPoint } | undefined)?.contactPoint)
  const email = points
    .flatMap(({ emailAddress }) => listOf(emailAddress))
    .find(({ id }) => id?.startsWith('mailto:'))
  if (!email) throw new KaducredsError('deposit-without-email')
  return email.id!.slice('mailto:'.length)
}
interface ContactPoint {
  emailAddress?: { id?: string } | { id?: string }[]
}

const bytesOf = (content: Uint8Array | string | object): Uint8Array<ArrayBuffer> =>
  Buffer.from(
    typeof content === 'string' || content instanceof Uint8Array ? content : JSON.stringify(content),
  )

interface Failure {
  /** Without the address of the request, that has the email of the student. Nothing, if it has not been understood. */
  reason: string | undefined
  retry: boolean
  /** What the service asks to wait, in milliseconds. */
  wait?: number | undefined
}

async function send(
  address: string,
  credential: Uint8Array<ArrayBuffer>,
  recipient: string,
): Promise<Deposit | Failure> {
  const body = new FormData()
  // By the end of the name, the service knows that it is not one of the old ones, in XML.
  body.append('_credential', new Blob([credential], { type: 'application/ld+json' }), 'credential.jsonld')
  let answer: Answer
  try {
    answer = await exchange(address, { method: 'POST', body, timeout: TIMEOUT, redirect: 'manual' })
  } catch (error) {
    return { reason: reasonOf(error), retry: true }
  }
  const { status, headers } = answer
  const said = jsonOf(answer)
  if (status === 204) return { status: 'without-wallet' }
  if (status < 300) {
    // While it is being repaired it answers 200 with a web page, to anything.
    if (typeof said?.['uuid'] !== 'string') return { reason: undefined, retry: false }
    const viewerUrl = said['viewerURL']
    return { status: 'deposited', ...(typeof viewerUrl === 'string' && { viewerUrl }) }
  }
  if (status < 400) return { reason: `HTTP ${status}`, retry: false }
  // Also when the first attempt arrived, and what was lost was its answer.
  if (status === 409) return { status: 'already-there' }
  const code = typeof said?.['code'] === 'string' ? said['code'] : undefined
  const message = typeof said?.['message'] === 'string' ? said['message'] : ''
  const reason = [`HTTP ${status}`, code, message.replaceAll(recipient, '…').slice(0, 200)]
    .filter(Boolean)
    .join(' ')
  if (status < 500 && status !== 429) throw new KaducredsError('wallet-rejected', { code, reason })
  // A wallet that does not exist was also a 500 until the end of 2026.
  if (code === WALLET_NOT_FOUND) throw new KaducredsError('wallet-rejected', { code, reason })
  const seconds = Number(headers.get('retry-after') ?? Number.NaN)
  return { reason, retry: true, wait: seconds >= 0 ? seconds * 1000 : undefined }
}

const WALLET_NOT_FOUND = 'WL-0003'

function jsonOf({ content }: Answer): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(content.toString('utf8'))
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}
