import * as Linking from 'expo-linking'
import { useState } from 'react'
import { View } from 'react-native'
import { DECORS, decorPage, DRAWERS, HINGES, LIFTS, type Decor } from '../../core/materials'
import { Swatches } from '../../ui/Finishes'
import { Body, Button, C, Choice, Group, Row } from '../../ui/kit'
import { Popup, TabPage } from '../../ui/Screen'

export default function Materials() {
  const [show, setShow] = useState<'boards' | 'fittings'>('boards')
  const [open, setOpen] = useState<Decor | null>(null)
  return (
    <TabPage title="Materials">
      <Choice label="Show" value={show} onChange={setShow} options={[{ value: 'boards', label: 'Egger boards' }, { value: 'fittings', label: 'Blum fittings' }]} />
      {show === 'boards' ? <Swatches options={DECORS} onPick={setOpen} /> : (
        <>
          <Group title="Drawers">{DRAWERS.map((o) => <Row key={o.key} name={o.name} note={o.note} />)}</Group>
          <Group title="Door hinges">{HINGES.map((o) => <Row key={o.key} name={o.name} note={o.note} />)}</Group>
          <Group title="Wall cabinet lifts">{LIFTS.filter((o) => o.key !== 'doors').map((o) => <Row key={o.key} name={o.name} note={o.note} />)}</Group>
        </>
      )}
      <Popup title={open?.name ?? ''} open={open !== null} onClose={() => setOpen(null)}>
        {open ? (
          <>
            <View style={{ height: 220, borderRadius: 18, backgroundColor: open.color, borderWidth: 1, borderColor: C.line }} />
            <Body>Egger {open.code} ST{open.texture}</Body>
            <Body tone="soft" size={13}>This is the average colour, without grain. Look at a real sample before you decide.</Body>
            <Button icon="link" label="See it at Egger" hint="Opens Egger’s website" onPress={() => Linking.openURL(decorPage(open.code))} />
          </>
        ) : null}
      </Popup>
    </TabPage>
  )
}
