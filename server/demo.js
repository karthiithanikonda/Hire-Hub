// Example data. All people and businesses are invented.
import { areas } from '../shared/areas.js'
import { monthlyPay } from '../shared/query.js'
import { hashPassword } from './auth.js'
import { addDays, indiaNow, walkinState } from './time.js'

export const demoPassword = 'hirehub-demo'
const home = areas[0] // Brodipet, where the demo job seeker lives

/** A point so many kilometres from the demo home. 0 degrees is north. */
const at = (km, degrees) => {
  const a = (degrees * Math.PI) / 180
  return [home.lat + (km * Math.cos(a)) / 111.2, home.lng + (km * Math.sin(a)) / (111.2 * Math.cos((home.lat * Math.PI) / 180))]
}

const employers = [
  // email name, person, business, area, [lat, lng]
  ['shop', 'Lakshmi Rao', 'Sri Lakshmi Super Bazaar', 'Arundelpet', at(1, 60)],
  ['tech', 'Imran Shaik', 'Pixel Mango Labs', 'Lakshmipuram', at(2, 305)],
  ['courier', 'Suresh Babu', 'Chitti Express Couriers', 'Amaravathi Road', at(3, 335)],
  ['cafe', 'Anitha Reddy', 'Filter Coffee House', 'Brodipet', at(0.4, 200)],
  ['clinic', 'Dr. Kavya Nair', 'Nestham Family Clinic', 'Kothapet', at(1.5, 115)],
  ['school', 'Ramesh Varma', 'Akshara Tuition Centre', 'Vidya Nagar', at(3.6, 322)],
  ['works', 'Yusuf Khan', 'Khan Electricals and Repairs', 'Old Guntur', at(2.7, 128)],
  ['studio', 'Divya Teja', 'Peacock Design Studio', 'Pattabhipuram', at(2.3, 280)],
]

