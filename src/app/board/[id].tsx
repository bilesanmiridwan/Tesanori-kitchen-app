import * as Linking from 'expo-linking'
import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { addCustom, inZone, ownGroups, setZone, tidy, type Paint } from '../../core/assign'
import { bestTurn, cropped, spaceDrawing } from '../../core/drawing'
import type { Design } from '../../core/layout'
import { choice, finishName, SLOTS, zoneValue, type Custom, type Finish, type Part, type Slot } from '../../core/materials'
import { decisions, type ChoiceKey, type Decision } from '../../core/progress'
import { finishSchedule } from '../../core/schedule'
import { saveSpec } from '../../spec'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { Icon } from '../../ui/Icon'
import { Body, Button, C, Choice, F, Group, Notice, Row, Title } from '../../ui/kit'
import { Moodboard } from '../../ui/Mood'
import { CustomForm, Fittings, SurfaceEditor, Tile } from '../../ui/Picker'
import { Missing, Page, Popup } from '../../ui/Screen'

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Board design={design} /> : <Missing />
}

type Show = 'choices' | 'mood' | 'schedule'
/** Everything the kitchen is made of. Each choice is confirmed or changed here, then listed in the finish schedule. */
function Board({ design }: { design: Design }) {
  const { update } = useStore()
  const [show, setShow] = useState<Show>('choices')
  const [message, setMessage] = useState<string>()
  const save = async () => {
    setMessage(undefined)
    try {
      await saveSpec(design)
    } catch {
      setMessage('The PDF did not open. Allow pop-ups for this page, then try again.')
    }
  }
  return (
    <Page
      title="Materials"
      view={show}
      footer={
        <>
          {message ? <Notice>{message}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} kind="line" label="Save as PDF" hint="Your kitchen, drawings, moodboard and finish schedule" onPress={save} />
            <Button style={{ flex: 1 }} label="Quote" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: design.id } })} />
          </View>
        </>
      }
    >
      <Choice<Show> label="Show" value={show} onChange={setShow} options={[{ value: 'choices', label: 'Choices' }, { value: 'mood', label: 'Moodboard' }, { value: 'schedule', label: 'Schedule' }]} />
      {show === 'choices' ? <Choices design={design} /> : show === 'mood' ? <Moodboard design={design} onChange={(change) => update(design.id, change)} /> : <Schedule design={design} />}
    </Page>
  )
}

