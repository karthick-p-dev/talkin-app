import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export const CHAT_MAX_SIDE = 2048;
export type PhotoSource = 'camera' | 'library';
export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}
export type PickResult = { status: 'ok'; photo: PickedPhoto } | { status: 'denied' | 'canceled' | 'error' };

// The server reads only JPEG, so the phone converts first (this is what makes iPhone HEIC work).
export async function toChatJpeg(uri: string, width: number, height: number): Promise<PickedPhoto> {
  const long = Math.max(width, height);
  const actions = long > CHAT_MAX_SIDE ? [{ resize: width >= height ? { width: CHAT_MAX_SIDE } : { height: CHAT_MAX_SIDE } }] : [];
  const out = await ImageManipulator.manipulateAsync(uri, actions, { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: out.uri, width: out.width ?? width, height: out.height ?? height };
}

export async function pickPhoto(source: PhotoSource): Promise<PickResult> {
  try {
    // A browser has no camera in the test setup, so Camera opens the file picker there.
    const camera = source === 'camera' && Platform.OS !== 'web';
    if (Platform.OS !== 'web') {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return { status: 'denied' };
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1 };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.length) return { status: 'canceled' };
    const a = res.assets[0];
    return { status: 'ok', photo: await toChatJpeg(a.uri, a.width, a.height) };
  } catch {
    return { status: 'error' };
  }
}
