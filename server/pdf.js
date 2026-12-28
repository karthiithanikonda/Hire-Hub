// Reads the text of a PDF in a separate thread, with limits on time and memory.
// A broken or hostile file can then stop only that thread, not the server.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

const maxPages = 10

if (!isMainThread && workerData?.pdf) {
  const { getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(workerData.pdf)
  let text = ''
  for (let n = 1; n <= Math.min(pdf.numPages, maxPages) && text.length < 30000; n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent()
    text += `${items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('')}\n`
  }
  parentPort.postMessage(text.slice(0, 30000))
}

export function readPdf(bytes, { seconds = 10 } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { pdf: new Uint8Array(bytes) }, resourceLimits: { maxOldGenerationSizeMb: 256 }, stdout: true, stderr: true })
    const timer = setTimeout(() => { worker.terminate(); reject(new Error('The file took too long to read')) }, seconds * 1000)
    const end = (use) => (value) => { clearTimeout(timer); worker.terminate(); use(value) }
    worker.once('message', end(resolve))
    worker.once('error', end(reject))
    worker.once('exit', end(() => reject(new Error('The file could not be read'))))
  })
}
