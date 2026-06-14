import * as SQLite from 'expo-sqlite';

import type {
  InboxItem,
  ItemType,
  DbExport,
  LinkItem,
  ListDetail,
  ListEntry,
  ListSummary,
  MeboxSettings,
  ReminderItem,
} from './types';

type InboxRow = {
  id: number;
  type: ItemType;
  body: string | null;
  created_at: string;
  detail: string | null;
};

type ReminderRow = {
  id: number;
  title: string;
  due_at: string | null;
  completed_at: string | null;
  created_at: string;
};

type LinkRow = {
  id: number;
  title: string | null;
  url: string;
  memo: string | null;
  created_at: string;
};

type ListSummaryRow = {
  id: number;
  title: string;
  item_count: number;
  created_at: string;
};

type ListEntryRow = {
  id: number;
  text: string;
  completed_at: string | null;
  sort_order: number;
};

type AppSettingRow = {
  key: string;
  value: string;
};

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initialized = false;

function nowIso() {
  return new Date().toISOString();
}

function encodeDetail(detail: Record<string, unknown> | null) {
  return detail ? JSON.stringify(detail) : null;
}

function parseDetail(detail: string | null): Record<string, unknown> | null {
  if (!detail) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(detail);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }

  return null;
}

function mapInboxRow(row: InboxRow): InboxItem {
  return {
    id: row.id,
    type: row.type,
    body: row.body,
    createdAt: row.created_at,
    detail: parseDetail(row.detail),
  };
}

function mapReminderRow(row: ReminderRow): ReminderItem {
  return {
    id: row.id,
    title: row.title,
    dueAt: row.due_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

function mapLinkRow(row: LinkRow): LinkItem {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    memo: row.memo,
    createdAt: row.created_at,
  };
}

function mapListSummaryRow(row: ListSummaryRow): ListSummary {
  return {
    id: row.id,
    title: row.title,
    itemCount: row.item_count,
    createdAt: row.created_at,
  };
}

function mapListEntryRow(row: ListEntryRow): ListEntry {
  return {
    id: row.id,
    text: row.text,
    completedAt: row.completed_at,
    sortOrder: row.sort_order,
  };
}

export function mapInboxRowForTest(row: InboxRow): InboxItem {
  return mapInboxRow(row);
}

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('mebox.db');
  }

  const db = await dbPromise;
  if (!initialized) {
    await initializeDb(db);
    initialized = true;
  }

  return db;
}

