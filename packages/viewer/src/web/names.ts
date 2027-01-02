// The name of who issues it is the one of the certificate: an authority has checked that one. The one of the credential
// is only what somebody has written.

const alike = new Intl.Collator('es', { sensitivity: 'base', ignorePunctuation: true })

/** Certificates are often in capital letters, or without accents. */
export const isSameName = (one: string, other: string): boolean => alike.compare(one, other) === 0

/** How to say who has sealed it, and what the credential calls it if it is something else. */
export function provenName(
  written: string | undefined,
  sealed: string | undefined,
): { name: string; written?: string } {
  if (!sealed) return { name: written ?? '?' }
  if (!written) return { name: sealed }
  return isSameName(written, sealed) ? { name: written } : { name: sealed, written }
}
