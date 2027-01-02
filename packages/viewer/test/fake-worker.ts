import { parentPort } from 'node:worker_threads'

// Instead of checking, it does what the content says.
parentPort!.on('message', (content: Uint8Array) => {
  const order = Buffer.from(content).toString()
  if (order === 'block') while (true);
  if (order === 'break') throw new TypeError('the grade of Ana')
  if (order !== 'wait') parentPort!.postMessage({ checked: order })
})
