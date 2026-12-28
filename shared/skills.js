// Skills grouped by the kind of work. Skills of the same group count as related,
// so someone who knows billing gets part of the points for a job that asks for Tally.
// Each entry: the name that is shown, then other ways people write it.
export const groups = {
  shop: [
    ['Customer service', 'customer care', 'customer handling', 'customer support'],
    ['Sales', 'selling', 'salesman', 'sales executive', 'retail'],
    ['Billing', 'cashier', 'cash counter', 'pos'],
    ['Stock keeping', 'inventory', 'stock', 'store keeping', 'warehouse'],
    ['Packing', 'packaging'],
  ],
  delivery: [
    ['Two-wheeler licence', 'bike licence', 'two wheeler', 'bike', 'driving licence', 'motorcycle'],
    ['Car driving', 'driver', 'lmv licence', 'four wheeler'],
    ['Route knowledge', 'google maps', 'local routes', 'navigation'],
  ],
  food: [
    ['Cooking', 'chef', 'cook', 'kitchen'],
    ['Baking', 'baker', 'cakes'],
    ['Serving', 'waiter', 'waitress', 'steward'],
    ['Food hygiene', 'hygiene', 'fssai'],
  ],
  office: [
    ['MS Excel', 'excel', 'spreadsheets', 'google sheets'],
    ['Tally', 'tally prime', 'tally erp'],
    ['Accounting', 'accounts', 'bookkeeping', 'gst'],
    ['Data entry', 'typing', 'computer operator'],
    ['Front desk', 'reception', 'receptionist'],
  ],
  software: [
    ['JavaScript', 'js', 'es6'],
    ['React', 'reactjs', 'react.js'],
    ['Node.js', 'node', 'nodejs', 'express'],
    ['HTML and CSS', 'html', 'css', 'tailwind'],
    ['Python', 'django', 'flask', 'fastapi'],
    ['SQL', 'mysql', 'postgresql', 'database'],
    ['Machine learning', 'ml', 'scikit-learn', 'pytorch', 'deep learning'],
    ['Git', 'github'],
  ],
  design: [
    ['Graphic design', 'photoshop', 'canva', 'illustrator', 'poster design'],
    ['Social media', 'instagram', 'digital marketing', 'content writing'],
    ['Photography', 'camera', 'photo editing'],
    ['Video editing', 'premiere pro', 'capcut'],
  ],
  teaching: [
    ['Teaching', 'tutor', 'tuition', 'teacher'],
    ['Mathematics', 'maths', 'math'],
    ['Spoken English', 'english', 'communication'],
    ['Telugu', 'telugu typing'],
    ['Hindi'],
  ],
  trade: [
    ['Electrical work', 'electrician', 'wiring'],
    ['Plumbing', 'plumber'],
    ['Tailoring', 'stitching', 'tailor'],
    ['Mobile repair', 'phone repair', 'hardware repair'],
    ['Vehicle repair', 'mechanic', 'bike repair'],
  ],
  care: [
    ['Patient care', 'nursing', 'nurse', 'caretaker'],
    ['Pharmacy', 'pharmacist', 'medical shop'],
    ['Housekeeping', 'cleaning'],
    ['Security', 'watchman', 'security guard'],
  ],
}

const clean = (s) => String(s).toLowerCase().replace(/[^a-z0-9.+# ]+/g, ' ').replace(/\s+/g, ' ').trim()

const index = new Map() // any spelling -> { name, group }
for (const [group, list] of Object.entries(groups)) {
  for (const [name, ...others] of list) {
    for (const word of [name, ...others]) index.set(clean(word), { name, group })
  }
}

export const allSkills = Object.values(groups).flat().map(([name]) => name)

/** The usual name of a skill: "reactjs" becomes "React". Unknown skills keep the user's words. */
export const canonical = (skill) => index.get(clean(skill))?.name ?? String(skill).trim()

export const groupOf = (skill) => index.get(clean(skill))?.group ?? null

/** No duplicates, usual names. */
export const tidySkills = (skills) => {
  const seen = new Map()
  for (const s of skills) {
    const name = canonical(s)
    if (name) seen.set(name.toLowerCase(), name)
  }
  return [...seen.values()]
}

/** Skills that are mentioned in a job title or description. Longest names are looked up first. */
export function findSkills(text) {
  let rest = ` ${clean(text).replace(/\.(?= |$)/g, '')} `
  const found = new Set()
  for (const word of [...index.keys()].sort((a, b) => b.length - a.length)) {
    if (rest.includes(` ${word} `)) {
      found.add(index.get(word).name)
      rest = rest.replaceAll(` ${word} `, '  ')
    }
  }
  return [...found]
}
