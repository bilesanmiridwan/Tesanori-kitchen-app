import * as Linking from 'expo-linking'
import { Text, View } from 'react-native'
import { MARKETS, type Market } from '../../core/units'
import { canScan } from '../../scanner'
import { EMAIL, WHATSAPP } from '../../send'
import { useStore } from '../../state/store'
import { Seal } from '../../ui/Brand'
import { Body, C, Choice, F, Group, Row, styles } from '../../ui/kit'
import { TabPage } from '../../ui/Screen'

export default function Studio() {
  const { market, setMarket } = useStore()
  return (
    <TabPage title="Studio">
      <View style={{ backgroundColor: C.green, borderRadius: 24, alignItems: 'center', paddingVertical: 28, gap: 6 }}>
        <Seal size={116} color={C.paper} />
        <Text style={{ fontFamily: F.hand, fontSize: 34, lineHeight: 46, color: C.paper }}>Spaces that belong</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[styles.label, { paddingLeft: 4 }]}>Where is your kitchen?</Text>
        <Choice<Market> label="Where is your kitchen?" value={market} onChange={setMarket} options={(['NG', 'US'] as const).map((value) => ({ value, label: MARKETS[value].name }))} />
        <View style={{ paddingLeft: 4 }}><Body tone="soft" size={13}>New kitchens use {MARKETS[market].units.toLowerCase()} and are priced in {MARKETS[market].currency === 'Naira' ? 'naira' : 'US dollars'}.</Body></View>
      </View>
      <Group title="Talk to us">
        <Row icon="mail" name="Email" note={EMAIL} end="link" onPress={() => Linking.openURL(`mailto:${EMAIL}`)} />
        <Row icon="chat" name="WhatsApp" note={`+${WHATSAPP}`} end="link" onPress={() => Linking.openURL(`https://wa.me/${WHATSAPP}`)} />
        <Row icon="studio" name="Our work" note="tesanori.com" end="link" onPress={() => Linking.openURL('https://www.tesanori.com')} />
      </Group>
      <Group title="Scanning"><Row icon="scan" name={canScan() ? 'Ready on this iPhone' : 'Not available on this device'} note="Works in the iPhone app on Pro models with a LiDAR scanner." /></Group>
    </TabPage>
  )
}
