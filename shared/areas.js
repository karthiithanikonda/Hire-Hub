// Neighbourhoods of Guntur for the place picker. The positions are approximate.
export const areas = [
  ['Brodipet', 16.3035, 80.4378],
  ['Arundelpet', 16.3062, 80.4419],
  ['Lakshmipuram', 16.3098, 80.4287],
  ['Kothapet', 16.2992, 80.4497],
  ['Pattabhipuram', 16.3146, 80.4212],
  ['Vidya Nagar', 16.3247, 80.4172],
  ['Gorantla', 16.3391, 80.4098],
  ['Amaravathi Road', 16.3199, 80.4299],
  ['Railway Station', 16.3003, 80.4432],
  ['Old Guntur', 16.2921, 80.4603],
  ['Nallapadu', 16.2898, 80.3901],
  ['Chowdavaram', 16.2561, 80.3942],
].map(([name, lat, lng]) => ({ name, lat, lng }))

export const nearestArea = (point, distance) =>
  areas.map((a) => ({ ...a, km: distance(point, a) })).sort((a, b) => a.km - b.km)[0]
