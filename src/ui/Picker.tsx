import { useMemo, useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { bestTurn, cropped, pullDrawing, spaceDrawing } from '../core/drawing'
import { applicationOf, applications, checkFit, findParts, fitting, NEEDS, OVERLAYS, type Need } from '../core/hardware'
import type { Design, Item } from '../core/layout'
import type { Room } from '../core/room'
import { CATEGORIES, DRAWERS, familiesFor, FAMILIES, familyLabel, HINGES, isCustom, liftsFor, materialOf, pairs, parseValue, sourceOf, valueLabel, type Category, type Custom, type Decor, type Finish, type Fit, type Fitting, type Part, type Slot } from '../core/materials'
import { cautions, valueFor, type Paint } from '../core/assign'
import { METALS, parsePull, STYLES, type Metal, type Style } from '../core/pulls'
import { isLink } from '../core/share'
import { formatLength, parseThin, type Market } from '../core/units'
import { pickPicture } from '../picture'
import { DrawingView } from './DrawingView'
import { Range, Swatches } from './Finishes'
import { Body, Button, C, Chip, Choice, F, Field, Group, Notice, Row, styles } from './kit'
import { Popup } from './Screen'

/** A square of the material, or the person's own picture of it. */
export function Tile({ finish, part, value, size = 52 }: { finish: Finish; part: Part; value: string; size?: number }) {
  const { id } = parseValue(value)
  const image = isCustom(id) ? finish.customs?.find((c) => c.id === id)?.image : undefined
  const { color } = valueLabel(finish, part, value)
  const box = { width: size, height: size, borderRadius: size * 0.27, borderWidth: 1, borderColor: C.line, overflow: 'hidden' } as const
  if (image) return <Image source={{ uri: image }} accessibilityIgnoresInvertColors style={box} />
  if (part === 'pull' && !isCustom(value)) return <View style={box}><DrawingView drawing={pullDrawing(parsePull(value).style, color)} label="" /></View>
  return <View style={[box, { backgroundColor: color }]} />
}

/** What is there now, with where it comes from. */
export function Current({ finish, part, slot, value, sure, unset }: { finish: Finish; part: Part; slot: Slot | 'pull'; value: string; sure?: boolean; unset?: boolean }) {
  const { name, note } = unset ? { name: 'Not chosen yet', note: 'The drawing shows a plain bar.' } : valueLabel(finish, part, value)
  const { id } = parseValue(value)
  return (
    <View accessible accessibilityLabel={`Now: ${name}. ${note}${sure ? '. Confirmed' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, backgroundColor: C.white }}>
      <Tile finish={finish} part={part} value={value} size={64} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.ink }}>{name}</Text>
        <Body tone="soft" size={12.5}>{note}</Body>
        {part !== 'pull' && slot !== 'pull' && !isCustom(id) ? <Body tone="soft" size={12.5}>{sourceOf(slot, id)}</Body> : null}
      </View>
      {sure ? <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.green }}>Confirmed</Text> : null}
    </View>
  )
}

const short = (d: Decor, slot: Slot, market: Market) => {
  const thick = [...new Set(familiesFor(slot, d.id).map((f) => (FAMILIES[f] as { thick?: number }).thick))]
  return thick.every((t) => t === undefined) ? 'Thickness to confirm' : thick.map((t) => formatLength(t!, market)).join(', ')
}
/** Everything in the catalogue that can go on one surface. The same list is used in the editor, on a look and on the materials page. */
export function MaterialList({ part, slot, finish, value, market, onPick }: { part: Part; slot: Slot | 'pull'; finish: Finish; value: string; market: Market; onPick: (value: string) => void }) {
  if (part === 'pull' || slot === 'pull') return <PullPicker value={value} onPick={onPick} />
  const { id, family } = parseValue(value)
  const models = isCustom(id) ? [] : familiesFor(slot, id)
  const matches = pairs({ ...finish, [slot]: id }, slot)
  const pick = (d: Decor) => onPick(valueFor(finish, part, slot, d.id, family))
  const note = part === 'worktop' ? (d: Decor) => short(d, slot, market) : undefined
  return (
    <>
      {models.length > 1 ? <Group title={`${materialOf(finish, id).name} comes as`}>{models.map((f) => <Row key={f} name={familyLabel(f)} on={family === f} onPress={() => onPick(`${id} ${f}`)} />)}</Group> : null}
      {matches.length ? <Swatches title={slot === 'worktop' ? 'Egger pairs these with your cabinets' : slot === 'splashback' ? 'Same as your worktop' : 'Egger pairs these with your worktop'} options={matches} chosen={id} onPick={pick} note={note} /> : null}
      <Range slot={slot} chosen={id} onPick={pick} note={note} />
    </>
  )
}

/** Handles and knobs as pictures, then their colour. */
function PullPicker({ value, onPick }: { value: string; onPick: (value: string) => void }) {
  const now = parsePull(value)
  const own = isCustom(value)
  const color = METALS[now.metal][1]
  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Handle style" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(Object.keys(STYLES) as Style[]).map((style) => {
          const on = !own && style === now.style
          return (
            <Pressable key={style} accessibilityRole="radio" accessibilityLabel={STYLES[style]} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onPick(`${style} ${now.metal}`)} style={({ pressed }) => ({ width: '31%', gap: 6, opacity: pressed ? 0.75 : 1 })}>
              <View style={{ borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', borderRadius: 18, padding: 2 }}><View style={{ height: 92, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}><DrawingView drawing={pullDrawing(style, color)} label="" /></View></View>
              <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 13, lineHeight: 17, color: C.ink, textAlign: 'center' }}>{STYLES[style]}</Text>
            </Pressable>
          )
        })}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Handle colour" style={styles.row}>{(Object.keys(METALS) as Metal[]).map((m) => <Chip key={m} label={METALS[m][0]} on={!own && m === now.metal} onPress={() => onPick(`${now.style} ${m}`)} />)}</View>
      <Body tone="soft" size={13}>These show the style and colour. We suggest a maker and size when we quote, or add one you have found with Add custom.</Body>
    </>
  )
}

const COLOURS = ['#f4f0e6', '#d8cbb3', '#b98f5f', '#7a5236', '#3b2a20', '#8c8f88', '#4a4f4a', '#1f2320', '#8a9a72', '#4f6b5a', '#5b7186', '#b25b37']
/** Something the catalogue does not have. `category` is fixed when a surface was picked first. */
export function CustomForm({ category, market, onSave }: { category?: Category; market: Market; onSave: (custom: Custom) => void }) {
  const [kind, setKind] = useState<Category>(category ?? 'sink')
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLOURS[1]!)
  const [thick, setThick] = useState('')
  const [link, setLink] = useState('')
  const [image, setImage] = useState<string>()
  const [error, setError] = useState<{ name?: string; link?: string; thick?: string; image?: string }>({})
  const photo = async () => {
    try {
      const picked = await pickPicture()
      if (picked) setImage(picked.image)
      setError((e) => ({ ...e, image: undefined }))
    } catch (e) {
      setError((all) => ({ ...all, image: e instanceof Error ? e.message : 'This picture could not be opened.' }))
    }
  }
  const save = () => {
    const mm = kind === 'worktop' && thick.trim() ? parseThin(thick, market) : null
    const wrong = {
      ...(name.trim() ? null : { name: 'Give it a name.' }),
      ...(link.trim() && !isLink(link.trim()) ? { link: 'Use a full address that starts with https://' } : null),
      ...(kind === 'worktop' && thick.trim() && (!mm || mm < 4 || mm > 150) ? { thick: `Use ${formatLength(4, market)} to ${formatLength(150, market)}.` } : null),
    }
    setError(wrong)
    if (Object.keys(wrong).length) return
    onSave({ id: `custom:${Date.now().toString(36)}`, category: kind, name: name.trim().slice(0, 80), color, ...(mm ? { thick: Math.round(mm) } : null), ...(link.trim() ? { link: link.trim() } : null), ...(image ? { image } : null) })
  }
  return (
    <>
      {category ? null : <View accessibilityRole="radiogroup" accessibilityLabel="Category" style={styles.row}>{(['sink', 'tap', 'appliance', 'light', 'floor', 'paint', 'other'] as const).map((c) => <Chip key={c} label={CATEGORIES[c]} on={c === kind} onPress={() => setKind(c)} />)}</View>}
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} error={error.name} placeholder={kind === 'tap' ? 'Brass bridge tap' : 'Handmade green tile'} />
      {kind === 'worktop' ? <Field label="Thickness (optional)" value={thick} onChangeText={setThick} error={error.thick} placeholder={formatLength(30, market)} /> : null}
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Closest colour, for the drawings</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Closest colour" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {COLOURS.map((c, i) => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`Colour ${i + 1}`} accessibilityState={{ checked: c === color }} aria-checked={c === color} onPress={() => setColor(c)} style={{ width: 46, height: 46, borderRadius: 23, padding: 3, borderWidth: 2, borderColor: c === color ? C.terracotta : 'transparent' }}><View style={{ flex: 1, borderRadius: 20, backgroundColor: c, borderWidth: 1, borderColor: C.line }} /></Pressable>)}
        </View>
      </View>
      <Field label="Link to a supplier (optional)" value={link} onChangeText={setLink} error={error.link} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {image ? <Image source={{ uri: image }} accessibilityLabel="Your picture" style={{ width: 64, height: 64, borderRadius: 16 }} /> : null}
        <Button small kind="line" icon="camera" label={image ? 'Change picture' : 'Add a picture'} onPress={photo} />
      </View>
      {error.image ? <Notice>{error.image}</Notice> : null}
      <Body tone="soft" size={13}>Your own choices are marked “to be checked”. We confirm size, price and fit before we quote. Pictures stay on this device.</Body>
      <Button label="Use this" onPress={save} />
    </>
  )
}

/** Blum fittings, with the application each one stands for and what is still needed to confirm it. */
export function Fittings({ design, only, onChange }: { design: Design; only?: Fitting; onChange: (next: Finish) => void }) {
  const { finish, market } = design
  const [fit, setFit] = useState<Fitting | null>(null)
  const push = finish.opening === 'push'
  const show = (k: Fitting) => !only || only === k
  const more = (kind: Fitting) => {
    const app = applicationOf(finish, kind)
    const check = checkFit(design, kind)
    if (!app || !check) return null
    const ok = fitting(finish, kind)?.ok && !check.missing.length && !check.problems.length
    return <Row key="fit" icon="ruler" name="Check the fit" note={check.problems.length ? check.problems[0] : ok ? 'Measurements given.' : `Needed: ${check.missing.map((n) => NEEDS[n].label.toLowerCase()).join(', ') || 'your OK'}.`} onPress={() => setFit(kind)} />
  }
  return (
    <>
      {only ? null : <Choice label="How doors and drawers open" value={finish.opening} onChange={(opening) => onChange({ ...finish, opening })} options={[{ value: 'handles', label: 'Handles' }, { value: 'push', label: 'Push to open' }]} />}
      {show('drawers') ? <Group title="Blum drawers">{[...DRAWERS.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.drawers === o.key} onPress={() => onChange({ ...finish, drawers: o.key })} />), more('drawers')]}</Group> : null}
      {show('hinges') ? push ? <><Body tone="soft" size={14}>Push-to-open doors use Blum CLIP top hinges with TIP-ON. Soft-close hinges would work against it.</Body><Group>{more('hinges')}</Group></> : <Group title="Blum door hinges">{[...HINGES.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.hinges === o.key} onPress={() => onChange({ ...finish, hinges: o.key })} />), more('hinges')]}</Group> : null}
      {show('lift') ? <Group title="Wall cabinets">{[...liftsFor(market).map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.lift === o.key} onPress={() => onChange({ ...finish, lift: o.key })} />), more('lift')]}</Group> : null}
      {show('lift') && finish.lift !== 'doors' ? <Body tone="soft" size={13}>Wall cabinets narrower than {market === 'US' ? '24″' : '600 mm'} keep a hinged door.</Body> : null}
      <Popup title="Check the fit" open={fit !== null} onClose={() => setFit(null)}>{fit ? <FitCheck key={fit} design={design} kind={fit} onChange={onChange} onDone={() => setFit(null)} /> : null}</Popup>
    </>
  )
}

function FitCheck({ design, kind, onChange, onDone }: { design: Design; kind: Fitting; onChange: (next: Finish) => void; onDone: () => void }) {
  const { finish, market } = design
  const app = applicationOf(finish, kind)!
  const check = checkFit(design, kind)!
  const saved: Fit = fitting(finish, kind) ?? { code: app.code }
  const [part, setPart] = useState('')
  const [choosing, setChoosing] = useState(false)
  const list = useMemo(() => applications(finish, kind), [finish, kind])
  const found = useMemo(() => findParts(part, 5), [part])
  // Any change means it has to be confirmed again.
  const set = (change: Partial<Fit>, ok = false) => {
    const { ok: _, ...rest } = { ...saved, ...change }
    onChange({ ...finish, fit: { ...finish.fit, [kind]: ok ? { ...rest, ok: true } : rest } })
  }
  return (
    <>
      <Group>
        <Row name={app.name} note={`${app.group}${app.context ? `, ${app.context.toLowerCase()}` : ''}. Blum web code ${app.code}`} end="down" onPress={list.length > 1 ? () => setChoosing(!choosing) : undefined} />
        {choosing ? list.map((a) => <Row key={a.code} name={a.name} note={`${a.group}. ${a.code}`} on={a.code === app.code} onPress={() => { set({ code: a.code, parts: [] }); setChoosing(false) }} />) : null}
      </Group>
      <Body tone="soft" size={13}>{`Order pages: PDF p. ${app.order || 'not listed'}. Planning pages: PDF p. ${app.planning || 'not listed'}, in Blum’s catalogue 2024/2025. The web code names this use. It is not a part number.`}</Body>
      <Group title="From your design">{check.known.map((k) => <Row key={k.label} name={k.label} value={k.value} />)}</Group>
      <View style={{ gap: 12 }}>
        <Text style={styles.label}>Needed from you</Text>
        {check.needs.map((need) => (need === 'overlay'
          ? <View key={need} style={{ gap: 6 }}><Text style={styles.label}>{NEEDS[need].label}</Text><View accessibilityRole="radiogroup" accessibilityLabel={NEEDS[need].label} style={styles.row}>{(Object.keys(OVERLAYS) as (keyof typeof OVERLAYS)[]).map((o) => <Chip key={o} label={OVERLAYS[o]} on={saved.overlay === o} onPress={() => set({ overlay: o })} />)}</View></View>
          : <Amount key={`${app.code}${need}`} need={need} value={saved[need]} market={market} onChange={(v) => set({ [need]: v })} />))}
      </View>
      <View style={{ gap: 8 }}>
        <Field label="Look up a Blum part number (optional)" value={part} onChangeText={setPart} autoCapitalize="characters" autoCorrect={false} placeholder="71B3550" />
        {part.trim().length >= 3 && !found.length ? <Body tone="soft" size={13}>Not in Blum’s part index. Check the number on the box or the drawing.</Body> : null}
        {found.length || saved.parts?.length ? <Group>{[...(saved.parts ?? []).map((p) => <Row key={`has ${p}`} name={p} note="Added. Tap to remove." end="close" onPress={() => set({ parts: saved.parts!.filter((x) => x !== p) })} />), ...found.filter((p) => !saved.parts?.includes(p.part)).map((p) => <Row key={p.part} name={p.part} note={`PDF p. ${p.pages}`} end="plus" onPress={() => { set({ parts: [...(saved.parts ?? []), p.part].slice(0, 20) }); setPart('') }} />)]}</Group> : null}
      </View>
      {check.problems.length ? <Notice>{check.problems.join(' ')}</Notice> : null}
      <Body tone="soft" size={13}>{check.missing.length ? `Fill in ${check.missing.map((n) => NEEDS[n].label.toLowerCase()).join(', ')} before you confirm.` : 'We check these against Blum’s planning pages before anything is ordered.'}</Body>
      <Button label={saved.ok ? 'Confirmed' : 'Confirm these measurements'} disabled={!!check.missing.length || !!check.problems.length} onPress={() => { set({}, true); onDone() }} />
    </>
  )
}

function Amount({ need, value, market, onChange }: { need: Exclude<Need, 'overlay'>; value?: number; market: Market; onChange: (v: number | undefined) => void }) {
  const { label, unit, note, range } = NEEDS[need]
  const mm = unit === 'mm'
  const write = (v?: number) => (v === undefined ? '' : mm ? formatLength(v, market) : String(v))
  const [text, setText] = useState(write(value))
  const [error, setError] = useState<string>()
  const done = () => {
    if (!text.trim()) { setError(undefined); return onChange(undefined) }
    const v = mm ? parseThin(text, market) : Number(text.replace(/\s*kg$/i, '').replace(',', '.'))
    if (v === null || !(v >= range[0] && v <= range[1])) return setError(`Use ${write(range[0])} to ${write(range[1])}${mm ? '' : ' kg'}.`)
    setError(undefined)
    setText(write(v))
    if (v !== value) onChange(v)
  }
  return <Field label={`${label}${mm ? '' : `, ${unit}`}. ${note}`} value={text} onChangeText={setText} onBlur={done} onSubmitEditing={done} error={error} keyboardType={mm && market === 'US' ? 'default' : 'numbers-and-punctuation'} returnKeyType="done" />
}

/**
 * Keep, replace or add a material for one surface, with a picture of the kitchen as it would be. Used where the whole
 * drawing is not on screen. `change` gives the kitchen with a new value; nothing is used until the person agrees.
 */
export function SurfaceEditor({ place, paint, part, slot, value, on, sure, unset, change, onKeep, onUse }: {
  place: { room: Room; market: Market }; paint: Paint; part: Part; slot: Slot | 'pull'; value: string; on: Item[]; sure?: boolean; unset?: boolean
  change: (value: string, custom?: Custom) => Paint; onKeep: () => void; onUse: (next: Paint, value: string) => void
}) {
  const [step, setStep] = useState<'now' | 'replace' | 'custom'>('now')
  const [trying, setTrying] = useState<{ value: string; next: Paint } | null>(null)
  const shown = trying?.next ?? paint
  const picture = useMemo(() => {
    const scene = { ...place, items: shown.items, finish: shown.finish }
    return cropped(spaceDrawing(scene, bestTurn(scene), 30, { rich: true }).shapes)
  }, [place, shown])
  const said = trying ? cautions(place, shown.finish, part, trying.value, on, paint.finish) : []
  const attempt = (next: string, custom?: Custom) => { setTrying({ value: next, next: change(next, custom) }) }
  return (
    <>
      <View style={{ height: 200, borderRadius: 18, padding: 10, backgroundColor: C.mist }}><DrawingView drawing={picture} label={trying ? `Your kitchen with ${valueLabel(shown.finish, part, trying.value).name}` : 'Your kitchen now'} /></View>
      <Current finish={shown.finish} part={part} slot={slot} value={trying?.value ?? value} sure={!trying && sure} unset={!trying && unset} />
      {said.length ? <Notice>{said.join(' ')}</Notice> : null}
      {trying ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="line" style={{ flex: 1 }} label="Cancel" onPress={() => setTrying(null)} />
          <Button small style={{ flex: 1 }} label="Apply" onPress={() => onUse(trying.next, trying.value)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="line" style={{ flex: 1, paddingHorizontal: 8 }} label="Keep" disabled={unset} onPress={onKeep} />
          <Button small kind={step === 'replace' ? 'line' : 'main'} style={{ flex: 1, paddingHorizontal: 8 }} label="Replace" onPress={() => setStep('replace')} />
          <Button small kind="line" style={{ flex: 1.2, paddingHorizontal: 8 }} label="Add custom" onPress={() => setStep('custom')} />
        </View>
      )}
      {step === 'replace' ? <MaterialList part={part} slot={slot} finish={paint.finish} value={trying?.value ?? value} market={place.market} onPick={(v) => attempt(v)} /> : null}
      {step === 'custom' && !trying ? <CustomForm category={part} market={place.market} onSave={(c) => attempt(`${c.id} x`, c)} /> : null}
    </>
  )
}
