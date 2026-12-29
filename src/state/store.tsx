import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Design, Item } from '../core/layout'
import { choice, presetFinish, upgradeFinish } from '../core/materials'
import type { Room } from '../core/room'
import type { Market } from '../core/units'

const KEY = 'tesanori-kitchen/designs/v1'
const MARKET_KEY = 'tesanori-kitchen/market'

interface Store {
  ready: boolean
  saveFailed: boolean
  market: Market
  setMarket: (m: Market) => void
  designs: Design[]
  /** Saves a new design. `from` brings cabinets, finishes, a name or a market with it. */
  create: (room: Room, from?: Partial<Pick<Design, 'name' | 'market' | 'items' | 'finish'>>) => string
  update: (id: string, change: Partial<Design>) => void
  remove: (id: string) => void
}
const Context = createContext<Store | null>(null)

/** Brings a kitchen saved by an earlier version up to date, keeping what the person confirmed. */
function current(d: Design, palette?: string): Design {
  if (!d.finish) return { ...d, finish: presetFinish(palette ?? '') }
  if (d.finish.made) return d
  const finish = upgradeFinish(d.finish)
  const keys = Object.keys(d.sure ?? {}) as (keyof NonNullable<Design['sure']>)[]
  return { ...d, finish, sure: Object.fromEntries(keys.filter((k) => d.sure![k] === d.finish[k]).map((k) => [k, choice(finish, k)])) }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [market, setMarketState] = useState<Market>('NG')
  const [designs, setDesigns] = useState<Design[]>([])

  useEffect(() => {
    let live = true
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(MARKET_KEY)])
      .then(([saved, place]) => {
        if (!live) return
        if (saved) setDesigns((JSON.parse(saved) as (Design & { palette?: string })[]).map(({ palette, ...d }) => current(d, palette)))
        if (place === 'NG' || place === 'US') setMarketState(place)
      })
      .catch(() => live && setSaveFailed(true))
      .finally(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(designs)).then(() => setSaveFailed(false), () => setSaveFailed(true))
    }, 300)
    return () => clearTimeout(timer)
  }, [designs, ready])

  const setMarket = useCallback((m: Market) => {
    setMarketState(m)
    AsyncStorage.setItem(MARKET_KEY, m).catch(() => setSaveFailed(true))
  }, [])
  const create = useCallback((room: Room, from?: Partial<Pick<Design, 'name' | 'market' | 'items' | 'finish'>>) => {
    const now = new Date()
    const id = now.getTime().toString(36)
    const label = room.source === 'sample' ? 'Sample kitchen' : `Kitchen, ${now.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
    setDesigns((all) => [{ id, name: from?.name ?? label, market: from?.market ?? market, room, items: from?.items ?? [], finish: from?.finish ?? presetFinish('forest-oak'), notes: '', updated: now.toISOString() }, ...all])
    return id
  }, [market])
  const update = useCallback((id: string, change: Partial<Design>) => {
    setDesigns((all) => all.map((d) => (d.id === id ? { ...d, ...change, updated: new Date().toISOString() } : d)))
  }, [])
  const remove = useCallback((id: string) => setDesigns((all) => all.filter((d) => d.id !== id)), [])

  const value = useMemo(() => ({ ready, saveFailed, market, setMarket, designs, create, update, remove }), [ready, saveFailed, market, setMarket, designs, create, update, remove])
  return <Context value={value}>{children}</Context>
}

export function useStore() {
  const store = use(Context)
  if (!store) throw new Error('StoreProvider is missing')
  return store
}

/** Undo and redo for the cabinets of one design. */
export function useHistory(items: Item[], apply: (items: Item[]) => void) {
  const [{ past, future }, setLog] = useState<{ past: Item[][]; future: Item[][] }>({ past: [], future: [] })
  return {
    commit: (next: Item[]) => {
      setLog({ past: [...past.slice(-49), items], future: [] })
      apply(next)
    },
    undo: () => {
      const last = past[past.length - 1]
      if (!last) return
      setLog({ past: past.slice(0, -1), future: [...future, items] })
      apply(last)
    },
    redo: () => {
      const next = future[future.length - 1]
      if (!next) return
      setLog({ past: [...past, items], future: future.slice(0, -1) })
      apply(next)
    },
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  }
}