// employer, title, category, type, pay, per, [distance, direction], area, openings, skills, description, walk-in [in days, from, to, seats]
const jobs = [
  ['shop', 'Shop Assistant', 'Shop', 'full', 12000, 15000, 'month', [1, 60], 'Arundelpet', 3, ['Customer service', 'Billing'], 'Help customers find things, keep the shelves full and take turns at the cash counter. We teach the billing machine in the first week. One day off every week.', [0, '09:00', '20:00', 30]],
  ['tech', 'Software Intern', 'Software', 'intern', 8000, 12000, 'month', [2, 305], 'Lakshmipuram', 2, ['JavaScript', 'React', 'Git'], 'Part-time internship at a small startup with flexible hours for students. You build screens for our booking app in React, and a senior developer reviews your code every day.', [1, '16:00', '18:30', 12]],
  ['courier', 'Delivery Partner', 'Delivery', 'gig', 500, 900, 'day', [3, 335], 'Amaravathi Road', 10, ['Two-wheeler licence', 'Route knowledge'], 'Deliver parcels on your own schedule. Pick a morning or evening round and get paid the same day. Fuel is paid separately.', [0, '10:00', '19:00', 40]],
  ['cafe', 'Cafe Helper, evenings', 'Food', 'part', 80, 100, 'hour', [0.4, 200], 'Brodipet', 2, ['Serving', 'Customer service'], 'Serve coffee and snacks from 5 to 9 in the evening. Good for students. Dinner is included.', [0, '15:00', '21:00', 15]],
  ['cafe', 'Kitchen Cook', 'Food', 'full', 16000, 20000, 'month', [0.4, 200], 'Brodipet', 1, ['Cooking', 'Food hygiene'], 'Prepare South Indian breakfast and snacks with a team of three. Work starts at 5:30 in the morning and ends at 2.', null],
  ['shop', 'Billing Cashier', 'Shop', 'part', 8000, 9500, 'month', [1, 60], 'Arundelpet', 1, ['Billing', 'MS Excel'], 'Run the cash counter from 4 to 9 in the evening and close the day in an Excel sheet. Careful counting matters more than speed.', null],
  ['shop', 'Store Room Keeper', 'Shop', 'full', 13000, 14000, 'month', [1.3, 85], 'Railway Station', 1, ['Stock keeping', 'Packing'], 'Receive goods, check them against the bill and keep the store room in order. Some lifting of boxes up to 15 kg.', [2, '10:00', '13:00', 10]],
  ['clinic', 'Front Desk Assistant', 'Health', 'full', 13000, 16000, 'month', [1.5, 115], 'Kothapet', 1, ['Front desk', 'Spoken English', 'Telugu'], 'Welcome patients, give appointments and answer the phone in Telugu and English. Friendly and calm people wanted.', [1, '10:00', '12:00', 10]],
  ['clinic', 'Night Care Assistant', 'Health', 'full', 15000, 18000, 'month', [1.5, 115], 'Kothapet', 2, ['Patient care'], 'Help patients at night with food, medicine times and moving. A nurse is always on duty with you.', null],
  ['clinic', 'Pharmacy Helper', 'Health', 'part', 7000, 9000, 'month', [1.8, 140], 'Kothapet', 1, ['Pharmacy', 'Billing'], 'Sort medicines, check dates and prepare bills under the pharmacist from 5 to 9 in the evening.', null],
  ['tech', 'Junior Web Developer', 'Software', 'full', 22000, 30000, 'month', [2, 305], 'Lakshmipuram', 1, ['JavaScript', 'React', 'Node.js', 'SQL'], 'Build and look after web apps for local businesses. You own small features from the database to the screen. Freshers with a project to show are welcome.', null],
  ['tech', 'Data Intern, Python', 'Software', 'intern', 10000, 12000, 'month', [2.1, 300], 'Lakshmipuram', 1, ['Python', 'SQL', 'Machine learning'], 'Clean booking data, find patterns and train a simple model that predicts busy hours. Three months, about 20 hours a week.', null],
  ['courier', 'Parcel Sorter', 'Delivery', 'part', 350, 400, 'day', [3, 335], 'Amaravathi Road', 4, ['Packing', 'Stock keeping'], 'Sort parcels by area from 6 to 10 in the morning. No experience needed.', [2, '08:00', '11:00', 20]],
  ['courier', 'Van Driver', 'Delivery', 'full', 17000, 19000, 'month', [3.1, 338], 'Amaravathi Road', 2, ['Car driving', 'Route knowledge'], 'Drive a small van between Guntur and nearby towns. A driving licence for cars is needed.', null],
  ['school', 'Maths Tutor, classes 8 to 10', 'Teaching', 'part', 250, 350, 'hour', [3.6, 322], 'Vidya Nagar', 2, ['Teaching', 'Mathematics'], 'Teach small groups of eight students, four evenings a week. College students who explain well are welcome.', [1, '17:00', '19:00', 8]],
  ['school', 'Spoken English Trainer', 'Teaching', 'part', 9000, 12000, 'month', [3.6, 322], 'Vidya Nagar', 1, ['Spoken English', 'Teaching'], 'Lead relaxed speaking classes for young adults, one hour every morning.', null],
  ['school', 'Office Assistant', 'Office', 'full', 12000, 14000, 'month', [3.7, 318], 'Vidya Nagar', 1, ['MS Excel', 'Data entry', 'Front desk'], 'Keep student records in Excel, print papers and talk to parents.', null],
  ['works', 'Electrician', 'Repairs', 'full', 16000, 22000, 'month', [2.7, 128], 'Old Guntur', 2, ['Electrical work'], 'House wiring, fans and motors. You work in pairs and tools are given.', [0, '09:30', '18:30', 12]],
  ['works', 'Mobile Repair Trainee', 'Repairs', 'intern', 6000, 8000, 'month', [2.8, 122], 'Old Guntur', 2, ['Mobile repair'], 'Learn to change screens, batteries and charging ports. After three months you can stay as a technician.', null],
  ['works', 'Shop Accountant', 'Office', 'part', 8000, 10000, 'month', [2.7, 128], 'Old Guntur', 1, ['Tally', 'Accounting'], 'Enter bills in Tally and prepare GST papers, three days a week.', null],
  ['studio', 'Graphic Designer', 'Design', 'full', 18000, 25000, 'month', [2.3, 280], 'Pattabhipuram', 1, ['Graphic design', 'Social media'], 'Design posters, menus and social media posts for shops in the city. Send two pieces of your work.', [3, '11:00', '16:00', 10]],
  ['studio', 'Wedding Photographer, weekends', 'Design', 'gig', 2000, 3500, 'day', [2.3, 280], 'Pattabhipuram', 3, ['Photography', 'Social media'], 'Join our team at weddings on weekends. Bring your own camera or use one of ours.', null],
  ['studio', 'Video Editing Intern', 'Design', 'intern', 7000, 9000, 'month', [2.4, 276], 'Pattabhipuram', 1, ['Video editing'], 'Cut short videos for local shops. Flexible hours, and you can do half of the work from home.', null],
  ['courier', 'College Campus Runner', 'Delivery', 'gig', 300, 500, 'day', [7, 222], 'Chowdavaram', 5, ['Route knowledge'], 'Carry parcels from the gate to the hostels between classes. A bicycle is enough.', null],
]

const seekers = [
  ['seeker', 'Asha Devi', 'Second-year B.Tech student who builds small websites with React. Looking for flexible part-time work or an internship after college hours.', ['JavaScript', 'React', 'HTML and CSS', 'Customer service', 'Spoken English'], ['intern', 'part'], 5, home.name, [home.lat, home.lng]],
  ['ravi', 'Ravi Kumar', 'Three years at a clothing shop. Good with customers and fast at the counter.', ['Customer service', 'Sales', 'Billing'], ['full'], 6, 'Kothapet', at(1.4, 100)],
  ['meena', 'Meena Kumari', 'Looking for my first job. I like meeting people and learn quickly.', ['Telugu', 'Spoken English', 'Packing'], [], 4, 'Railway Station', at(0.9, 130)],
  ['john', 'John Prasad', 'Delivery rider for two years, I know every street in the city.', ['Two-wheeler licence', 'Route knowledge', 'Stock keeping'], ['gig', 'full'], 8, 'Pattabhipuram', at(2, 290)],
]

