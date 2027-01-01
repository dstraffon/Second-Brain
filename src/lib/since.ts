import type { SinceTracker } from '../types'
import { uid } from './id'
import { daysBetween, type DayKey } from './dates'

export const newTracker = (name: string, lastOn: DayKey): SinceTracker => ({ id: uid(), name, createdAt: new Date().toISOString(), lastOn })

/** Whole days since it last happened. Goes up at midnight, and never below 0 (e.g. after flying west). */
export const daysSince = (on: DayKey, today: DayKey) => Math.max(0, daysBetween(on, today))

/** It happened today: start again from 0, keeping the old day so the reset can be undone. */
export const resetTracker = (t: SinceTracker, today: DayKey): SinceTracker => (t.lastOn === today ? t : { ...t, lastOn: today, prevOn: t.lastOn })

/** A reset can be undone until the day is over. */
export const canUndo = (t: SinceTracker, today: DayKey) => !!t.prevOn && t.lastOn === today

export function undoReset({ prevOn, ...t }: SinceTracker): SinceTracker {
  return prevOn ? { ...t, lastOn: prevOn } : t
}

/** Set the last day by hand. That replaces any reset, so there's nothing left to undo. */
export const setLastOn = ({ prevOn: _, ...t }: SinceTracker, lastOn: DayKey): SinceTracker => ({ ...t, lastOn })
