import { errorMessages } from './messages.ts'

type Messages = typeof errorMessages
export type ErrorCode = keyof Messages
type Details<Code extends ErrorCode> = Parameters<Messages[Code]>

/**
 * Something that who uses the library can solve. `code` does not change between versions, so a program can look at it.
 * `message` is for people, in Spanish.
 */
export class KaducredsError<Code extends ErrorCode = ErrorCode> extends Error {
  override readonly name = 'KaducredsError'
  readonly code: Code
  readonly details: Details<Code>[0]

  constructor(code: Code, ...details: Details<Code>) {
    super((errorMessages[code] as (details?: unknown) => string)(details[0]))
    this.code = code
    this.details = details[0]
  }
}

export function hasCode<Code extends ErrorCode>(error: unknown, code: Code): error is KaducredsError<Code> {
  return error instanceof KaducredsError && error.code === code
}

/** What went wrong, for a message that explains it. `fetch` hides the reason in `cause`. */
export function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const { cause } = error
  if (cause instanceof AggregateError && cause.errors.length > 0) return reasonOf(cause.errors[0])
  return cause instanceof Error ? reasonOf(cause) : error.message
}
