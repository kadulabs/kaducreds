import { afterEach, expect, test } from 'vitest'
import { type Checker, type CheckerOptions, createChecker } from '../src/server/checker.ts'

const checkers: Checker[] = []
afterEach(async () => {
  for (const checker of checkers.splice(0)) await checker.close()
})

function open(options: Partial<CheckerOptions> = {}) {
  const checker = createChecker({
    worker: { roots: [], europeanLists: false, cacheDirectory: '' },
    script: new URL('./fake-worker.ts', import.meta.url),
    ...options,
  })
  checkers.push(checker)
  return (order: string) => checker.check(Buffer.from(order))
}

test('gives each one their answer, even if they arrive together', async () => {
  const check = open()
  const orders = Array.from({ length: 12 }, (_, index) => `credential ${index}`)
  expect(await Promise.all(orders.map(check))).toEqual(orders.map((checked) => ({ checked })))
})

test('goes on with the others when one blocks', async () => {
  const check = open({ timeLimit: 1500 })
  const blocked = check('block')
  expect(await check('another')).toEqual({ checked: 'another' })
  expect(await blocked).toEqual({ refusal: 'too-long' })
})

test('has the same threads after some that do not end', async () => {
  const check = open({ threads: 1, timeLimit: 1500 })
  expect(await Promise.all([check('block'), check('wait'), check('after')])).toEqual([
    { refusal: 'too-long' },
    { refusal: 'too-long' },
    { checked: 'after' },
  ])
})

test('goes on after a failure, that somebody has to look at', async () => {
  const failures: Error[] = []
  const check = open({ threads: 1, onFailure: (error) => failures.push(error) })
  expect(await Promise.all([check('break'), check('after')])).toEqual([
    { refusal: 'failed' },
    { checked: 'after' },
  ])
  expect(failures.map(({ name }) => name)).toEqual(['TypeError'])
})

test('does not let wait more than it can check', async () => {
  const check = open({ threads: 1, mostWaiting: 1, timeLimit: 1500 })
  const first = check('wait')
  const second = check('second')
  expect(await check('third')).toEqual({ refusal: 'busy' })
  expect(await Promise.all([first, second])).toEqual([{ refusal: 'too-long' }, { checked: 'second' }])
})
