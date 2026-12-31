#!/usr/bin/env node
import { EXIT, run } from './run.ts'

try {
  process.exitCode = await run(process.argv.slice(2), {
    out: (text) => process.stdout.write(`${text}\n`),
    error: (text) => process.stderr.write(`${text}\n`),
  })
} catch (error) {
  // A mistake of ours. Without this, Node would end with 1, that here means that the credential is not valid.
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`)
  process.exitCode = EXIT.failed
}
