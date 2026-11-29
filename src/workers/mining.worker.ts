import { mineHeader, type WorkerMessage } from '../engine/blockchain/mining'
import type { BlockHeader } from '../engine/blockchain/model'

const send = (message: WorkerMessage) => self.postMessage(message)
self.addEventListener('message', (event: MessageEvent<BlockHeader>) => {
  void mineHeader(event.data, { onProgress: (progress) => send({ type: 'progress', progress }) })
    .then((result) => send({ type: 'result', result }))
    .catch((error: unknown) => send({ type: 'error', message: error instanceof Error ? error.message : 'Mining failed.' }))
}, { once: true })
