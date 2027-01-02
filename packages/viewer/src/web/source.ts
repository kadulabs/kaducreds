/** A credential that is in an address, and not in the computer of who opens it. */
export interface Remote {
  name: string
  address: string
}
export type Source = File | Remote

/** The one that the address of the page says: `#from=https://…`. Browsers keep for them what goes after a `#`. */
export function remoteIn(hash: string): Remote | undefined {
  const address = new URLSearchParams(hash.replace(/^#/, '')).get('from')
  return address ? { name: nameIn(address), address } : undefined
}

function nameIn(address: string): string {
  try {
    const { pathname, host } = new URL(address)
    return decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1)) || host
  } catch {
    return address
  }
}
