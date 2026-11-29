import type { MiningProgress, MiningResult, WorkerMessage } from '../../engine/blockchain/mining'
import type { BlockHeader } from '../../engine/blockchain/model'

export function workerMining(header: BlockHeader, signal: AbortSignal, onProgress: (progress: MiningProgress) => void): Promise<MiningResult> {
  if (signal.aborted) return Promise.resolve({ status: 'cancelled', attempts: 0, elapsedMs: 0 })
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../workers/mining.worker.ts', import.meta.url), { type: 'module' })
    let progress = { attempts: 0, elapsedMs: 0 }
    const stop = () => {
      signal.removeEventListener('abort', abort)
      worker.terminate()
    }
    const abort = () => {
      stop()
      resolve({ status: 'cancelled', ...progress })
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === 'progress') {
        progress = data.progress
        onProgress(progress)
        return
      }
      stop()
      if (data.type === 'error') reject(new Error(data.message))
      else resolve(data.result)
    }
    worker.onerror = (event) => {
      stop()
      reject(new Error(event.message || 'The mining worker failed to start.'))
    }
    worker.onmessageerror = () => {
      stop()
      reject(new Error('The mining worker returned unreadable data.'))
    }
    try {
      worker.postMessage(header)
    } catch (error) {
      stop()
      reject(error)
    }
  })
}
