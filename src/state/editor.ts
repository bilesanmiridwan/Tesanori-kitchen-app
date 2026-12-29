import { useCallback, useMemo, useRef, useState } from 'react'
import type { ItemKind } from '../core/catalog'
import { find, start, upset, whyNot, type Plan } from '../core/edit'
import type { Design } from '../core/layout'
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

/** Selection, previews, saving and undo for one design. Every view works through this. */
export function useEditor(design: Design, options: { ownRoom?: boolean } = {}) {
  const { update } = useStore()
  const { room, items, market } = design
  const saved = useMemo<Plan>(() => ({ room, items }), [room, items])
  const [log, setLog] = useState<{ past: Plan[]; future: Plan[] }>({ past: [], future: [] })
  const [selected, setSelected] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [message, setMessage] = useState<string>()
  const merging = useRef({ key: '', at: 0 })

  const apply = (next: Plan) => update(design.id, next.room === room ? { items: next.items } : { room: next.room, items: next.items })
  /** Saves a change as one step to undo. Steps with the same `merge` key in quick succession count as one. */
  const commit = (next: Plan, merge?: string) => {
    if (next.room === room && next.items === items) return
    const now = Date.now()
    const same = merge !== undefined && merging.current.key === merge && now - merging.current.at < 900
    merging.current = { key: merge ?? '', at: now }
    if (!same) setLog({ past: [...log.past.slice(-49), saved], future: [] })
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
    setLog(from === 'past' ? { past: list.slice(0, -1), future: [...log.future, saved] } : { past: [...log.past, saved], future: list.slice(0, -1) })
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
