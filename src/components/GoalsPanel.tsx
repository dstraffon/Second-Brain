import { useState } from 'react'
import type { Goal, Streak } from '../types'
import { usePersisted } from '../lib/storage'
import { confirmDelete } from '../lib/confirm'
import { uid } from '../lib/id'
import type { DayKey } from '../lib/dates'
import { currentCount, loggedToday, toggleDay } from '../lib/streaks'
import { achieveGoal, achievedLabel, dayLabel, newGoal, reopenGoal, splitGoals, targetPicks, timeLeft, useGoals, withField } from '../lib/goals'
import { Card, type FocusProps } from './Card'

/** Set by the tile's "N achieved" link, so the full view opens with that section showing. */
let showAchievedNext = false

/**
 * Goals: short statements to work toward, like a New Year's resolution.
 * Each can carry a why, a target date, hand-set progress, and a linked streak
 * for the daily habit behind it (shown with its own Log button, so the goal
 * and the habit stay one thing rather than two copies).
 */
export function GoalsPanel({ today, ...focus }: { today: DayKey } & FocusProps) {
  const { goals, setGoals, updateGoal } = useGoals()
  const [streaks, setStreaks] = usePersisted<Streak[]>('streaks', [])
  const { active, achieved } = splitGoals(goals)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [showAchieved, setShowAchieved] = useState(() => {
    const v = showAchievedNext
    showAchievedNext = false
    return v
  })

  const add = () => {
    const s = draft.trim()
    if (!s) return
    const g = newGoal(s)
    setGoals((gs) => [g, ...gs])
    setDraft('')
    // Open it right away so a why or a date can follow, without having to.
    setEditing(g.id)
  }

  const remove = (g: Goal) =>
    confirmDelete({
      title: 'Delete this goal?',
      name: g.statement,
      detail: g.streakId && streaks.some((s) => s.id === g.streakId) ? 'Its linked streak stays in Streaks.' : undefined,
      onConfirm: () => {
        setGoals((gs) => gs.filter((x) => x.id !== g.id))
        setEditing(null)
      },
    })

  const row = (g: Goal, isAchieved = false) => (
    <GoalRow
      key={g.id}
      goal={g}
      today={today}
      big={focus.expanded}
      streaks={streaks}
      editing={editing === g.id}
      onEdit={() => setEditing((e) => (e === g.id ? null : g.id))}
      update={(fn) => updateGoal(g.id, fn)}
      logStreak={(id) => setStreaks((ss) => ss.map((s) => (s.id === id ? toggleDay(s, today, today) : s)))}
      startStreak={() => {
        const s: Streak = { id: uid(), name: g.statement, createdAt: new Date().toISOString(), checkins: [], autoReset: false, countFrom: null, best: 0 }
        setStreaks((ss) => [...ss, s])
        updateGoal(g.id, (x) => withField(x, 'streakId', s.id))
      }}
      onAchieve={() => {
        updateGoal(g.id, achieveGoal)
        setEditing(null)
      }}
      onReopen={isAchieved ? () => updateGoal(g.id, reopenGoal) : undefined}
      onDelete={() => remove(g)}
    />
  )

  return (
    <Card title="Goals" className="goals" id="goals" foldId="goals" foldedSummary={active.length ? `${active.length} active` : null} {...focus}>
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input
          id="quick-goal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="New goal…"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={140}
        />
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Add
        </button>
      </form>
      {active.length > 0 && <ul className={`goal-list ${focus.expanded ? 'grid' : ''}`}>{active.map((g) => row(g))}</ul>}
      {active.length === 0 && (
        <p className="empty">
          {achieved.length
            ? 'Every goal is achieved. Set a new one above.'
            : 'Write down something you’re working toward, like a resolution for the new year.'}
        </p>
      )}
      {achieved.length > 0 && !focus.expanded && focus.onExpand && (
        <button
          type="button"
          className="resolved-link"
          onClick={() => {
            showAchievedNext = true
            focus.onExpand!()
          }}
        >
          {achieved.length} achieved <span aria-hidden>›</span>
        </button>
      )}
      {achieved.length > 0 && focus.expanded && (
        <div className="resolved-section">
          <button type="button" className="resolved-toggle" aria-expanded={showAchieved} onClick={() => setShowAchieved((v) => !v)}>
            <span className="caret" aria-hidden>
              ›
            </span>
            Achieved
            <span className="count">{achieved.length}</span>
          </button>
          {showAchieved && <ul className="goal-list grid achieved">{achieved.map((g) => row(g, true))}</ul>}
        </div>
      )}
    </Card>
  )
}