function Choices({ design }: { design: Design }) {
  const { update } = useStore()
  const { finish, items } = design
  const [editing, setEditing] = useState<ChoiceKey | 'new' | null>(null)
  const all = decisions(design)
  const sure = all.filter((d) => d.sure).length
  const picture = useMemo(() => cropped(spaceDrawing(design, bestTurn(design), 32, { rich: true }).shapes), [design])
  const toggle = ({ key, sure: on }: Decision) => update(design.id, { sure: { ...design.sure, [key]: on ? undefined : choice(finish, key) } })
  const now = all.find((d) => d.key === editing)
  const extra = editing?.startsWith('custom:') ? finish.customs?.find((c) => c.id === editing) : undefined
  const keep = (next: Paint, key: ChoiceKey) => {
    const clean = tidy(next)
    update(design.id, { ...clean, sure: { ...design.sure, [key]: choice(clean.finish, key) } })
    setEditing(null)
  }
  return (
    <>
      <View style={{ backgroundColor: C.green, borderRadius: 24, padding: 14, height: 240 }}><DrawingView drawing={picture} label={`${design.name} in 3D`} /></View>
      <View style={{ gap: 10 }}>
        <Title level={2}>{finishName(finish)}</Title>
        <Body tone="soft" size={14}>{sure === all.length ? 'Every choice is confirmed. Your quote will be based on these.' : `${sure} of ${all.length} confirmed. Tap a choice to change it, or confirm it when you are happy.`}</Body>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`${sure} of ${all.length} confirmed`} style={{ height: 4, borderRadius: 2, backgroundColor: C.stone, overflow: 'hidden' }}><View style={{ height: 4, width: `${(sure / all.length) * 100}%`, backgroundColor: C.terracotta }} /></View>
      </View>
      <Group>
        {[...all.map((d) => (
          <View key={d.key} style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Change ${d.label.toLowerCase()}: ${d.name}`} onPress={() => setEditing(d.key)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, opacity: pressed ? 0.7 : 1 })}>
              <Mark finish={finish} decision={d} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{d.label}</Text>
                <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.ink }}>{d.name}</Text>
                <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{d.note}</Text>
              </View>
            </Pressable>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Confirm ${d.label.toLowerCase()}`} accessibilityState={{ checked: d.sure }} aria-checked={d.sure} onPress={() => toggle(d)} style={{ minHeight: 44, minWidth: 92, justifyContent: 'center' }}>
              <View style={{ height: 34, borderRadius: 17, borderWidth: 1, borderColor: d.sure ? C.green : C.line, backgroundColor: d.sure ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
                <Text style={{ fontFamily: F.medium, fontSize: 13, color: d.sure ? C.paper : C.ink }}>{d.sure ? 'Confirmed' : 'Confirm'}</Text>
              </View>
            </Pressable>
          </View>
        )), <Row key="new" icon="plus" name="Add something of your own" note="A sink, tap, light, floor or anything else you have chosen." end="plus" onPress={() => setEditing('new')} />]}
      </Group>
      <Body tone="soft" size={13}>The drawings show an average colour and a sketched grain. Look at a real sample before you decide.</Body>

      <Popup title={editing === 'new' ? 'Add your own' : (now?.label.replace(/, \d+ on (its|their) own$/, '') ?? extra?.name ?? '')} open={editing !== null} onClose={() => setEditing(null)}>
        {editing === 'new' ? <CustomForm market={design.market} onSave={(c) => keep({ finish: addCustom(finish, c), items }, c.id as ChoiceKey)} /> : null}
        {editing === 'drawers' || editing === 'hinges' || editing === 'lift' ? <Fittings only={editing} design={design} onChange={(next) => update(design.id, { finish: next })} /> : null}
        {editing === 'opening' ? <Choice label="How it opens" value={finish.opening} onChange={(opening) => update(design.id, { finish: { ...finish, opening } })} options={[{ value: 'handles', label: 'Handles' }, { value: 'push', label: 'Push to open' }]} /> : null}
        {editing && editing !== 'new' && now && !extra && !['drawers', 'hinges', 'lift'].includes(editing) && !(editing === 'opening' && finish.opening === 'push') ? <Surface key={editing} design={design} choiceKey={editing} sure={now.sure} onUse={keep} onKeep={() => keep({ finish, items }, editing)} /> : null}
        {extra ? (
          <>
            <Tile finish={{ ...finish }} part="front" value={`${extra.id} x`} size={120} />
            {extra.link ? <Button kind="line" icon="link" label="Open the supplier’s page" onPress={() => Linking.openURL(extra.link!)} /> : null}
            <Button kind="line" icon="trash" label="Remove" onPress={() => { update(design.id, { finish: { ...finish, customs: finish.customs?.filter((c) => c.id !== extra.id) } }); setEditing(null) }} />
          </>
        ) : null}
      </Popup>
    </>
  )
}

function Mark({ finish, decision: { key, slot, color } }: { finish: Finish; decision: Decision }) {
  if (slot) return <Tile finish={finish} part={slot === 'worktop' || slot === 'splashback' ? slot : 'front'} value={choice(finish, slot)} size={44} />
  if (key.startsWith('own:')) return <Tile finish={finish} part={key.split(':')[1] as Part} value={choice(finish, key)} size={44} />
  if (key === 'opening' && finish.pull && finish.opening === 'handles') return <Tile finish={finish} part="pull" value={finish.pull} size={44} />
  if (key.startsWith('custom:') && color) return <Tile finish={finish} part="front" value={`${key} x`} size={44} />
  return <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.paper }}><Icon name="fittings" size={20} color={C.green} /></View>
}

