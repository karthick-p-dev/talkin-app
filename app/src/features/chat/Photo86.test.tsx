import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { uploadPhoto } from '../moments/photos';

jest.mock('../../realtime', () => ({ startRealtime: () => () => {} }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///cam.heic', width: 4000, height: 3000 }] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///lib.heic', width: 3000, height: 4000 }] })),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(async (_uri: string, actions: any[]) => ({ uri: 'file:///out.jpg', width: actions.length ? 1536 : 800, height: actions.length ? 2048 : 600 })),
}));
jest.mock('../moments/photos', () => ({
  uploadPhoto: jest.fn(async () => ({ id: 'img1', url: '/api/media/img1', width: 800, height: 600 })),
  toJpeg: jest.fn(),
}));

const convs = [{ id: 7, otherUser: { id: 2, username: 'maria', displayName: 'Maria Lima' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' }];
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

async function openChat(initial: any[] = []) {
  const msgs = [...initial];
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const none = () => new Response(null, { status: 204 });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en', autoTranslate: false });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'maria', displayName: 'Maria Lima', nativeLang: 'es' });
    if (url.endsWith('/api/users/2/presence')) return json({ online: true, lastSeenAt: null });
    if (url.includes('/conversations/7/messages') && method === 'POST') {
      const m = { id: 90 + msgs.length, body: null, senderId: 1, sentAt: new Date().toISOString(), clientId: body.clientId, status: 'sent', canEdit: false, canDelete: true, image: body.imageId ? { url: '/api/media/img1', width: 800, height: 600 } : null };
      msgs.push(m);
      return json(m, 201);
    }
    if (url.includes('/conversations/7/messages')) {
      const after = /after=(\d+)/.exec(url)?.[1];
      return json(after ? msgs.filter((m) => m.id > Number(after)) : msgs);
    }
    if (method === 'DELETE') return none();
    if (url.endsWith('/delivered') || url.endsWith('/read') || url.endsWith('/typing')) return none();
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Maria Lima'));
  await screen.findByLabelText('Add photo');
  const posts = () => fetchFn.mock.calls.filter((c) => (c[1]?.method ?? 'GET') === 'POST' && String(c[0]).includes('/conversations/7/messages'));
  return { posts };
}

beforeEach(() => {
  jest.clearAllMocks();
});

const photoMsg = (over: any = {}) => ({ id: 5, body: null, senderId: 2, senderName: 'Maria Lima', sentAt: ago(10000), image: { url: '/api/media/p5', width: 800, height: 600 }, ...over });

test('+ opens a menu with Camera, Photo library and Cancel; Cancel closes it', async () => {
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  expect(screen.getByTestId('plus-menu')).toBeTruthy();
  expect(screen.getByLabelText('Camera')).toBeTruthy();
  expect(screen.getByLabelText('Photo library')).toBeTruthy();
  expect(screen.getByTestId('icon-camera-outline')).toBeTruthy();
  expect(screen.getByTestId('icon-image-outline')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(screen.queryByTestId('plus-menu')).toBeNull();
});

test('Photo library: one image, converted to JPEG at 2048, then preview opens', async () => {
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  expect(await screen.findByTestId('photo-preview')).toBeTruthy();
  expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalled();
  expect((ImagePicker.launchImageLibraryAsync as jest.Mock).mock.calls[0][0].allowsMultipleSelection).toBe(false);
  const manip = jest.requireMock('expo-image-manipulator').manipulateAsync as jest.Mock;
  expect(manip.mock.calls[0][1]).toEqual([{ resize: { height: 2048 } }]);
  expect(manip.mock.calls[0][2]).toMatchObject({ compress: 0.85, format: 'jpeg' });
});

test('Camera asks the camera permission and opens the camera', async () => {
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Camera'));
  expect(await screen.findByTestId('photo-preview')).toBeTruthy();
  expect(ImagePicker.requestCameraPermissionsAsync).toHaveBeenCalled();
  expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
});

test('refused permission shows a card with Open Settings and no preview', async () => {
  (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Camera'));
  expect(await screen.findByTestId('photo-denied')).toBeTruthy();
  expect(screen.queryByTestId('photo-preview')).toBeNull();
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Open Settings'));
  expect(open).toHaveBeenCalled();
});

test('a cancelled pick shows nothing', async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({ canceled: true, assets: null });
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  await waitFor(() => expect(screen.queryByTestId('plus-menu')).toBeNull());
  expect(screen.queryByTestId('photo-preview')).toBeNull();
  expect(screen.queryByTestId('photo-denied')).toBeNull();
});

test('preview Cancel sends nothing', async () => {
  const { posts } = await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  await screen.findByTestId('photo-preview');
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(screen.queryByTestId('photo-preview')).toBeNull();
  expect(uploadPhoto).not.toHaveBeenCalled();
  expect(posts()).toHaveLength(0);
});

test('preview Send uploads, posts imageId with clientId, and the photo bubble shows', async () => {
  const { posts } = await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  await screen.findByTestId('photo-preview');
  await fireEvent.press(screen.getByLabelText('Send'));
  await waitFor(() => expect(posts()).toHaveLength(1));
  const sent = JSON.parse(posts()[0][1].body);
  expect(sent.imageId).toBe('img1');
  expect(sent.clientId).toBeTruthy();
  expect(sent.body).toBeUndefined();
  expect(await screen.findByTestId('bubble-photo')).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('tick-sending')).toBeNull());
  expect(screen.getByTestId('tick-sent')).toBeTruthy();
});

test('a pending photo shows at once with the clock tick', async () => {
  (uploadPhoto as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));
  await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  await screen.findByTestId('photo-preview');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByTestId('bubble-photo')).toBeTruthy();
  expect(screen.getByTestId('tick-sending')).toBeTruthy();
});