async function initializeDb(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      body TEXT,
      created_at TEXT NOT NULL,
      detail TEXT
    );

    CREATE TABLE IF NOT EXISTS notes (
      item_id INTEGER PRIMARY KEY,
      text TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS links (
      item_id INTEGER PRIMARY KEY,
      url TEXT NOT NULL,
      title TEXT,
      memo TEXT,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS todos (
      item_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      due_at TEXT,
      completed_at TEXT,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lists (
      item_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS list_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      completed_at TEXT,
      sort_order INTEGER NOT NULL,
      FOREIGN KEY (list_id) REFERENCES lists(item_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS announcements (
      item_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recurring_expenses (
      item_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      billing_day INTEGER NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

async function insertInboxItem(
  type: ItemType,
  body: string | null,
  detail: Record<string, unknown> | null,
) {
  const db = await getDb();
  const createdAt = nowIso();
  const result = await db.runAsync(
    'INSERT INTO items (type, body, created_at, detail) VALUES (?, ?, ?, ?)',
    type,
    body,
    createdAt,
    encodeDetail(detail),
  );

  return {
    id: result.lastInsertRowId,
    type,
    body,
    createdAt,
    detail,
  };
}

export async function getAllItems(): Promise<InboxItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<InboxRow>(
    'SELECT id, type, body, created_at, detail FROM items ORDER BY datetime(created_at) DESC, id DESC',
  );

  return rows.map(mapInboxRow);
}

export async function getChatItems(): Promise<InboxItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<InboxRow>(
    `SELECT id, type, body, created_at, detail
     FROM items
     WHERE type IN ('note', 'link', 'file')
     ORDER BY datetime(created_at) DESC, id DESC`,
  );

  return rows.map(mapInboxRow);
}

export async function getReminderItems(): Promise<ReminderItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ReminderRow>(`
    SELECT items.id, todos.title, todos.due_at, todos.completed_at, items.created_at
    FROM todos
    INNER JOIN items ON items.id = todos.item_id
    ORDER BY todos.completed_at IS NOT NULL ASC, datetime(items.created_at) DESC, items.id DESC
  `);

  return rows.map(mapReminderRow);
}

export async function toggleReminderCompleted(
  id: number,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  const completedAt = completed ? nowIso() : null;
  await db.runAsync('UPDATE todos SET completed_at = ? WHERE item_id = ?', completedAt, id);

  const item = await db.getFirstAsync<InboxRow>(
    'SELECT id, type, body, created_at, detail FROM items WHERE id = ?',
    id,
  );
  const detail = item?.detail ? parseDetail(item.detail) : null;
  await db.runAsync(
    'UPDATE items SET detail = ? WHERE id = ?',
    encodeDetail({
      ...(detail ?? {}),
      completedAt,
    }),
    id,
  );
}

export async function getLinkItems(): Promise<LinkItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LinkRow>(`
    SELECT items.id, links.title, links.url, links.memo, items.created_at
    FROM links
    INNER JOIN items ON items.id = links.item_id
    ORDER BY datetime(items.created_at) DESC, items.id DESC
  `);

  return rows.map(mapLinkRow);
}

export async function getListSummaries(): Promise<ListSummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ListSummaryRow>(`
    SELECT
      items.id,
      lists.title,
      COUNT(list_items.id) AS item_count,
      items.created_at
    FROM lists
    INNER JOIN items ON items.id = lists.item_id
    LEFT JOIN list_items ON list_items.list_id = lists.item_id
    GROUP BY items.id, lists.title, items.created_at
    ORDER BY datetime(items.created_at) DESC, items.id DESC
  `);

  return rows.map(mapListSummaryRow);
}

export async function getListDetail(id: number): Promise<ListDetail | null> {
  const db = await getDb();
  const list = await db.getFirstAsync<{ id: number; title: string }>(
    'SELECT item_id AS id, title FROM lists WHERE item_id = ?',
    id,
  );

  if (!list) {
    return null;
  }

  const rows = await db.getAllAsync<ListEntryRow>(
    'SELECT id, text, completed_at, sort_order FROM list_items WHERE list_id = ? ORDER BY sort_order ASC, id ASC',
    id,
  );

  return {
    id: list.id,
    title: list.title,
    items: rows.map(mapListEntryRow),
  };
}

export async function addListItem(listId: number, text: string): Promise<ListEntry> {
  const db = await getDb();
  const cleanText = text.trim();
  const maxOrder = await db.getFirstAsync<{ next_order: number | null }>(
    'SELECT MAX(sort_order) + 1 AS next_order FROM list_items WHERE list_id = ?',
    listId,
  );
  const sortOrder = maxOrder?.next_order ?? 0;
  const result = await db.runAsync(
    'INSERT INTO list_items (list_id, text, completed_at, sort_order) VALUES (?, ?, ?, ?)',
    listId,
    cleanText,
    null,
    sortOrder,
  );

  return {
    id: result.lastInsertRowId,
    text: cleanText,
    completedAt: null,
    sortOrder,
  };
}

export async function toggleListEntryCompleted(
  entryId: number,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE list_items SET completed_at = ? WHERE id = ?',
    completed ? nowIso() : null,
    entryId,
  );
}

export async function createNote(text: string): Promise<InboxItem> {
  const item = await insertInboxItem('note', text, { text });
  const db = await getDb();
  await db.runAsync('INSERT INTO notes (item_id, text) VALUES (?, ?)', item.id, text);
  return item;
}

export async function createFileItem(
  name: string,
  uri: string,
  mimeType: string | null,
  source: string,
): Promise<InboxItem> {
  return insertInboxItem('file', name, {
    name,
    uri,
    mimeType,
    source,
  });
}

export async function createLink(
  url: string,
  title?: string,
  memo?: string,
): Promise<InboxItem> {
  const body = title?.trim() || url;
  const detail = { url, title: title ?? null, memo: memo ?? null };
  const item = await insertInboxItem('link', body, detail);
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO links (item_id, url, title, memo) VALUES (?, ?, ?, ?)',
    item.id,
    url,
    title ?? null,
    memo ?? null,
  );
  return item;
}

export async function createTodo(title: string, dueAt?: string): Promise<InboxItem> {
  const detail = { title, dueAt: dueAt ?? null, completedAt: null };
  const item = await insertInboxItem('todo', title, detail);
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO todos (item_id, title, due_at, completed_at) VALUES (?, ?, ?, ?)',
    item.id,
    title,
    dueAt ?? null,
    null,
  );
  return item;
}

