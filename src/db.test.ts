import { mapInboxRowForTest } from './db';

const parsed = mapInboxRowForTest({
  id: 7,
  type: 'link',
  body: 'Expo docs',
  created_at: '2026-06-14T00:00:00.000Z',
  detail: '{"url":"https://docs.expo.dev"}',
});

if (parsed.id !== 7) {
  throw new Error('Expected row id to be preserved');
}

if (parsed.createdAt !== '2026-06-14T00:00:00.000Z') {
  throw new Error('Expected created_at to map to createdAt');
}

if (parsed.detail?.url !== 'https://docs.expo.dev') {
  throw new Error('Expected JSON detail text to parse into an object');
}

const invalid = mapInboxRowForTest({
  id: 8,
  type: 'note',
  body: 'broken detail',
  created_at: '2026-06-14T00:01:00.000Z',
  detail: '{not json',
});

if (invalid.detail !== null) {
  throw new Error('Expected invalid JSON detail to map to null');
}
