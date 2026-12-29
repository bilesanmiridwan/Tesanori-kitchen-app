import * as Linking from 'expo-linking'
import { useState } from 'react'
import { View } from 'react-native'
import { decorPage, DRAWERS, familyLabel, HINGES, LIFTS, type Decor } from '../../core/materials'
import { Range } from '../../ui/Finishes'
import { Body, Button, C, Choice, Group, Row } from '../../ui/kit'
import { Popup, TabPage } from '../../ui/Screen'

export default function Materials() {
  const [show, setShow] = useState<'boards' | 'fittings'>('boards')
  const [open, setOpen] = useState<Decor | null>(null)
  const page = open ? decorPage(open) : null
  return (
    <TabPage title="Materials">
      <Choice label="Show" value={show} onChange={setShow} options={[{ value: 'boards', label: 'Boards and stone' }, { value: 'fittings', label: 'Blum fittings' }]} />
      {show === 'boards' ? <Range onPick={setOpen} /> : (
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
            <Body>{[open.brand, open.code, open.texture].filter(Boolean).join(' ')}</Body>
            <Body tone="soft" size={14}>{`Comes as: ${open.families.map(familyLabel).join('; ')}.`}</Body>
            {open.reference ? <Body tone="soft" size={14}>A design reference. We still have to find its sizes and a supplier.</Body> : null}
            <Body tone="soft" size={13}>This is the average colour, without grain. Look at a real sample before you decide.</Body>
            {page ? <Button icon="link" label="See it at Egger" hint="Opens Egger’s website" onPress={() => Linking.openURL(page)} /> : null}
          </>
        ) : null}
      </Popup>
    </TabPage>
  )
}
