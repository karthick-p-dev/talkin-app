import * as ImageManipulator from 'expo-image-manipulator';
import { ApiClient } from '../../api/client';
import { UploadedPhoto } from '../../api/moments';

const MAX_SIDE = 1600;

// The server reads only JPEG, so every pick (HEIC, WebP, PNG) is re-encoded here before upload.
export async function toJpeg(uri: string, width?: number): Promise<{ uri: string }> {
  const actions = width && width > MAX_SIDE ? [{ resize: { width: MAX_SIDE } }] : [];
  const out = await ImageManipulator.manipulateAsync(uri, actions, { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: out.uri };
}

export async function uploadPhoto(api: ApiClient, uri: string, onProgress: (f: number) => void): Promise<UploadedPhoto> {
  const form = new FormData();
  const blob = await (await fetch(uri)).blob();
  form.append('file', blob as unknown as Blob, 'photo.jpg');
  return api.upload<UploadedPhoto>('/api/media', form, onProgress);
}