export const demoEmail = (name) => `${name}@demo.hirehub.local`

export async function seedDemo(db) {
  if (db.get('SELECT 1 FROM users LIMIT 1')) return refreshDemoDates(db)
  const password = await hashPassword(demoPassword)
  const { day } = indiaNow()
  const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString()

  db.transaction(() => {
    const ids = {}
    const addUser = (role, key, name, business, about, skills, types, radius, area, [lat, lng]) => {
      ids[key] = db.run('INSERT INTO users (role, name, business, email, password, about, skills, types, area, lat, lng, radius, demo, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?)',
        role, name, business, demoEmail(key), password, about, JSON.stringify(skills), JSON.stringify(types), area, lat, lng, radius, ago(500)).lastInsertRowid
    }
    for (const [key, name, business, area, place] of employers) addUser('employer', key, name, business, '', [], [], 5, area, place)
    for (const [key, name, about, skills, types, radius, area, place] of seekers) addUser('seeker', key, name, '', about, skills, types, radius, area, place)

    const jobIds = jobs.map(([who, title, category, type, min, max, per, spot, area, openings, skills, description, walkin], i) => {
      const [lat, lng] = at(...spot)
      const id = db.run('INSERT INTO jobs (employer_id, title, category, type, description, skills, pay_min, pay_max, pay_per, pay_month, openings, area, lat, lng, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        ids[who], title, category, type, description, JSON.stringify(skills), min, max, per, monthlyPay(max, per), openings, area, lat, lng, ago(3 + i * 7)).lastInsertRowid
      if (walkin) {
        const business = employers.find(([key]) => key === who)[2]
        db.run('INSERT INTO walkins (job_id, day, starts, ends, place, seats) VALUES (?,?,?,?,?,?)', id, addDays(day, walkin[0]), walkin[1], walkin[2], `${business}, ${area}`, walkin[3])
      }
      return id
    })

    const [shop, intern, delivery] = jobIds
    const apply = (job, who, status, note, hours) => db.run('INSERT INTO applications VALUES (?,?,?,?,?)', job, ids[who], status, note, ago(hours))
    apply(shop, 'ravi', 'shortlisted', 'I can start on Monday.', 20)
    apply(shop, 'meena', 'applied', 'This would be my first job. I live close by.', 6)
    apply(shop, 'john', 'applied', '', 2)
    apply(delivery, 'john', 'hired', '', 40)
    apply(intern, 'seeker', 'shortlisted', 'I built a timetable app in React for my class.', 18)
    const token = (job, who, n) => db.run('INSERT INTO tokens SELECT id, ?, ? FROM walkins WHERE job_id = ?', ids[who], n, job)
    token(shop, 'ravi', 1)
    token(shop, 'meena', 2)

    const chat = db.run('INSERT INTO chats (job_id, seeker_id, employer_id) VALUES (?,?,?)', intern, ids.seeker, ids.tech).lastInsertRowid
    const say = (who, body, seen, hours) => db.run('INSERT INTO messages (chat_id, sender_id, body, seen, created_at) VALUES (?,?,?,?,?)', chat, ids[who], body, seen, ago(hours))
    say('seeker', 'Hello! Can I work from 4 to 8 in the evening? My classes end at 3:30.', 1, 5)
    say('tech', 'Yes, that works for us. Most of our interns come after college.', 1, 4.8)
    say('tech', 'Come to the walk-in tomorrow and bring your laptop, so we can look at your timetable app together.', 0, 4.7)
  })
  refreshDemoDates(db, { keepTokens: true }) // interviews of today may already be over in the evening
}

/** Demo interviews that are over move to the coming days, so the radar is never empty. */
export function refreshDemoDates(db, { keepTokens = false } = {}) {
  const now = indiaNow()
  const rows = db.all('SELECT w.* FROM walkins w JOIN jobs j ON j.id = w.job_id JOIN users u ON u.id = j.employer_id WHERE u.demo = 1')
  rows.filter((w) => walkinState(w, now) === 'over').forEach((w, i) => {
    const today = { ...w, day: now.day }
    const next = i % 3 === 0 && walkinState(today, now) !== 'over' ? 0 : 1 + (i % 3)
    db.run('UPDATE walkins SET day = ? WHERE id = ?', addDays(now.day, next), w.id)
    if (!keepTokens) db.run('DELETE FROM tokens WHERE walkin_id = ?', w.id)
  })
}
