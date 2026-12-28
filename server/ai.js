// Runs a small language model on this computer. Nothing is sent to another service.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Tokenizer } from '@huggingface/tokenizers'
import * as ort from 'onnxruntime-web'

const folder = path.resolve(import.meta.dirname, '..', 'models', 'minilm')
const size = 384
const maxTokens = 256

async function load() {
  ort.env.wasm.numThreads = 1
  ort.env.logLevel = 'error'
  const json = async (name) => JSON.parse(await readFile(path.join(folder, name), 'utf8'))
  const [model, tokenizer, config] = await Promise.all([readFile(path.join(folder, 'model.onnx')), json('tokenizer.json'), json('tokenizer_config.json')])
  const session = await ort.InferenceSession.create(new Uint8Array(model))
  const words = new Tokenizer(tokenizer, config)

  /** A sentence becomes 384 numbers of length 1: the average over all its word pieces. */
  const run = async (text) => {
    let { ids } = words.encode(text.slice(0, 4000))
    if (ids.length > maxTokens) ids = [...ids.slice(0, maxTokens - 1), ids.at(-1)]
    const row = (value) => new ort.Tensor('int64', BigInt64Array.from(ids, (id) => BigInt(value ?? id)), [1, ids.length])
    const { last_hidden_state: out } = await session.run({ input_ids: row(), attention_mask: row(1), token_type_ids: row(0) })
    const vector = new Float32Array(size)
    for (let i = 0; i < out.data.length; i++) vector[i % size] += out.data[i]
    const length = Math.hypot(...vector)
    return vector.map((x) => x / length)
  }

  const recent = new Map()
  let queue = Promise.resolve() // the model works on one text at a time
  return {
    embed(text) {
      const key = text.trim()
      let vector = recent.get(key)
      if (!vector) {
        vector = queue.then(() => run(key))
        queue = vector.catch(() => {})
        recent.set(key, vector)
        vector.catch(() => recent.delete(key))
        if (recent.size > 500) recent.delete(recent.keys().next().value)
      }
      return vector
    },
  }
}

let loading
/** The model, loaded once. Without it the app still works and compares words only. */
export const loadAi = () => (loading ??= load().catch((error) => {
  console.error(`The language model could not start, so Hire-Hub compares words only. ${error.message}`)
  return null
}))

/** 1 for the same meaning, around 0 for texts that have nothing in common. */
export function similarity(a, b) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

/**
 * The meaning of a job: the average of two vectors, one for the title with its skills and one for the description.
 * A short search such as "chef" is closer to a short title than to a long text, so both are needed.
 */
export async function jobVector(ai, { title, description, skills }) {
  const [short, long] = [await ai.embed(`${title}, ${skills.join(', ')}`), await ai.embed(description)]
  return short.map((x, i) => (x + long[i]) / 2)
}

export async function personVector(ai, { about, skills }) {
  const text = [about, skills.join(', ')].filter(Boolean).join(' ')
  return text ? ai.embed(text) : null
}
