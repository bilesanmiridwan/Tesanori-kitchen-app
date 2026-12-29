import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** Only small pictures made here go on a board or into the PDF. */
export const isPicture = (image: string) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)

/** Lets the person choose a picture and returns a small copy. The original is not kept, and nothing is sent anywhere. */
export async function pickPicture(longest = 640): Promise<{ image: string; ratio: number } | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] })
  const file = picked.canceled ? undefined : picked.assets[0]
  if (!file) return null
  const wide = file.width >= file.height
  const small = Math.max(file.width, file.height) > longest ? { [wide ? 'width' : 'height']: longest } : { width: file.width }
  const made = await (await ImageManipulator.manipulate(file.uri).resize(small).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.62, base64: true })
  const image = `data:image/jpeg;base64,${(made.base64 ?? '').replace(/^data:[^,]*,/, '').replace(/\s/g, '')}`
  if (!isPicture(image)) throw new Error('This picture could not be read. Try another one.')
  return { image, ratio: made.width / made.height }
}