test('failed upload shows the red failed state and tap retries', async () => {
  (uploadPhoto as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const { posts } = await openChat();
  await fireEvent.press(screen.getByLabelText('Add photo'));
  await fireEvent.press(screen.getByLabelText('Photo library'));
  await screen.findByTestId('photo-preview');
  await fireEvent.press(screen.getByLabelText('Send'));
  const failed = await screen.findByTestId('tick-failed');
  expect(posts()).toHaveLength(0);
  await fireEvent.press(failed);
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(await screen.findByTestId('tick-sent')).toBeTruthy();
  expect(uploadPhoto).toHaveBeenCalledTimes(2);
});

test('their photo bubble opens the full-screen viewer and closes again', async () => {
  await openChat([photoMsg()]);
  await fireEvent.press(await screen.findByLabelText('Photo'));
  expect(await screen.findByTestId('photo-viewer')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Close photo'));
  await waitFor(() => expect(screen.queryByTestId('photo-viewer')).toBeNull());
});

test('long-press on a photo: Reply and Delete, no Copy and no Edit', async () => {
  await openChat([photoMsg({ senderId: 1, status: 'sent', canDelete: true, canEdit: false })]);
  await fireEvent(await screen.findByLabelText('Photo'), 'longPress');
  expect(screen.getByLabelText('Reply')).toBeTruthy();
  expect(screen.getByLabelText('Delete')).toBeTruthy();
  expect(screen.queryByLabelText('Copy')).toBeNull();
  expect(screen.queryByLabelText('Edit')).toBeNull();
});

test('a reply to a photo shows a small thumbnail', async () => {
  await openChat([
    photoMsg(),
    { id: 6, body: 'nice', senderId: 1, sentAt: ago(5000), status: 'sent', replyTo: { id: 5, senderId: 2, senderName: 'Maria Lima', body: null, deleted: false } },
  ]);
  expect(await screen.findByTestId('quote-thumb')).toBeTruthy();
});

test('a deleted photo shows the deleted text and no image', async () => {
  await openChat([{ id: 5, body: null, senderId: 1, sentAt: ago(10000), deleted: true, image: null, status: 'sent' }]);
  expect(await screen.findByText('This message was deleted')).toBeTruthy();
  expect(screen.queryByTestId('bubble-photo')).toBeNull();
});