export async function createList(title: string, items: string[]): Promise<InboxItem> {
  const cleanItems = items.map((item) => item.trim()).filter(Boolean);
  const detail = { title, items: cleanItems };
  const item = await insertInboxItem('list', title, detail);
  const db = await getDb();
  await db.runAsync('INSERT INTO lists (item_id, title) VALUES (?, ?)', item.id, title);

  for (const [index, text] of cleanItems.entries()) {
    await db.runAsync(
      'INSERT INTO list_items (list_id, text, completed_at, sort_order) VALUES (?, ?, ?, ?)',
      item.id,
      text,
      null,
      index,
    );
  }

  return item;
}

export async function createAnnouncement(title: string, body: string): Promise<InboxItem> {
  const detail = { title, body };
  const item = await insertInboxItem('announcement', title, detail);
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO announcements (item_id, title, body) VALUES (?, ?, ?)',
    item.id,
    title,
    body,
  );
  return item;
}

export async function createRecurringExpense(
  name: string,
  amount: number,
  currency: string,
  billingDay: number,
): Promise<InboxItem> {
  const detail = { name, amount, currency, billingDay };
  const item = await insertInboxItem('recurring_expense', name, detail);
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO recurring_expenses (item_id, name, amount, currency, billing_day) VALUES (?, ?, ?, ?, ?)',
    item.id,
    name,
    amount,
    currency,
    billingDay,
  );
  return item;
}

export async function deleteItem(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM items WHERE id = ?', id);
}

export async function deleteListEntry(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM list_items WHERE id = ?', id);
}

export async function updateItemTitle(
  id: number,
  type: ItemType,
  newTitle: string,
): Promise<void> {
  const db = await getDb();
  const cleanTitle = newTitle.trim();

  if (!cleanTitle) {
    return;
  }

  if (type === 'note') {
    await db.runAsync('UPDATE notes SET text = ? WHERE item_id = ?', cleanTitle, id);
  } else if (type === 'link') {
    await db.runAsync('UPDATE links SET title = ? WHERE item_id = ?', cleanTitle, id);
  } else if (type === 'todo') {
    await db.runAsync('UPDATE todos SET title = ? WHERE item_id = ?', cleanTitle, id);
  } else if (type === 'list') {
    await db.runAsync('UPDATE lists SET title = ? WHERE item_id = ?', cleanTitle, id);
  } else if (type === 'announcement') {
    await db.runAsync('UPDATE announcements SET title = ? WHERE item_id = ?', cleanTitle, id);
  } else if (type === 'recurring_expense') {
    await db.runAsync('UPDATE recurring_expenses SET name = ? WHERE item_id = ?', cleanTitle, id);
  }

  await db.runAsync('UPDATE items SET body = ? WHERE id = ?', cleanTitle, id);
}

export async function updateItem(
  id: number,
  type: ItemType,
  text: string,
): Promise<void> {
  await updateItemTitle(id, type, text);
}

export async function updateReminderTitle(id: number, title: string): Promise<void> {
  await updateItemTitle(id, 'todo', title);
}

export async function updateListTitle(id: number, title: string): Promise<void> {
  await updateItemTitle(id, 'list', title);
}

export async function updateListEntryText(id: number, text: string): Promise<void> {
  const db = await getDb();
  const cleanText = text.trim();
  if (!cleanText) {
    return;
  }
  await db.runAsync('UPDATE list_items SET text = ? WHERE id = ?', cleanText, id);
}

export async function updateLinkItem(
  id: number,
  url: string,
  title?: string,
): Promise<void> {
  const db = await getDb();
  const cleanUrl = url.trim();
  const cleanTitle = title?.trim() || null;
  if (!cleanUrl) {
    return;
  }

  await db.runAsync(
    'UPDATE links SET url = ?, title = ? WHERE item_id = ?',
    cleanUrl,
    cleanTitle,
    id,
  );
  await db.runAsync(
    'UPDATE items SET body = ?, detail = ? WHERE id = ?',
    cleanTitle || cleanUrl,
    encodeDetail({ url: cleanUrl, title: cleanTitle, memo: null }),
    id,
  );
}

