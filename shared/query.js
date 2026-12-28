// Turns a sentence such as "part time shop job within 2 km, walk-in tomorrow" into filters.
// These are rules, not a language model, so the same sentence always gives the same result.
export const types = { full: 'Full-time', part: 'Part-time', intern: 'Internship', gig: 'Freelance' }

const typeWords = [
  ['part', /\bpart[- ]?time\b/],
  ['full', /\bfull[- ]?time\b|\bpermanent\b/],
  ['intern', /\bintern(ship)?s?\b/],
  ['gig', /\bfreelanc(e|er|ing)\b|\bgigs?\b|\btemporary\b/],
]
const filler = /\b(i|want|need|a|an|the|find|show|me|jobs?|work|for|in|on|with|and|or|near(by)?|my|home|house|close|to|please|looking|any|some|paying|pay|salary|rs|rupees|per|month)\b/g

export function parseQuery(input) {
  let text = ` ${String(input).toLowerCase().replace(/[₹,]/g, (c) => (c === ',' ? '' : ' '))} `
  const out = { types: [], radius: null, minPay: null, walkin: null, text: '' }
  const take = (re, use) => {
    const m = text.match(re)
    if (m) {
      use(m)
      text = text.replace(re, ' ')
    }
  }

  for (const [type, re] of typeWords) take(re, () => out.types.push(type))
  take(/\b(?:within|under|below|less than|upto|up to|in)?\s*(\d+(?:\.\d+)?)\s*(?:km|kms|kilomet(?:er|re)s?)\b/, (m) => (out.radius = Number(m[1])))
  take(/\bwalking distance\b/, () => (out.radius ??= 1.5))
  take(/\b(?:above|over|more than|at least|min(?:imum)?|from)?\s*(\d+(?:\.\d+)?)\s*(k|thousand)\b/, (m) => (out.minPay = Number(m[1]) * 1000))
  take(/\b(?:above|over|more than|at least|min(?:imum)?|from)\s*(?:rs\.?\s*)?(\d{3,6})\b/, (m) => (out.minPay ??= Number(m[1])))
  const day = /\btoday\b/.test(text) ? 'today' : /\btomorrow\b/.test(text) ? 'tomorrow' : null
  take(/\bwalk[- ]?ins?\b(\s+interviews?)?/, () => (out.walkin = 'any'))
  if (day) out.walkin = day
  text = text.replace(/\b(today|tomorrow|interviews?)\b/g, ' ')

  out.text = text.replace(filler, ' ').replace(/[^a-z0-9.+# ]/g, ' ').replace(/\s+/g, ' ').trim()
  return out
}

/** Monthly pay, so that a day rate and a monthly salary can be compared. 26 working days, 8 hours. */
export const monthlyPay = (amount, per) => amount * ({ month: 1, day: 26, hour: 208 }[per] ?? 1)
