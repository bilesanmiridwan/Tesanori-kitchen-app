import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, type IconName } from '../../ui/Icon'
import { C, F } from '../../ui/kit'

const tab = (title: string, icon: IconName) => ({ title, tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} color={String(color)} /> })

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets()
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.terracotta, tabBarInactiveTintColor: C.soft, tabBarStyle: { height: 62 + bottom, paddingTop: 4, backgroundColor: C.paper, borderColor: C.stone, borderTopColor: C.stone }, tabBarLabelStyle: { fontFamily: F.medium, fontSize: 11 } }}>
      <Tabs.Screen name="index" options={tab('Kitchens', 'kitchens')} />
      <Tabs.Screen name="inspiration" options={tab('Inspiration', 'heart')} />
      <Tabs.Screen name="create" options={tab('Create', 'plus')} />
      <Tabs.Screen name="materials" options={tab('Materials', 'materials')} />
      <Tabs.Screen name="studio" options={tab('Studio', 'studio')} />
    </Tabs>
  )
}
