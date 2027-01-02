import { Worker } from 'node:worker_threads'
import type { Answer, WorkerOptions } from './worker.ts'

export interface Checker {
  check(content: Uint8Array): Promise<Answer>
  close(): Promise<void>
}

export interface CheckerOptions {
  worker: WorkerOptions
  /** How many credentials at the same time. */
  threads?: number
  /** How many can wait for their turn. */
  mostWaiting?: number
  /** Milliseconds. Asking for the list of a country for the first time takes half a minute. */
  timeLimit?: number
  /** Something that is not of a credential, and that has to be looked at. */
  onFailure?: (error: Error) => void
  /** For the tests. */
  script?: URL
}

interface Job {
  content: Uint8Array
  done(answer: Answer): void
}

/** Check credentials in other threads, that are replaced if one of them does not answer or fails. */
export function createChecker(options: CheckerOptions): Checker {
  const {
    worker: workerData,
    threads = 2,
    mostWaiting = 20,
    timeLimit = 120_000,
    onFailure = () => {},
    script = new URL('./worker.ts', import.meta.url),
  } = options
  const waiting: Job[] = []
  const free: Worker[] = []
  const all = new Set<Worker>()
  let closed = false

  function start(): void {
    const worker = new Worker(script, { workerData, resourceLimits: { maxOldGenerationSizeMb: 1024 } })
    all.add(worker)
    // While it does something, `run` listens too.
    worker.on('error', onFailure)
    worker.on('exit', () => {
      all.delete(worker)
      const position = free.indexOf(worker)
      if (position >= 0) free.splice(position, 1)
    })
    free.push(worker)
  }

  function next(): void {
    const job = waiting[0]
    if (!job) return
    if (free.length === 0 && all.size < threads) start()
    const worker = free.pop()
    if (!worker) return
    waiting.shift()
    run(worker, job)
  }

  function run(worker: Worker, { content, done }: Job): void {
    const finish = (answer: Answer, isAlive: boolean): void => {
      clearTimeout(timer)
      worker.off('message', onMessage).off('exit', onExit)
      if (isAlive) free.push(worker)
      done(answer)
      next()
    }
    const onMessage = (answer: Answer): void => finish(answer, true)
    const onExit = (): void => finish({ refusal: 'failed' }, false)
    const timer = setTimeout(() => {
      all.delete(worker)
      void worker.terminate()
      finish({ refusal: 'too-long' }, false)
    }, timeLimit)
    worker.on('message', onMessage).on('exit', onExit)
    worker.postMessage(content)
  }

  // Ready before the first person arrives.
  start()
  return {
    check: (content) =>
      new Promise((done) => {
        if (closed || waiting.length >= mostWaiting) return done({ refusal: 'busy' })
        waiting.push({ content, done })
        next()
      }),
    close: async () => {
      closed = true
      await Promise.all([...all].map((worker) => worker.terminate()))
    },
  }
}
