import { Redirect } from 'expo-router'

/** Older links to the start page open Create, which took its place. */
export default function Start() {
  return <Redirect href="/create" />
}
