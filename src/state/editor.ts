import { useCallback, useMemo, useRef, useState } from 'react'
import type { ItemKind } from '../core/catalog'
import { find, start, upset, whyNot, type Plan } from '../core/edit'
import type { Design } from '../core/layout'
import type { Finish } from '../core/materials'
import type { OpeningKind, Point } from '../core/room'
import { useStore } from './store'

/** Something being placed. Nothing is saved until it is confirmed. */
export interface Draft {
  plan: Plan
  id: string
  what: 'thing' | 'wall'
  /** The two ends of a wall while it is drawn, even when it is still too short to stand. */
  line?: [Point, Point]
}

/** Everything one step of undo brings back. */
type Step = Plan & Pick<Design, 'finish' | 'sure'>
/** A change to the room or cabinets, with new finishes when they change too. */
export type Change = Plan & { finish?: Finish; sure?: Design['sure'] }

/** Selection, previews, saving and undo for one design. Every view works through this. */
export function useEditor(design: Design, options: { ownRoom?: boolean } = {}) {
  const { update } = useStore()
  const { room, items, market, finish, sure } = design
  const saved = useMemo<Plan>(() => ({ room, items }), [room, items])
  const [log, setLog] = useState<{ past: Step[]; future: Step[] }>({ past: [], future: [] })
  const [selected, setSelected] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [message, setMessage] = useState<string>()
  const merging = useRef({ key: '', at: 0 })

  const now: Step = { room, items, finish, sure }
  const apply = (next: Change) => update(design.id, { items: next.items, ...(next.room === room ? null : { room: next.room }), ...(next.finish ? { finish: next.finish } : null), ...('sure' in next ? { sure: next.sure } : null) })
  /** Saves a change as one step to undo. Steps with the same `merge` key in quick succession count as one. */
  const commit = (next: Change, merge?: string) => {
    if (next.room === room && next.items === items && (next.finish ?? finish) === finish && (!('sure' in next) || next.sure === sure)) return
    const time = Date.now()
    const same = merge !== undefined && merging.current.key === merge && time - merging.current.at < 900
    merging.current = { key: merge ?? '', at: time }
    if (!same) setLog({ past: [...log.past.slice(-49), now], future: [] })
    // A ready-made room becomes the customer's own once they change it on the room page. The sample scan stays a sample.
    if (options.ownRoom && next.room !== room && next.room.source === 'sample' && !next.room.existing.length) next = { ...next, room: { ...next.room, source: 'measured' } }
    setMessage(upset(saved, next, market) ?? undefined)
    apply(next)
  }
  const step = (from: 'past' | 'future') => {
    const list = log[from]
    const to = list[list.length - 1]
    if (!to) return
    merging.current = { key: '', at: 0 }
    setLog(from === 'past' ? { past: list.slice(0, -1), future: [...log.future, now] } : { past: [...log.past, now], future: list.slice(0, -1) })
    setDraft(null)
    setMessage(undefined)
    if (!find(to, selected)) setSelected(null)
    apply(to)
  }
  const select = (id: string | null) => {
    setSelected(id)
    setMessage(undefined)
  }
  /** Starts a preview in the first place it fits. Returns it, or null when there is no space. */
  const place = (kind: ItemKind | OpeningKind, near?: number): Draft | null => {
    const found = start(saved, market, kind, near)
    if (!found) return null
    const next: Draft = { ...found, what: 'thing' }
    setSelected(null)
    setMessage(undefined)
    setDraft(next)
    return next
  }
  const drawWall = () => {
    setSelected(null)
    setMessage(undefined)
    setDraft({ plan: saved, id: '', what: 'wall' })
  }
  const reason = draft ? (find(draft.plan, draft.id) ? whyNot(draft.plan, market, draft.id) : 'unplaced') : null
  const confirm = () => {
    if (!draft || reason) return
    commit(draft.plan)
    setSelected(draft.id)
    setDraft(null)
  }
  return {
    design, saved, market, selected, select, draft, setDraft, reason, place, drawWall, confirm, commit,
    cancel: () => setDraft(null),
    message, setMessage, clear: useCallback(() => setMessage(undefined), []),
    undo: () => step('past'), redo: () => step('future'), canUndo: log.past.length > 0, canRedo: log.future.length > 0,
  }
}
export type Editor = ReturnType<typeof useEditor>
