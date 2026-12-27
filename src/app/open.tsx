import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Platform, View } from 'react-native'
import { bestTurn, cropped, spaceDrawing } from '../core/drawing'
import { finishName } from '../core/materials'
import { areas } from '../core/room'
import { fromCode } from '../core/share'
import { formatArea, MARKETS } from '../core/units'
import { useStore } from '../state/store'
import { DrawingView } from '../ui/DrawingView'
import { Body, Button, C, Group, Row } from '../ui/kit'
import { Page } from '../ui/Screen'

/** A design someone sent as a link. Opening it saves a separate copy, so the sender's own is never changed. */
export default function Open() {
  const params = useLocalSearchParams<{ '#'?: string }>()
  const [code] = useState(() => params['#'] || (Platform.OS === 'web' ? window.location.hash.slice(1) : ''))
  const design = useMemo(() => fromCode(code), [code])
  const drawing = useMemo(() => design && cropped(spaceDrawing(design, bestTurn(design), 32).shapes), [design])
  const { ready, create } = useStore()
  if (!design || !drawing)
    return (
      <Page title="Shared kitchen" footer={<Button label="Go to my kitchens" onPress={() => router.replace('/')} />}>
        <Body tone="soft">This link is not complete, so the kitchen could not be opened. Ask for the link again and copy all of it.</Body>
      </Page>
    )
  return (
    <Page title="Shared kitchen" footer={<Button label="Save a copy" disabled={!ready} onPress={() => router.replace({ pathname: '/design/[id]', params: { id: create(design.room, design) } })} />}>
      <View style={{ backgroundColor: C.green, borderRadius: 24, padding: 14, height: 300 }}><DrawingView drawing={drawing} label={`${design.name} in 3D`} /></View>
      <Group title={design.name}>
        <Row name="Floor" value={formatArea(areas(design.room).floor, design.market)} />
        <Row name="Cabinets and appliances" value={String(design.items.length)} />
        <Row name="Materials" value={finishName(design.finish)} />
        <Row name="Sizes for" value={MARKETS[design.market].name} />
      </Group>
      <Body tone="soft" size={13}>You get your own copy to change. The original stays as it is.</Body>
    </Page>
  )
}
