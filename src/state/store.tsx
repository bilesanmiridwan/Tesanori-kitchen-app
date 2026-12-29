import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Design } from '../core/layout'
import { choice, presetFinish, upgradeFinish, type Finish } from '../core/materials'
import type { Room } from '../core/room'
import type { Market } from '../core/units'

const KEY = 'tesanori-kitchen/designs/v1'
const MARKET_KEY = 'tesanori-kitchen/market'
const LIKED_KEY = 'tesanori-kitchen/looks'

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
  /** Looks the person marked with a heart. */
  liked: string[]
  like: (key: string) => void
  /** Finishes on their way to a kitchen, shown there first and kept only if the person agrees. */
  offer: { id: string; name: string; finish: Finish } | null
  setOffer: (offer: { id: string; name: string; finish: Finish } | null) => void
}
const Context = createContext<Store | null>(null)

/** Brings a kitchen saved by an earlier version up to date, keeping what the person confirmed. */
function current(d: Design, palette?: string): Design {
  if (!d.finish) return { ...d, finish: presetFinish(palette ?? '') }
  if (d.finish.made) return d
  const finish = upgradeFinish(d.finish)
  const keys = Object.keys(d.sure ?? {}) as (keyof NonNullable<Design['sure']>)[]
  return { ...d, finish, sure: Object.fromEntries(keys.filter((k) => d.sure![k] === d.finish[k as keyof Design['finish']]).map((k) => [k, choice(finish, k)])) }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [market, setMarketState] = useState<Market>('NG')
  const [designs, setDesigns] = useState<Design[]>([])
  const [liked, setLiked] = useState<string[]>([])
  const [offer, setOffer] = useState<Store['offer']>(null)

  useEffect(() => {
    let live = true
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(MARKET_KEY), AsyncStorage.getItem(LIKED_KEY)])
      .then(([saved, place, hearts]) => {
        if (!live) return
        if (saved) setDesigns((JSON.parse(saved) as (Design & { palette?: string })[]).map(({ palette, ...d }) => current(d, palette)))
        if (hearts) setLiked((JSON.parse(hearts) as unknown[]).filter((x) => typeof x === 'string'))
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
  const like = useCallback((key: string) => {
    const next = liked.includes(key) ? liked.filter((k) => k !== key) : [...liked, key]
    setLiked(next)
    AsyncStorage.setItem(LIKED_KEY, JSON.stringify(next)).catch(() => setSaveFailed(true))
  }, [liked])
  const remove = useCallback((id: string) => setDesigns((all) => all.filter((d) => d.id !== id)), [])

  const value = useMemo(() => ({ ready, saveFailed, market, setMarket, designs, create, update, remove, liked, like, offer, setOffer }), [ready, saveFailed, market, setMarket, designs, create, update, remove, liked, like, offer])
  return <Context value={value}>{children}</Context>
}

export function useStore() {
  const store = use(Context)
  if (!store) throw new Error('StoreProvider is missing')
  return store
}
