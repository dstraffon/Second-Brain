import type { Goal } from '../types'
import { usePersisted } from './storage'
import { uid } from './id'
import { addDays, daysBetween, fmt, parseKey, toKey, type DayKey } from './dates'

export const newGoal = (statement: string): Goal => ({ id: uid(), statement, createdAt: new Date().toISOString() })

/** Active goals in their saved order (newest first), and achieved ones newest first. */
export function splitGoals(goals: Goal[]) {
  const active = goals.filter((g) => !g.achievedAt)
  const achieved = goals.filter((g) => g.achievedAt).sort((a, b) => b.achievedAt!.localeCompare(a.achievedAt!))
  return { active, achieved }
}

/** Mark achieved, or reopen. Reopening drops the field so the stored shape stays as it was. */
export const achieveGoal = (g: Goal): Goal => ({ ...g, achievedAt: new Date().toISOString() })
export const reopenGoal = ({ achievedAt: _, ...g }: Goal): Goal => g

/** Sets or clears an optional field without leaving `undefined` behind in storage. */
export function withField<K extends 'why' | 'targetOn' | 'progress' | 'streakId'>(g: Goal, key: K, value: Goal[K] | undefined): Goal {
  const next = { ...g }
  if (value === undefined || value === '') delete next[key]
  else next[key] = value
  return next
}

const endOfMonth = (k: DayKey) => {
  const d = parseKey(k)
  return toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}
const endOfYear = (year: number) => `${year}-12-31`

/** Quick target picks: end of this month and year, next year, and a few spans. Same-day picks are merged. */
export function targetPicks(today: DayKey): { label: string; day: DayKey }[] {
  const year = Number(today.slice(0, 4))
  const picks = [
    { label: 'End of month', day: endOfMonth(today) },
    { label: `End of ${year}`, day: endOfYear(year) },
    { label: `End of ${year + 1}`, day: endOfYear(year + 1) },
    { label: 'In 30 days', day: addDays(today, 30) },
    { label: 'In 90 days', day: addDays(today, 90) },
  ]
  const seen = new Map<DayKey, { label: string; day: DayKey }>()
  // Later entries with the same day win, so "End of 2026" beats "End of month" on Dec 31's month.
  for (const p of picks) seen.set(p.day, p)
  return [...seen.values()].sort((a, b) => a.day.localeCompare(b.day))
}

/** "Dec 31", or "Dec 31, 2027" when it isn't this year. */
export function dayLabel(k: DayKey, today: DayKey) {
  return fmt(k, k.slice(0, 4) === today.slice(0, 4) ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

/** How much time is left, in the coarsest unit that still reads well. */
export function timeLeft(targetOn: DayKey, today: DayKey): { text: string; tone: 'normal' | 'soon' | 'past' } {
  const d = daysBetween(today, targetOn)
  if (d < 0) return { text: d === -1 ? 'was due yesterday' : `was due ${dayLabel(targetOn, today)}`, tone: 'past' }
  if (d === 0) return { text: 'due today', tone: 'soon' }
  if (d === 1) return { text: '1 day left', tone: 'soon' }
  if (d < 14) return { text: `${d} days left`, tone: d <= 7 ? 'soon' : 'normal' }
  if (d < 70) return { text: `${Math.round(d / 7)} weeks left`, tone: 'normal' }
  const months = Math.round(d / 30.4)
  return { text: months < 24 ? `${months} months left` : `${Math.round(d / 365)} years left`, tone: 'normal' }
}

/** "Nov 19", or "Nov 19, 2025" when it isn't this year. */
export function achievedLabel(iso: string) {
  const d = new Date(iso)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString(undefined, opts)
}

/** All goals, plus a helper to change one in place. Saved under `goals`, so it syncs like everything else. */
export function useGoals() {
  const [goals, setGoals] = usePersisted<Goal[]>('goals', [])
  const updateGoal = (id: string, fn: (g: Goal) => Goal) => setGoals((gs) => gs.map((g) => (g.id === id ? fn(g) : g)))
  return { goals, setGoals, updateGoal }
}
