import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { SAMPLE_SCAN } from '../core/sample'
import { roomFromScan, type ScanResult } from '../core/scan'
import { starters } from '../core/starters'
import { canScan, scanRoom } from '../scanner'
import { useStore } from '../state/store'
import { Choice, Group, Notice, Row } from '../ui/kit'
import { Page } from '../ui/Screen'
import { StarterCard } from '../ui/Starters'

type Filter = 'all' | 'small' | 'island'

/** Every way to begin: your own room, or a finished kitchen to change. */
export default function Start() {
  const { ready, market, create } = useStore()
  const [error, setError] = useState<string>()
  const [filter, setFilter] = useState<Filter>('all')
  const open = (result: ScanResult | null, sample = false) => {
    if (!result) return
    if (!result.ok) return setError(result.reason)
    router.replace({ pathname: '/room/[id]', params: { id: create(sample ? { ...result.room, source: 'sample' } : result.room), notes: result.notes.join(' ') } })
  }
  const scan = async () => {
    setError(undefined)
    try {
      open(await scanRoom())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The scan did not finish. Try again.')
    }
  }
  const shown = starters(market).filter((s) => filter === 'all' || (filter === 'island' ? s.island : s.floor < 13_000_000))
  if (!ready) return null
  return (
    <Page title="New kitchen">
      {error ? <Notice>{error}</Notice> : null}
      <Group title="Use your own room">
        {canScan() ? <Row icon="scan" name="Scan the room" note="Walk round with your iPhone. It measures for you." onPress={scan} /> : null}
        <Row icon="ruler" name="Enter measurements" note="Type in the wall lengths." onPress={() => router.push('/measure')} />
        <Row icon="kitchens" name="Try a sample kitchen" note="See what a scanned room looks like." onPress={() => open(roomFromScan(SAMPLE_SCAN), true)} />
      </Group>
      <View style={{ gap: 12 }}>
        <Group title="Or start from a finished kitchen">{null}</Group>
        <Choice<Filter> label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'small', label: 'Small' }, { value: 'island', label: 'With island' }]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {shown.map((s) => <View key={s.key} style={{ width: '48%' }}><StarterCard starter={s} replace /></View>)}
        </View>
      </View>
    </Page>
  )
}
