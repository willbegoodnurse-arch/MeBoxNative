import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  createTodo,
  deleteItem,
  getReminderItems,
  toggleReminderCompleted,
  updateReminderTitle,
} from '../src/db';
import type { ReminderItem } from '../src/types';

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  text: '#ffffff',
  subtext: '#8892a4',
  accent: '#ff8c42',
  border: 'rgba(255,255,255,0.08)',
};

function formatDateTime(value: string | null, fallback: string) {
  return new Date(value ?? fallback).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildDueAt(date: string, time: string, allDay: boolean) {
  const cleanDate = date.trim();
  const cleanTime = allDay ? '00:00' : time.trim();
  if (!cleanDate) {
    return undefined;
  }
  return `${cleanDate}T${cleanTime || '00:00'}:00`;
}

export default function RemindersScreen() {
  const [items, setItems] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<'create' | 'actions' | 'edit' | null>(null);
  const [selectedItem, setSelectedItem] = useState<ReminderItem | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [repeat, setRepeat] = useState('None');
  const [advance, setAdvance] = useState('10 minutes');
  const [editTitle, setEditTitle] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    const reminders = await getReminderItems();
    setItems(reminders);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems]),
  );

  const handleToggle = useCallback(async (item: ReminderItem) => {
    const completed = !item.completedAt;
    await toggleReminderCompleted(item.id, completed);
    await loadItems();
  }, [loadItems]);

  const openActions = useCallback((item: ReminderItem) => {
    setSelectedItem(item);
    setEditTitle(item.title);
    setSheet('actions');
  }, []);

  const handleSave = useCallback(async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      return;
    }
    const dueAt = buildDueAt(date, time, allDay);
    await createTodo(
      repeat !== 'None' || advance ? `${cleanTitle} · ${repeat} · ${advance}` : cleanTitle,
      dueAt,
    );
    setTitle('');
    setDate('');
    setTime('');
    setAllDay(false);
    setRepeat('None');
    setAdvance('10 minutes');
    setSheet(null);
    await loadItems();
  }, [advance, allDay, date, loadItems, repeat, time, title]);

  const handleEdit = useCallback(async () => {
    if (!selectedItem || !editTitle.trim()) {
      return;
    }
    await updateReminderTitle(selectedItem.id, editTitle.trim());
    setSheet(null);
    await loadItems();
  }, [editTitle, loadItems, selectedItem]);

  const handleDelete = useCallback(async () => {
    if (!selectedItem) {
      return;
    }
    await deleteItem(selectedItem.id);
    setSheet(null);
    await loadItems();
  }, [loadItems, selectedItem]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.title}>Reminders</Text>
      </View>
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={items.length ? styles.listContent : styles.emptyContent}
          ListEmptyComponent={<Text style={styles.emptyText}>No reminders yet</Text>}
          renderItem={({ item }) => {
            const completed = Boolean(item.completedAt);
            return (
              <Pressable onLongPress={() => openActions(item)} style={styles.card}>
                <Pressable
                  onPress={() => handleToggle(item)}
                  style={[styles.checkButton, completed && styles.checkButtonDone]}
                >
                  {completed ? (
                    <Ionicons name="checkmark" size={16} color={colors.background} />
                  ) : null}
                </Pressable>
                <View style={styles.cardCopy}>
                  <Text style={[styles.itemTitle, completed && styles.completedTitle]}>
                    {item.title}
                  </Text>
                  <Text style={styles.itemMeta}>
                    {formatDateTime(item.dueAt, item.createdAt)}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <Pressable onPress={() => setSheet('create')} style={styles.fab}>
        <Ionicons name="add" size={26} color={colors.text} />
      </Pressable>

      <Modal transparent visible={Boolean(sheet)} animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setSheet(null)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardSheet}
          >
            <Pressable style={styles.sheet}>
              <ScrollView keyboardShouldPersistTaps="handled">
                {sheet === 'actions' ? (
                  <>
                    <ActionRow
                      icon="create"
                      label="Edit"
                      color="#4f8cff"
                      onPress={() => setSheet('edit')}
                    />
                    <ActionRow
                      icon="trash"
                      label="Delete"
                      color="#ff6b6b"
                      onPress={handleDelete}
                    />
                    <ActionRow
                      icon="close"
                      label="Cancel"
                      color={colors.subtext}
                      onPress={() => setSheet(null)}
                    />
                  </>
                ) : null}
                {sheet === 'edit' ? (
                  <>
                    <Text style={styles.sheetTitle}>Edit Reminder</Text>
                    <TextInput
                      value={editTitle}
                      onChangeText={setEditTitle}
                      placeholder="Title"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <Pressable onPress={handleEdit} style={styles.saveButton}>
                      <Text style={styles.saveButtonText}>Save</Text>
                    </Pressable>
                  </>
                ) : null}
                {sheet === 'create' ? (
                  <>
                    <Text style={styles.sheetTitle}>New Reminder</Text>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="Title"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <View style={styles.row}>
                      <TextInput
                        value={date}
                        onChangeText={setDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.subtext}
                        style={[styles.input, styles.halfInput]}
                      />
                      <TextInput
                        value={time}
                        onChangeText={setTime}
                        placeholder="HH:mm"
                        placeholderTextColor={colors.subtext}
                        style={[styles.input, styles.halfInput]}
                      />
                    </View>
                    <Pressable
                      onPress={() => setAllDay((value) => !value)}
                      style={styles.toggleRow}
                    >
                      <Ionicons
                        name={allDay ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={colors.accent}
                      />
                      <Text style={styles.toggleText}>All Day</Text>
                    </Pressable>
                    <TextInput
                      value={repeat}
                      onChangeText={setRepeat}
                      placeholder="Repeat"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <TextInput
                      value={advance}
                      onChangeText={setAdvance}
                      placeholder="Advance Notice"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <Pressable onPress={handleSave} style={styles.saveButton}>
                      <Text style={styles.saveButtonText}>Save</Text>
                    </Pressable>
                  </>
                ) : null}
              </ScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14 },
  title: { color: colors.text, fontSize: 28, fontWeight: '900' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 90, gap: 10 },
  emptyContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.subtext, fontSize: 15, fontWeight: '700' },
  card: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  checkButton: {
    alignItems: 'center',
    borderColor: colors.accent,
    borderRadius: 13,
    borderWidth: 2,
    height: 26,
    justifyContent: 'center',
    width: 26,
  },
  checkButtonDone: { backgroundColor: colors.accent },
  cardCopy: { flex: 1 },
  itemTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
  completedTitle: { color: colors.subtext, textDecorationLine: 'line-through' },
  itemMeta: { color: colors.subtext, fontSize: 12, fontWeight: '700', marginTop: 4 },
  fab: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 28,
    bottom: 22,
    height: 56,
    justifyContent: 'center',
    position: 'absolute',
    right: 20,
    width: 56,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  keyboardSheet: {
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.panel,
    borderRadius: 24,
    maxHeight: '82%',
    minHeight: '70%',
    padding: 16,
  },
  sheetTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginBottom: 14 },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    color: colors.text,
    fontSize: 15,
    marginBottom: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  row: { flexDirection: 'row', gap: 10 },
  halfInput: { flex: 1 },
  toggleRow: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 10 },
  toggleText: { color: colors.text, fontSize: 14, fontWeight: '800' },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 18,
    paddingVertical: 12,
  },
  saveButtonText: { color: colors.text, fontSize: 15, fontWeight: '900' },
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 15,
  },
  actionText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
});

function ActionRow({
  icon,
  label,
  color,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionRow}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}
