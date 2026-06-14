import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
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

import { createLink, deleteItem, getLinkItems, updateLinkItem } from '../src/db';
import type { LinkItem } from '../src/types';

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  text: '#ffffff',
  subtext: '#8892a4',
  accent: '#00d4aa',
  border: 'rgba(255,255,255,0.08)',
};

function normalizeUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default function LinksScreen() {
  const [items, setItems] = useState<LinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<'create' | 'actions' | 'edit' | null>(null);
  const [selectedItem, setSelectedItem] = useState<LinkItem | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    const links = await getLinkItems();
    setItems(links);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems]),
  );

  const handleOpen = useCallback(async (url: string) => {
    await Linking.openURL(normalizeUrl(url));
  }, []);

  const handleSave = useCallback(async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl) {
      return;
    }
    await createLink(cleanUrl, title.trim() || undefined);
    setUrl('');
    setTitle('');
    setSheet(null);
    await loadItems();
  }, [loadItems, title, url]);

  const openActions = useCallback((item: LinkItem) => {
    setSelectedItem(item);
    setEditUrl(item.url);
    setEditTitle(item.title ?? '');
    setSheet('actions');
  }, []);

  const handleEdit = useCallback(async () => {
    if (!selectedItem || !editUrl.trim()) {
      return;
    }
    await updateLinkItem(selectedItem.id, editUrl.trim(), editTitle.trim() || undefined);
    setSheet(null);
    await loadItems();
  }, [editTitle, editUrl, loadItems, selectedItem]);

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
        <Text style={styles.title}>Links</Text>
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
          ListEmptyComponent={<Text style={styles.emptyText}>No links yet</Text>}
          renderItem={({ item }) => (
            <Pressable
              onLongPress={() => openActions(item)}
              onPress={() => handleOpen(item.url)}
              style={styles.card}
            >
              <View style={styles.iconCircle}>
                <Ionicons name="link" size={19} color={colors.background} />
              </View>
              <View style={styles.cardCopy}>
                <Text style={styles.itemTitle}>{item.title || item.url}</Text>
                <Text style={styles.itemUrl} numberOfLines={1}>
                  {item.url}
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.subtext} />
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
                    <Text style={styles.sheetTitle}>Edit Link</Text>
                    <TextInput
                      autoCapitalize="none"
                      value={editUrl}
                      onChangeText={setEditUrl}
                      placeholder="URL"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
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
                    <Text style={styles.sheetTitle}>New Link</Text>
                    <TextInput
                      autoCapitalize="none"
                      value={url}
                      onChangeText={setUrl}
                      placeholder="URL"
                      placeholderTextColor={colors.subtext}
                      style={styles.input}
                    />
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="Title"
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
  itemUrl: {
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
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 18,
    paddingVertical: 12,
  },
  saveButtonText: {
    color: colors.background,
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