function GoalRow(props: {
  goal: Goal
  today: DayKey
  big?: boolean
  streaks: Streak[]
  editing: boolean
  onEdit: () => void
  update: (fn: (g: Goal) => Goal) => void
  logStreak: (id: string) => void
  startStreak: () => void
  onAchieve: () => void
  onReopen?: () => void
  onDelete: () => void
}) {
  const { goal: g, today, editing } = props
  const streak = g.streakId ? props.streaks.find((s) => s.id === g.streakId) : undefined
  const left = g.targetOn && !g.achievedAt ? timeLeft(g.targetOn, today) : null
  const count = streak ? currentCount(streak, today) : 0
  const logged = streak ? loggedToday(streak, today) : false
  const editId = `goal-edit-${g.id}`

  return (
    <li className={`goal ${editing ? 'editing' : ''} ${props.onReopen ? 'is-achieved' : ''}`}>
      <button
        type="button"
        className="goal-btn"
        onClick={props.onReopen ? undefined : props.onEdit}
        aria-expanded={props.onReopen ? undefined : editing}
        aria-controls={editing ? editId : undefined}
        title={props.onReopen ? undefined : editing ? 'Close' : 'Edit goal'}
        disabled={!!props.onReopen}
      >
        <span className="goal-statement">{g.statement}</span>
        {g.why && <span className={`goal-why ${props.big ? '' : 'clamp'}`}>{g.why}</span>}
        {(g.targetOn || g.achievedAt) && (
          <span className="goal-meta">
            {g.achievedAt ? (
              <>Achieved {achievedLabel(g.achievedAt)}</>
            ) : (
              <>
                By {dayLabel(g.targetOn!, today)}
                {left && <span className={`goal-left ${left.tone}`}> · {left.text}</span>}
              </>
            )}
          </span>
        )}
        {g.progress !== undefined && (
          <span className="goal-progress">
            <span className="progress" aria-hidden>
              <span style={{ width: `${g.progress}%` }} />
            </span>
            <span className="goal-pct">{g.progress}%</span>
          </span>
        )}
      </button>
      {streak && !props.onReopen && !editing && (
        <div className="goal-streak">
          <span className="goal-streak-name" title={`Linked streak: ${streak.name}`}>
            <span className="streak-ico" aria-hidden>
              ↻
            </span>
            {streak.name === g.statement ? 'Daily streak' : streak.name}
            <span className="muted"> · {count === 1 ? '1 day' : `${count} days`}</span>
          </span>
          <button
            type="button"
            className={`btn log small ${logged ? 'on' : ''}`}
            onClick={() => props.logStreak(streak.id)}
            aria-pressed={logged}
            title={logged ? 'Logged today' : 'Log today'}
          >
            {logged ? '✓' : 'Log'}
          </button>
        </div>
      )}
      {props.onReopen && (
        <button type="button" className="btn small reopen-btn" onClick={props.onReopen} title="Move this goal back to your active goals">
          Reopen
        </button>
      )}
      {editing && <GoalEditor id={editId} {...props} />}
    </li>
  )
}

function GoalEditor(props: Parameters<typeof GoalRow>[0] & { id: string }) {
  const { goal: g, today } = props
  const set = <K extends 'why' | 'targetOn' | 'progress' | 'streakId'>(k: K, v: Goal[K] | undefined) => props.update((x) => withField(x, k, v))
  const [statement, setStatement] = useState(g.statement)
  const saveStatement = () => {
    const s = statement.trim()
    if (s && s !== g.statement) props.update((x) => ({ ...x, statement: s }))
    else setStatement(g.statement)
  }

  return (
    <div className="goal-editor" id={props.id} data-esc-cancel onKeyDown={(e) => e.key === 'Escape' && props.onEdit()}>
      <label className="goal-field">
        <span>Goal</span>
        <input value={statement} maxLength={140} onChange={(e) => setStatement(e.target.value)} onBlur={saveStatement} onKeyDown={(e) => e.key === 'Enter' && saveStatement()} />
      </label>
      <label className="goal-field">
        <span>Why it matters</span>
        <textarea rows={2} defaultValue={g.why ?? ''} placeholder="Optional" maxLength={300} onBlur={(e) => set('why', e.target.value.trim() || undefined)} />
      </label>
      <div className="goal-field">
        <span>Reach it by</span>
        <div className="goal-picks">
          {targetPicks(today).map((p) => (
            <button key={p.day} type="button" className={`chip small ${g.targetOn === p.day ? 'on' : ''}`} onClick={() => set('targetOn', p.day)}>
              {p.label}
            </button>
          ))}
          <input type="date" className="date-input" aria-label="Pick any date" min={today} value={g.targetOn ?? ''} onChange={(e) => e.target.value && set('targetOn', e.target.value)} />
          {g.targetOn && (
            <button type="button" className="chip small ghost" onClick={() => set('targetOn', undefined)}>
              No date
            </button>
          )}
        </div>
      </div>
      <div className="goal-field">
        <span>Progress</span>
        {g.progress === undefined ? (
          <div className="goal-picks">
            <button type="button" className="chip small" onClick={() => set('progress', 0)}>
              Track progress
            </button>
          </div>
        ) : (
          <div className="goal-picks">
            <input
              type="range"
              className="goal-range"
              min={0}
              max={100}
              step={5}
              value={g.progress}
              aria-label="Progress"
              onChange={(e) => set('progress', Number(e.target.value))}
            />
            <span className="goal-pct">{g.progress}%</span>
            <button type="button" className="chip small ghost" onClick={() => set('progress', undefined)}>
              Don’t track
            </button>
          </div>
        )}
      </div>
      <div className="goal-field">
        <span>Daily streak</span>
        <div className="goal-picks">
          {props.streaks.length > 0 && (
            <select value={props.streaks.some((s) => s.id === g.streakId) ? g.streakId : ''} onChange={(e) => set('streakId', e.target.value || undefined)} aria-label="Linked streak">
              <option value="">None</option>
              {props.streaks.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {!props.streaks.some((s) => s.id === g.streakId) && (
            <button type="button" className="chip small" onClick={props.startStreak} title="Adds a streak with this goal’s name and links it">
              + Start one for this goal
            </button>
          )}
        </div>
      </div>
      <div className="goal-actions">
        <button type="button" className="btn small danger" onClick={props.onDelete}>
          Delete
        </button>
        <div className="spacer" />
        <button type="button" className="btn small" onClick={props.onAchieve}>
          ✓ Achieved
        </button>
        <button type="button" className="btn small primary" onClick={props.onEdit}>
          Done
        </button>
      </div>
    </div>
  )
}
