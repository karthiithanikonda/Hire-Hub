import { z } from 'zod'
import { types } from '../shared/query.js'
import { tidySkills } from '../shared/skills.js'

const text = (min, max) => z.string().trim().min(min).max(max)
const type = z.enum(Object.keys(types))
const skills = z.array(text(1, 40)).max(12).transform(tidySkills)
const place = { area: text(2, 80), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 10:30')

const profileFields = {
  name: text(2, 60),
  about: text(0, 600).default(''),
  skills: skills.default([]),
  types: z.array(type).max(4).default([]),
  radius: z.number().min(1).max(50).default(5),
  business: text(0, 80).default(''),
  ...place,
}

export const signup = z
  .object({
    role: z.enum(['seeker', 'employer']),
    email: z.email('Enter a valid email address').max(120).transform((s) => s.toLowerCase()),
    password: z.string().min(8, 'Use at least 8 characters').max(100),
    ...profileFields,
  })
  .refine((u) => u.role === 'seeker' || u.business.length > 1, { path: ['business'], message: 'Enter the name of your business' })

export const login = z.object({ email: z.string().trim().toLowerCase().max(120), password: z.string().max(100) })
export const profile = z.object(profileFields)

export const walkin = z
  .object({ day: z.iso.date(), starts: clock, ends: clock, place: text(3, 160), seats: z.number().int().min(1).max(200) })
  .refine((w) => w.starts < w.ends, { path: ['ends'], message: 'The end must be after the start' })

// Asking a worker for money is the usual sign of a fake job, so such posts are refused.
const asksMoney = /\b(registration|joining|training|security|processing|application|refundable)\s+(fees?|deposits?|charges?|amount)\b|\b(pay|deposit|send)\s+(us\s+)?(rs\.?|₹|inr)\s*\d+/i
const saysNoFee = /\bno\s+(registration|joining|training|security|processing|application|refundable)\s+(fees?|deposits?|charges?|amount)\b/gi

export const job = z
  .object({
    title: text(3, 80),
    category: text(2, 30),
    type,
    description: text(20, 2000),
    skills,
    payMin: z.number().int().min(1).max(1000000),
    payMax: z.number().int().min(1).max(1000000),
    payPer: z.enum(['month', 'day', 'hour']),
    openings: z.number().int().min(1).max(500),
    walkin: walkin.nullable().default(null),
    ...place,
  })
  .refine((j) => j.payMin <= j.payMax, { path: ['payMax'], message: 'The highest pay is below the lowest pay' })
  .refine((j) => !asksMoney.test(`${j.title} ${j.description}`.replace(saysNoFee, '')), {
    path: ['description'], message: 'Hire-Hub does not allow jobs that ask workers for a fee or deposit',
  })

export const apply = z.object({ note: text(0, 500).default('') })
export const status = z.object({ status: z.enum(['applied', 'shortlisted', 'hired', 'rejected']) })
export const reading = z.object({ text: z.string().max(5000) })
export const newPassword = z.object({ old: z.string().max(100), password: z.string().min(8, 'Use at least 8 characters').max(100) })
export const goodbye = z.object({ password: z.string().max(100) })
export const message = z.object({ body: text(1, 1000) })

const list = (allowed) => z.string().transform((s) => s.split(',').filter((x) => allowed.includes(x)))
export const search = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().min(0.5).max(50).optional(),
  q: z.string().max(200).default(''),
  types: list(Object.keys(types)).default([]),
  minPay: z.coerce.number().min(0).max(1000000).optional(),
  walkin: z.enum(['any', 'today', 'tomorrow']).optional(),
  sort: z.enum(['fit', 'near', 'match', 'pay', 'new']).optional(),
})
