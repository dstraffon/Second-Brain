import { useState } from 'react'
import type { SinceTracker } from '../types'
import { usePersisted } from '../lib/storage'
import { confirmDelete, count } from '../lib/confirm'
import { addDays, type DayKey } from '../lib/dates'
import { dayLabel } from '../lib/goals'
import { canUndo, daysSince, newTracker, resetTracker, setLastOn, undoReset } from '../lib/since'
import { Card, type FocusProps } from './Card'

/**
 * Days since: one counter per thing (a finance check, calling your parents, a
 * doctor's visit). Each goes up by one a day until its Reset button says it
 * happened again. Unlike a streak there is nothing to log in between.
 */
export function SincePanel({ today, ...focus }: { today: DayKey } & FocusProps) {
  const [trackers, setTrackers] = usePersisted<SinceTracker[]>('since', [])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const update = (id: string, fn: (t: SinceTracker) => SinceTracker) => setTrackers((ts) => ts.map((t) => (t.id === id ? fn(t) : t)))

  return (
    <Card
      title="Days since"
      className="since"
      id="since"
      foldId="since"
      foldedSummary={trackers.length ? `${trackers.length} tracked` : null}
      {...focus}
      actions={
        !adding && (
          <button type="button" className="chip ghost small" onClick={() => setAdding(true)}>
            + New tracker
          </button>
        )
      }
    >
      {adding && (
        <AddForm
          today={today}
          onAdd={(name, lastOn) => {
            setTrackers((ts) => [...ts, newTracker(name, lastOn)])
            setAdding(false)
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      {trackers.length > 0 && (
        <ul className={`since-list ${focus.expanded ? 'grid' : ''}`}>
          {trackers.map((t) => (
            <SinceRow
              key={t.id}
              tracker={t}
              today={today}
              editing={editing === t.id}
              onEdit={() => setEditing((e) => (e === t.id ? null : t.id))}
              update={(fn) => update(t.id, fn)}
              onDelete={() =>
                confirmDelete({
                  title: 'Delete this tracker?',
                  name: t.name,
                  onConfirm: () => {
                    setTrackers((ts) => ts.filter((x) => x.id !== t.id))
                    setEditing(null)
                  },
                })
              }
            />
          ))}
        </ul>
      )}
      {trackers.length === 0 && !adding && (
        <p className="empty">Count the days since something last happened, like a finance check or calling your parents.</p>
      )}
    </Card>
  )
}

/** "Last time" picker: today, yesterday, or any earlier day. */
function LastTime({ value, today, onChange }: { value: DayKey; today: DayKey; onChange: (d: DayKey) => void }) {
  const picks = [
    { label: 'Today', day: today },
    { label: 'Yesterday', day: addDays(today, -1) },
  ]
  return (
    <div className="goal-field">
      <span>Last time</span>
      <div className="goal-picks">
        {picks.map((p) => (
          <button key={p.day} type="button" className={`chip small ${value === p.day ? 'on' : ''}`} aria-pressed={value === p.day} onClick={() => onChange(p.day)}>
            {p.label}
          </button>
        ))}
        <input
          type="date"
          className="date-input"
          aria-label="Pick the day it last happened"
          max={today}
          value={value}
          onChange={(e) => e.target.value && e.target.value <= today && onChange(e.target.value)}
        />
      </div>
    </div>
  )
}

function AddForm(props: { today: DayKey; onAdd: (name: string, lastOn: DayKey) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [lastOn, setLast] = useState(props.today)
  return (
    <form
      className="since-add"
      data-esc-cancel
      onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) props.onAdd(name.trim(), lastOn)
      }}
    >
      <div className="quick-add">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Finance check, Called parents"
          aria-label="What to track"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={80}
        />
      </div>
      <LastTime value={lastOn} today={props.today} onChange={setLast} />
      <div className="goal-actions">
        <div className="spacer" />
        <button type="button" className="btn small" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn small primary" disabled={!name.trim()}>
          Add
        </button>
      </div>
    </form>
  )
}

function SinceRow(props: {
  tracker: SinceTracker
  today: DayKey
  editing: boolean
  onEdit: () => void
  update: (fn: (t: SinceTracker) => SinceTracker) => void
  onDelete: () => void
}) {
  const { tracker: t, today, editing } = props
  const n = daysSince(t.lastOn, today)
  const undo = canUndo(t, today)
  const editId = `since-edit-${t.id}`

  return (
    <li className={`since-item ${n === 0 ? 'fresh' : ''}`}>
      <div className="since-main">
        <button type="button" className="since-btn" onClick={props.onEdit} aria-expanded={editing} aria-controls={editing ? editId : undefined} title={editing ? 'Close' : 'Edit tracker'}>
          <span className="since-count">
            {n}
            <span>{n === 1 ? 'day' : 'days'}</span>
          </span>
          <span className="since-info">
            <span className="since-name">{t.name}</span>
            <span className="since-when">
              {undo ? `Reset today, was ${count(daysSince(t.prevOn!, today), 'day')}` : n === 0 ? 'Today' : `Since ${dayLabel(t.lastOn, today)}`}
            </span>
          </span>
        </button>
        {undo ? (
          <button type="button" className="btn small" onClick={() => props.update(undoReset)} aria-label={`Undo reset: ${t.name}`} title="Put the count back">
            Undo
          </button>
        ) : (
          <button
            type="button"
            className="btn small"
            disabled={n === 0}
            onClick={() => props.update((x) => resetTracker(x, today))}
            aria-label={`Reset: ${t.name}`}
            title={n === 0 ? 'Already at 0' : 'It happened today: start again from 0'}
          >
            Reset
          </button>
        )}
      </div>
      {editing && <SinceEditor id={editId} {...props} />}
    </li>
  )
}

function SinceEditor(props: Parameters<typeof SinceRow>[0] & { id: string }) {
  const { tracker: t, today } = props
  const [name, setName] = useState(t.name)
  const saveName = () => {
    const s = name.trim()
    if (s && s !== t.name) props.update((x) => ({ ...x, name: s }))
    else setName(t.name)
  }
  return (
    <div className="goal-editor" id={props.id} data-esc-cancel onKeyDown={(e) => e.key === 'Escape' && props.onEdit()}>
      <label className="goal-field">
        <span>Days since</span>
        <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && saveName()} />
      </label>
      <LastTime value={t.lastOn} today={today} onChange={(d) => d !== t.lastOn && props.update((x) => setLastOn(x, d))} />
      <div className="goal-actions">
        <button type="button" className="btn small danger" onClick={props.onDelete}>
          Delete
        </button>
        <div className="spacer" />
        <button type="button" className="btn small primary" onClick={props.onEdit}>
          Done
        </button>
      </div>
    </div>
  )
}
