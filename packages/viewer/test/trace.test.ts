import { expect, test } from 'vitest'
import { traceOf } from '../src/server/trace.ts'

test('of an error, the records say where it was, and nothing of the credential', () => {
  const error = new TypeError('Cannot read "Marcos Ejemplo"\nborn in 1990')
  const trace = traceOf(error)
  expect(trace).toMatch(/^TypeError\n\s+at .*trace\.test\.ts:\d+/)
  expect(trace).not.toMatch(/Marcos|1990/)
  expect(traceOf({ name: 'Error', message: 'Marcos' })).toBe('Error')
})