/** One surface, for its whole zone or for the cabinets that already share a choice of their own. */
function Surface({ design, choiceKey, sure, onUse, onKeep }: { design: Design; choiceKey: ChoiceKey; sure: boolean; onUse: (next: Paint, key: ChoiceKey) => void; onKeep: () => void }) {
  const { finish, items, market, room } = design
  const group = ownGroups(market, items).find((g) => g.key === choiceKey)
  const slot = group?.slot ?? (choiceKey === 'opening' ? 'pull' : (choiceKey as Slot))
  const zone = inZone(market, items, slot)
  const part = group?.part ?? zone.part
  const value = group?.value ?? zoneValue(finish, slot)
  const place = useMemo(() => ({ room, market }), [room, market])
  const on = group?.items ?? zone.plain
  const change = (next: string, custom?: Custom): Paint => {
    const f = custom ? addCustom(finish, custom) : finish
    return group ? { finish: f, items: items.map((i) => (i.own?.[part] === value ? { ...i, own: { ...i.own, [part]: next } } : i)) } : { finish: setZone(f, slot, next), items }
  }
  const others = group ? 0 : zone.all.length - zone.plain.length
  return (
    <>
      <Body tone="soft" size={13}>{group ? `Changes ${on.length === 1 ? 'the cabinet' : `the ${on.length} cabinets`} with this choice.` : `Changes ${slot === 'pull' ? 'every handle' : `${SLOTS[slot].endsWith('s') ? 'all' : 'the whole'} ${SLOTS[slot].toLowerCase()}`}${others ? `, but not the ${others} with a choice of ${others === 1 ? 'its' : 'their'} own` : ''}.`} To change one cabinet, tap it in the 3D view.</Body>
      <SurfaceEditor place={place} paint={{ finish, items }} part={part} slot={slot} value={value} on={on} sure={sure} unset={slot === 'pull' && !finish.pull} change={change} onKeep={onKeep} onUse={(next, v) => onUse(next, group ? `own:${part}:${v}` : slot === 'pull' ? 'opening' : slot)} />
    </>
  )
}

/** What has been confirmed, read from the model. */
function Schedule({ design }: { design: Design }) {
  const { rows, open } = useMemo(() => finishSchedule(design), [design])
  return (
    <>
      <Body tone="soft" size={14}>{rows.length ? 'Made from the materials on your cabinets. Only confirmed choices are listed.' : 'Nothing here yet. Confirm a material under Choices, or tap Keep on a cabinet, and it appears here.'}</Body>
      {rows.map((r) => (
        <View key={r.key} accessible style={{ flexDirection: 'row', gap: 14, padding: 14, borderRadius: 18, backgroundColor: C.white }}>
          <Swatch design={design} row={r.key} color={r.color} />
          <View style={{ flex: 1, gap: 6 }}>
            <View>
              <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{r.zone === r.application ? r.zone : `${r.zone}, ${r.application[0]!.toLowerCase()}${r.application.slice(1)}`}</Text>
              <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.ink }}>{r.product}</Text>
              {r.note ? <Body size={13}>{r.note}</Body> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
              {([['Maker', r.maker], ['Code', r.code], ['Quantity', r.quantity], ['Source', r.source]] as const).map(([k, v]) => (v ? <View key={k} style={{ maxWidth: '100%' }}><Text style={{ fontFamily: F.sans, fontSize: 11, lineHeight: 15, color: C.soft }}>{k}</Text><Text style={{ fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: C.ink }}>{v}</Text></View> : null))}
            </View>
            {r.link ? <Pressable accessibilityRole="link" onPress={() => Linking.openURL(r.link!)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: F.medium, fontSize: 13, color: C.clay }}>Open the supplier’s page</Text></Pressable> : null}
          </View>
        </View>
      ))}
      {open.length ? <Group title="Still to confirm">{open.map((o) => <Row key={o} name={o} />)}</Group> : null}
      <Body tone="soft" size={13}>Quantities come from the drawing and leave out cutting waste. We confirm sizes on site before anything is made.</Body>
    </>
  )
}
function Swatch({ design, row, color }: { design: Design; row: string; color?: string }) {
  const d = decisions(design).find((x) => x.key === row)
  return d ? <Mark finish={design.finish} decision={{ ...d, color }} /> : null
}
