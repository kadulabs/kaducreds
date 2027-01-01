import { readFile, writeFile } from 'node:fs/promises'
import { readCredential } from '../elm/credential.ts'
import { KaducredsError, hasCode, reasonOf } from '../errors.ts'
import { EUROPASS_WALLET, checkDeposit, depositCredential, recipientOf } from '../wallet.ts'
import { CommandError, findConfig, read } from './files.ts'
import { describeDeposit, messages } from './texts.ts'
import { trustOf } from './trust.ts'

/** What is written next to a credential when it is delivered. The email is there: it is also in the credential. */
interface Receipt {
  deposits: {
    credential: string
    to: string
    wallet: string
    status: 'deposited' | 'already-there'
    date: string
    viewerUrl?: string
  }[]
}

interface Output {
  out(text: string): void
  error(text: string): void
}

/** With two in a row, it is the service, and not those credentials. */
const MOST_FAILURES_IN_A_ROW = 2

/** Leave credentials in the wallets of their students, one after the other. It says if all of them are there. */
export async function deposit(
  files: readonly string[],
  values: { config?: string | undefined; to?: string | undefined; 'dry-run'?: boolean | undefined },
  { out, error }: Output,
): Promise<boolean> {
  if (files.length === 0) throw new CommandError(messages.fileMissing())
  if (files.length > 1 && values.to) throw new CommandError(messages.toForOne())
  const dryRun = values['dry-run'] ?? false
  const config = await findConfig(values.config)
  const trust = await trustOf(config)
  const url = config?.wallet?.url ?? EUROPASS_WALLET
  const options = { to: values.to, wallet: config?.wallet, trust }

  let right = 0
  let unavailable = 0
  for (const [index, file] of files.entries()) {
    try {
      const content = await read(file)
      const { credential } = readCredential(content)
      const to = recipientOf(credential, values.to)
      const receipt = await readReceipt(receiptOf(file))
      const before = receipt.deposits.find(
        (one) => one.credential === credential['id'] && one.to === to && one.wallet === url,
      )
      if (before) out(describeDeposit.before(file, new Date(before.date)))
      else if (dryRun) {
        await checkDeposit(content, options)
        out(describeDeposit.ready(file))
      } else {
        const { status, viewerUrl } = await depositCredential(content, options)
        unavailable = 0
        if (status === 'without-wallet') throw new CommandError(messages.withoutWallet())
        receipt.deposits.push({
          credential: String(credential['id']),
          to,
          wallet: url,
          status,
          date: new Date().toISOString(),
          ...(viewerUrl && { viewerUrl }),
        })
        await writeReceipt(receiptOf(file), receipt)
        out(describeDeposit[status](file))
      }
      right++
    } catch (reason) {
      if (!(reason instanceof KaducredsError || reason instanceof CommandError)) throw reason
      error(describeDeposit.failed(file, reason.message))
      if (hasCode(reason, 'wallet-rejected')) unavailable = 0
      if (!hasCode(reason, 'wallet-unavailable')) continue
      const left = files.length - index - 1
      if (++unavailable === MOST_FAILURES_IN_A_ROW && left > 0) {
        error(describeDeposit.stopped(left))
        break
      }
    }
  }
  if (files.length > 1) out(describeDeposit.summary(right, files.length, dryRun))
  return right === files.length
}

/** `0002-COM.sealed.jsonld` → `0002-COM.wallet.json` */
const receiptOf = (file: string): string => `${file.replace(/(\.sealed)?\.[^./\\]+$/, '')}.wallet.json`

async function readReceipt(file: string): Promise<Receipt> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { deposits: [] }
    throw error
  }
  // If it is not understood, nobody knows if the student already has it.
  try {
    const receipt = JSON.parse(text) as Receipt
    if (Array.isArray(receipt.deposits)) return receipt
  } catch {
    // It is said below.
  }
  throw new CommandError(messages.receiptWrong(file))
}

async function writeReceipt(file: string, receipt: Receipt): Promise<void> {
  try {
    await writeFile(file, `${JSON.stringify(receipt, null, 2)}\n`)
  } catch (error) {
    throw new CommandError(messages.receiptNotWritten(file, reasonOf(error)))
  }
}
