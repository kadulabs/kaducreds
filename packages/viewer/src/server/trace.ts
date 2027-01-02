/** Where it failed, and not the message: it could have something of a credential. */
export function traceOf({ name, stack = '' }: Error): string {
  const where = stack.split('\n').filter((line) => /^\s+at /.test(line))
  return [name, ...where].join('\n')
}
