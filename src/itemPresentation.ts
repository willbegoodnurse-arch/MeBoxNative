import type { InboxItem } from './types';

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function getItemPrimaryText(item: InboxItem): string {
  if (item.type === 'announcement') {
    const title = asString(item.detail?.title);
    if (title) {
      return title;
    }

    const detailBody = asString(item.detail?.body);
    if (detailBody) {
      return detailBody;
    }
  }

  return item.body?.trim() || 'Untitled';
}
