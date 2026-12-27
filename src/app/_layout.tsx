import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular'
import { PinyonScript_400Regular } from '@expo-google-fonts/pinyon-script/400Regular'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { StoreProvider } from '../state/store'
import { C } from '../ui/kit'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function Layout() {
  const [loaded, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, InstrumentSerif_400Regular, PinyonScript_400Regular })
  const show = loaded || failed !== null
  useEffect(() => {
    if (show) SplashScreen.hideAsync().catch(() => {})
  }, [show])
  if (!show) return null
  return (
    <StoreProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.paper }, title: 'TESANORI Kitchen' }} />
    </StoreProvider>
  )
}
