import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { addListItem, getListDetail, toggleListEntryCompleted } from '../src/db';
import { deleteListEntry, updateListEntryText } from '../src/db';
import type { ListDetail, ListEntry } from '../src/types';

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  text: '#ffffff',
  subtext: '#8892a4',
  accent: '#4ecdc4',
  orange: '#ff8c42',
  border: 'rgba(255,255,255,0.08)',
};

export default function ListDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const listId = useMemo(() => Number(params.id), [params.id]);
  const [detail, setDetail] = useState<ListDetail | null>(null);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<'actions' | 'edit' | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<ListEntry | null>(null);
  const [editText, setEditText] = useState('');
  const completedCount = useMemo(
    () => detail?.items.filter((item) => item.completedAt).length ?? 0,
    [detail],
  );

  const loadDetail = useCallback(async () => {
    if (!Number.isFinite(listId)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const nextDetail = await getListDetail(listId);
    setDetail(nextDetail);
    setLoading(false);
  }, [listId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggle = useCallback(async (entry: ListEntry) => {
    const completed = !entry.completedAt;
    await toggleListEntryCompleted(entry.id, completed);
    setDetail((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    completedAt: completed ? new Date().toISOString() : null,
                  }
                : item,
            ),
          }
        : current,
    );
  }, []);

  const handleAdd = useCallback(async () => {
    const cleanText = text.trim();
    if (!detail || !cleanText || saving) {
      return;
    }

    setSaving(true);
    const entry = await addListItem(detail.id, cleanText);
    setDetail((current) =>
      current
        ? {
            ...current,
            items: [...current.items, entry],
          }
        : current,
    );
    setText('');
    setSaving(false);
  }, [detail, saving, text]);

  const openActions = useCallback((entry: ListEntry) => {
    setSelectedEntry(entry);
    setEditText(entry.text);
    setSheet('actions');
  }, []);

  const handleEdit = useCallback(async () => {
    if (!selectedEntry || !editText.trim()) {
      return;
    }
    await updateListEntryText(selectedEntry.id, editText.trim());
    setSheet(null);
    await loadDetail();
  }, [editText, loadDetail, selectedEntry]);

  const handleDelete = useCallback(async () => {
    if (!selectedEntry) {
      return;
    }
    await deleteListEntry(selectedEntry.id);
    setSheet(null);
    await loadDetail();
  }, [loadDetail, selectedEntry]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 72 : 0}
        style={styles.screen}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            {detail?.title ?? 'List'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
        {detail ? (
          <Text style={styles.progressText}>
            {completedCount}/{detail.items.length}
          </Text>
        ) : null}

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : (
          <FlatList
            data={detail?.items ?? []}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={
              detail?.items.length ? styles.listContent : styles.emptyContent
            }
            ListEmptyComponent={<Text style={styles.emptyText}>No items yet</Text>}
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
                  <Text style={[styles.itemText, completed && styles.completedText]}>
                    {item.text}
                  </Text>
                  <Pressable onLongPress={() => openActions(item)} style={styles.longPressZone}>
                    <Ionicons name="ellipsis-horizontal" size={18} color={colors.subtext} />
                  </Pressable>
                </Pressable>
              );
            }}
          />
        )}

        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Add item..."
            placeholderTextColor={colors.subtext}
            style={styles.input}
          />
          <Pressable
            disabled={!text.trim() || saving}
            onPress={handleAdd}
            style={[styles.addButton, (!text.trim() || saving) && styles.disabledButton]}
          >
            <Ionicons name="add" size={22} color={colors.text} />
          </Pressable>
        </View>

        <Modal transparent visible={Boolean(sheet)} animationType="slide">
          <Pressable style={styles.backdrop} onPress={() => setSheet(null)}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={styles.keyboardSheet}
            >
              <Pressable style={styles.sheet}>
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
                    <Text style={styles.sheetTitle}>Edit Item</Text>
                    <TextInput
                      value={editText}
                      onChangeText={setEditText}
                      placeholder="Text"
                      placeholderTextColor={colors.subtext}
                      style={styles.sheetInput}
                    />
                    <Pressable onPress={handleEdit} style={styles.sheetSaveButton}>
                      <Text style={styles.sheetSaveText}>Save</Text>
                    </Pressable>
                  </>
                ) : null}
              </Pressable>
            </KeyboardAvoidingView>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  backButton: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: 18,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  title: {
    color: colors.text,
    flex: 1,
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  progressText: {
    color: colors.subtext,
    fontSize: 13,
    fontWeight: '800',
    marginTop: -6,
    marginBottom: 12,
    textAlign: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  emptyContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: colors.subtext,
    fontSize: 15,
    fontWeight: '700',
  },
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
  checkButtonDone: {
    backgroundColor: colors.accent,
  },
  itemText: {
    color: colors.text,
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
  },
  longPressZone: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  completedText: {
    color: colors.subtext,
    textDecorationLine: 'line-through',
  },
  composer: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: 24,
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  input: {
    color: colors.text,
    flex: 1,
    fontSize: 16,
    minHeight: 38,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: colors.orange,
    borderRadius: 19,
    height: 38,
    justifyContent: 'center',
    width: 42,
  },
  disabledButton: {
    opacity: 0.5,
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
  sheetTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 14,
  },
  sheetInput: {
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
  sheetSaveButton: {
    alignItems: 'center',
    backgroundColor: colors.orange,
    borderRadius: 18,
    paddingVertical: 12,
  },
  sheetSaveText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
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