export async function getSettings(): Promise<MeboxSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<AppSettingRow>('SELECT key, value FROM app_settings');
  const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));

  return {
    userName: settings.userName ?? 'MeBox User',
    defaultReminderAdvance: settings.defaultReminderAdvance ?? '10 minutes',
  };
}

export async function updateSetting(key: keyof MeboxSettings, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

async function getTableRows(db: SQLite.SQLiteDatabase, table: string): Promise<unknown[]> {
  return db.getAllAsync(`SELECT * FROM ${table}`);
}

export async function exportDatabaseJson(): Promise<DbExport> {
  const db = await getDb();

  return {
    exportedAt: nowIso(),
    version: 1,
    tables: {
      items: await getTableRows(db, 'items'),
      notes: await getTableRows(db, 'notes'),
      links: await getTableRows(db, 'links'),
      todos: await getTableRows(db, 'todos'),
      lists: await getTableRows(db, 'lists'),
      list_items: await getTableRows(db, 'list_items'),
      announcements: await getTableRows(db, 'announcements'),
      recurring_expenses: await getTableRows(db, 'recurring_expenses'),
      app_settings: await getTableRows(db, 'app_settings'),
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function readString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  return typeof value === 'string' ? value : null;
}

function readNumber(row: Record<string, unknown>, key: string): number | null {
  const value = row[key];
  return typeof value === 'number' ? value : null;
}

export async function importDatabaseJson(data: unknown): Promise<void> {
  if (!isRecord(data) || !isRecord(data.tables)) {
    throw new Error('Invalid MeBox export file');
  }

  const tables = data.tables;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM list_items;
      DELETE FROM recurring_expenses;
      DELETE FROM announcements;
      DELETE FROM lists;
      DELETE FROM todos;
      DELETE FROM links;
      DELETE FROM notes;
      DELETE FROM items;
      DELETE FROM app_settings;
    `);

    const items = Array.isArray(tables.items) ? tables.items : [];
    for (const row of items) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO items (id, type, body, created_at, detail) VALUES (?, ?, ?, ?, ?)',
        readNumber(row, 'id'),
        readString(row, 'type'),
        readString(row, 'body'),
        readString(row, 'created_at'),
        readString(row, 'detail'),
      );
    }

    const notes = Array.isArray(tables.notes) ? tables.notes : [];
    for (const row of notes) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO notes (item_id, text) VALUES (?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'text'),
      );
    }

    const links = Array.isArray(tables.links) ? tables.links : [];
    for (const row of links) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO links (item_id, url, title, memo) VALUES (?, ?, ?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'url'),
        readString(row, 'title'),
        readString(row, 'memo'),
      );
    }

    const todos = Array.isArray(tables.todos) ? tables.todos : [];
    for (const row of todos) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO todos (item_id, title, due_at, completed_at) VALUES (?, ?, ?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'title'),
        readString(row, 'due_at'),
        readString(row, 'completed_at'),
      );
    }

    const lists = Array.isArray(tables.lists) ? tables.lists : [];
    for (const row of lists) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO lists (item_id, title) VALUES (?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'title'),
      );
    }

    const listItems = Array.isArray(tables.list_items) ? tables.list_items : [];
    for (const row of listItems) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO list_items (id, list_id, text, completed_at, sort_order) VALUES (?, ?, ?, ?, ?)',
        readNumber(row, 'id'),
        readNumber(row, 'list_id'),
        readString(row, 'text'),
        readString(row, 'completed_at'),
        readNumber(row, 'sort_order'),
      );
    }

    const announcements = Array.isArray(tables.announcements) ? tables.announcements : [];
    for (const row of announcements) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO announcements (item_id, title, body) VALUES (?, ?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'title'),
        readString(row, 'body'),
      );
    }

    const expenses = Array.isArray(tables.recurring_expenses) ? tables.recurring_expenses : [];
    for (const row of expenses) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO recurring_expenses (item_id, name, amount, currency, billing_day) VALUES (?, ?, ?, ?, ?)',
        readNumber(row, 'item_id'),
        readString(row, 'name'),
        readNumber(row, 'amount'),
        readString(row, 'currency'),
        readNumber(row, 'billing_day'),
      );
    }

    const settings = Array.isArray(tables.app_settings) ? tables.app_settings : [];
    for (const row of settings) {
      if (!isRecord(row)) {
        continue;
      }
      await db.runAsync(
        'INSERT INTO app_settings (key, value) VALUES (?, ?)',
        readString(row, 'key'),
        readString(row, 'value'),
      );
    }
  });
}
