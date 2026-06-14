import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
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

import { createList, deleteItem, getListSummaries, updateListTitle } from '../src/db';
import type { ListSummary } from '../src/types';

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  text: '#ffffff',
  subtext: '#8892a4',
  accent: '#4ecdc4',
  border: 'rgba(255,255,255,0.08)',
};

export default function ListsScreen() {
  const [items, setItems] = useState<ListSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<'create' | 'actions' | 'edit' | null>(null);
  const [selectedItem, setSelectedItem] = useState<ListSummary | null>(null);
  const [title, setTitle] = useState('');
  const [itemText, setItemText] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    const lists = await getListSummaries();
    setItems(lists);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems]),
  );

  const handleSave = useCallback(async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      return;
    }
    const listItems = itemText.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    await createList(cleanTitle, listItems);
    setTitle('');
    setItemText('');
    setSheet(null);
    await loadItems();
  }, [itemText, loadItems, title]);

  const openActions = useCallback((item: ListSummary) => {
    setSelectedItem(item);
    setEditTitle(item.title);
    setSheet('actions');
  }, []);

  const handleEdit = useCallback(async () => {
    if (!selectedItem || !editTitle.trim()) {
      return;
    }
    await updateListTitle(selectedItem.id, editTitle.trim());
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
        <Text style={styles.title}>Lists</Text>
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
          ListEmptyComponent={<Text style={styles.emptyText}>No lists yet</Text>}
          renderItem={({ item }) => (
            <Pressable
              onLongPress={() => openActions(item)}
              onPress={() => router.push({ pathname: '/list-detail', params: { id: item.id } })}
              style={styles.card}
            >
              <View style={styles.iconCircle}>
                <Ionicons name="list" size={20} color={colors.background} />
              </View>
              <View style={styles.cardCopy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemMeta}>{item.itemCount} items</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.subtext} />
            </Pressable>
          )}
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
                    <Text style={styles.sheetTitle}>Edit List</Text>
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
                    <Text style={styles.sheetTitle}>New List</Text>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="Title"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <TextInput
                      multiline
                      value={itemText}
                      onChangeText={setItemText}
                      placeholder="Items, one per line"
                      placeholderTextColor={colors.subtext}
                      style={[styles.input, styles.multilineInput]}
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
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 90,
    gap: 10,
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
  iconCircle: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  cardCopy: {
    flex: 1,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  itemMeta: {
    color: colors.subtext,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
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
  sheetTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 14,
  },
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
  multilineInput: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 18,
    paddingVertical: 12,
  },
  saveButtonText: {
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
