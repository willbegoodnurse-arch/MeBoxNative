import { getItemPrimaryText } from './itemPresentation';
import type { InboxItem } from './types';

const baseItem = {
  id: 1,
  createdAt: '2026-06-14T00:00:00.000Z',
} satisfies Pick<InboxItem, 'id' | 'createdAt'>;

const titledAnnouncement = getItemPrimaryText({
  ...baseItem,
  type: 'announcement',
  body: 'Stored body',
  detail: {
    title: 'Stored title',
    body: 'Stored body',
  },
});

if (titledAnnouncement !== 'Stored title') {
  throw new Error('Expected announcement title to take display priority');
}

const bodyOnlyAnnouncement = getItemPrimaryText({
  ...baseItem,
  type: 'announcement',
  body: 'Fallback body',
  detail: {
    title: '',
    body: 'Detail body',
  },
});

if (bodyOnlyAnnouncement !== 'Detail body') {
  throw new Error('Expected announcement body when title is empty');
}

const noteText = getItemPrimaryText({
  ...baseItem,
  type: 'note',
  body: 'Plain note',
  detail: null,
});

if (noteText !== 'Plain note') {
  throw new Error('Expected non-announcement body to be displayed');
}
