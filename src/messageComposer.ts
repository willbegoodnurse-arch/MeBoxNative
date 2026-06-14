import type { ItemType } from './types';

export type ComposerIntent = {
  type: Extract<ItemType, 'note' | 'link'>;
  value: string;
};

const urlPattern = /^(https?:\/\/|www\.)\S+/i;

export function classifyComposerText(text: string): ComposerIntent {
  const value = text.trim();

  return {
    type: urlPattern.test(value) ? 'link' : 'note',
    value,
  };
}

export function systemMessageForType(type: ItemType): string {
  if (type === 'link') {
    return 'Link saved';
  }

  if (type === 'todo') {
    return 'Reminder saved';
  }

  if (type === 'list') {
    return 'List saved';
  }

  if (type === 'announcement') {
    return 'Notification saved';
  }

  if (type === 'recurring_expense') {
    return 'Fixed saved';
  }

  return 'Note saved';
}
