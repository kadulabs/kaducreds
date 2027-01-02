import { type CheckedCredential, MOST_BYTES, type Refusal } from '../api.ts'

/** Why there is no answer about a credential. `offline` if the server has not even been reached. */
export type Problem = Refusal | 'offline'

export type Outcome = { checked: CheckedCredential; at: string } | { problem: Problem } | 'cancelled'

export async function checkFile(file: File, signal: AbortSignal): Promise<Outcome> {
  // It would be sent for nothing.
  if (file.size > MOST_BYTES) return { problem: 'too-big' }
  try {
    const answer = await fetch('./api/checks', { method: 'POST', body: file, signal })
    if (answer.ok)
      return { checked: (await answer.json()) as CheckedCredential, at: new Date().toISOString() }
    // Something that is between the server and here can also answer, in its own way.
    const said = (await answer.json().catch(() => ({}))) as { refusal?: Refusal }
    return { problem: said.refusal ?? (answer.status === 413 ? 'too-big' : 'failed') }
  } catch {
    return signal.aborted ? 'cancelled' : { problem: 'offline' }
  }
}
