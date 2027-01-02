import type { Institution, Verification } from 'kaducreds'

// What the page and the server say to each other.

/** What JSON makes of something: the dates are texts. */
export type Sent<Value> = Value extends Date
  ? string
  : Value extends object
    ? { [Key in keyof Value]: Sent<Value[Key]> }
    : Value

/** What is known of a credential: the result, each check, and what it says. */
export type CheckedCredential = Sent<Verification>

/** Why a file could not be checked. Nothing of this says that a credential is wrong. */
export type Refusal =
  | 'not-json'
  | 'not-a-credential'
  | 'too-deep'
  | 'too-big'
  /** There are too many people at the same time. */
  | 'busy'
  /** It was taking longer than any real one. */
  | 'too-long'
  | 'failed'
  /** It is not in any of the webs that the university has chosen. */
  | 'address-not-allowed'
  | 'address-not-found'
  /** The web where it is does not answer, or not with a file. */
  | 'address-failed'

/** Of whom the page is. Without it, of nobody. */
export interface Viewer {
  institution?: Pick<Institution, 'name' | 'website'> & { logo?: { forDark: boolean } }
}

export const MEGABYTE = 1_000_000
/** The ones that exist do not reach one. */
export const MOST_BYTES = 20 * MEGABYTE
