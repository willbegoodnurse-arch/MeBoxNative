export type ItemType =
  | 'note'
  | 'link'
  | 'todo'
  | 'list'
  | 'file'
  | 'announcement'
  | 'recurring_expense';

export type InboxItem = {
  id: number;
  type: ItemType;
  body: string | null;
  createdAt: string;
  detail: Record<string, unknown> | null;
};

export type ReminderItem = {
  id: number;
  title: string;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type LinkItem = {
  id: number;
  title: string | null;
  url: string;
  memo: string | null;
  createdAt: string;
};

export type ListSummary = {
  id: number;
  title: string;
  itemCount: number;
  createdAt: string;
};

export type ListEntry = {
  id: number;
  text: string;
  completedAt: string | null;
  sortOrder: number;
};

export type ListDetail = {
  id: number;
  title: string;
  items: ListEntry[];
};

export type MeboxSettings = {
  userName: string;
  defaultReminderAdvance: string;
};

export type DbExport = {
  exportedAt: string;
  version: 1;
  tables: {
    items: unknown[];
    notes: unknown[];
    links: unknown[];
    todos: unknown[];
    lists: unknown[];
    list_items: unknown[];
    announcements: unknown[];
    recurring_expenses: unknown[];
    app_settings: unknown[];
  };
};
