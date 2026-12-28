// Finds skills in a text in two ways: by the words, and by the meaning of each sentence.
import { findSkills } from '../shared/skills.js'
import { similarity } from './ai.js'

const meanings = {
  'Customer service': 'I helped customers and answered their questions',
  Sales: 'I convinced people to buy products and reached sales targets',
  Billing: 'I took payments and gave receipts at the counter',
  'Stock keeping': 'I counted goods and kept the store room in order',
  Packing: 'I packed goods into boxes',
  'Two-wheeler licence': 'I can ride a scooter and have a licence for it',
  'Car driving': 'I drove a car or van',
  'Route knowledge': 'I know the streets of the city well',
  Cooking: 'I prepared meals in a kitchen',
  Baking: 'I made bread, biscuits and pastries',
  Serving: 'I brought food to the tables of guests in a restaurant',
  'Food hygiene': 'I kept a kitchen clean and food safe',
  'MS Excel': 'I made tables, formulas and charts on a computer',
  Accounting: 'I kept the books and prepared tax papers for a business',
  'Data entry': 'I typed records into a computer',
  'Front desk': 'I welcomed visitors, answered the phone and gave appointments',
  'HTML and CSS': 'I designed web pages',
  JavaScript: 'I programmed interactive websites',
  SQL: 'I stored and searched data in a database',
  'Machine learning': 'I trained a model that predicts something from data',
  'Graphic design': 'I designed posters and logos',
  'Social media': 'I managed the online pages of a shop and wrote posts',
  Photography: 'I took pictures at events',
  'Video editing': 'I cut and edited videos',
  Teaching: 'I taught children and helped them with their homework',
  Mathematics: 'I explained algebra and geometry',
  'Electrical work': 'I repaired fans, switches and cables in houses',
  Plumbing: 'I repaired taps and water pipes',
  Tailoring: 'I sewed and altered clothes',
  'Mobile repair': 'I replaced broken phone screens and batteries',
  'Vehicle repair': 'I repaired motorbikes and cars in a garage',
  'Patient care': 'I looked after sick or old people',
  Pharmacy: 'I sorted and sold medicines',
  Housekeeping: 'I cleaned rooms and houses',
  Security: 'I guarded a building at night',
}

// Chosen with the "tune" sentences in test/eval. One sentence is usually about one skill,
// so only skills almost as close as the best one are kept.
const closeEnough = 0.42
const nearBest = 0.9
let known

const sentences = (text) =>
  text.split(/[\n.!?;•]+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.split(' ').length >= 3 && s.length <= 300)

export async function readSkills(text, ai) {
  const skills = findSkills(text).map((name) => ({ name, from: 'words' }))
  if (!ai) return skills
  known ??= Promise.all(Object.entries(meanings).map(async ([name, meaning]) => ({ name, vector: await ai.embed(meaning) })))
  const best = new Map()
  // A long resume is mostly names and dates, so 60 sentences are enough.
  for (const sentence of sentences(text).slice(0, 60)) {
    const vector = await ai.embed(sentence)
    const scores = (await known).map(({ name, vector: meaning }) => ({ name, score: similarity(vector, meaning) }))
    const limit = Math.max(closeEnough, nearBest * Math.max(...scores.map((s) => s.score)))
    for (const { name, score } of scores) {
      if (score >= limit && score > (best.get(name)?.score ?? 0)) best.set(name, { score, sentence })
    }
  }
  const found = new Set(skills.map((s) => s.name))
  const more = [...best].filter(([name]) => !found.has(name)).sort((a, b) => b[1].score - a[1].score).slice(0, 6)
  return [...skills, ...more.map(([name, { sentence }]) => ({ name, from: 'meaning', quote: sentence.slice(0, 120) }))]
}
