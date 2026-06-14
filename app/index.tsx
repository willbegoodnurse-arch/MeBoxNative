import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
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

import {
  createAnnouncement,
  createFileItem,
  createLink,
  createNote,
  createRecurringExpense,
  deleteItem,
  getChatItems,
  updateItem,
} from '../src/db';
import { getItemPrimaryText } from '../src/itemPresentation';
import { classifyComposerText } from '../src/messageComposer';
import type { InboxItem, ItemType } from '../src/types';

type SheetKind =
  | 'more'
  | 'attach'
  | 'voice'
  | 'notification'
  | 'fixed'
  | 'itemActions'
  | 'editItem'
  | null;

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  panelStrong: '#303754',
  text: '#ffffff',
  subtext: '#8892a4',
  orange: '#ff8c42',
  purple: '#a78bfa',
  border: 'rgba(255,255,255,0.08)',
};

const bubbleColors: Record<ItemType, string> = {
  note: '#ff6b6b',
  todo: '#ff8c42',
  link: '#00d4aa',
  list: '#4ecdc4',
  file: '#4f8cff',
  announcement: '#a78bfa',
  recurring_expense: '#ffd93d',
};

function bubbleTextColor(type: ItemType) {
  return type === 'recurring_expense' || type === 'link' || type === 'list'
    ? '#101426'
    : colors.text;
}

function formatTime(createdAt: string) {
  return new Date(createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDetail(item: InboxItem) {
  if (item.type === 'link') {
    return typeof item.detail?.url === 'string' ? item.detail.url : null;
  }

  if (item.type === 'file') {
    return typeof item.detail?.source === 'string' ? item.detail.source : 'file';
  }

  return null;
}

function getAttachmentIcon(source: string | null) {
  if (source === 'Recording' || source === 'Audio file') {
    return 'musical-notes' as const;
  }

  if (source === 'File') {
    return 'document' as const;
  }

  return 'image' as const;
}

function isImageAttachment(item: InboxItem) {
  const source = typeof item.detail?.source === 'string' ? item.detail.source : '';
  return item.type === 'file' && ['Camera', 'Photo', 'Scan'].includes(source);
}

function parseFixedFields(name: string, amount: string, currency: string, billingDay: string) {
  const parsedAmount = Number(amount);
  const parsedDay = Number(billingDay);

  return {
    name: name.trim(),
    amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
    currency: currency.trim() || 'KRW',
    billingDay: Number.isFinite(parsedDay)
      ? Math.min(31, Math.max(1, Math.round(parsedDay)))
      : 1,
  };
}

export default function ChatScreen() {
  const listRef = useRef<FlatList<InboxItem>>(null);
  const searchAnim = useRef(new Animated.Value(-96)).current;
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [text, setText] = useState('');
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [matchIndex, setMatchIndex] = useState(-1);
  const [highlightedId, setHighlightedId] = useState<number | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [notificationTitle, setNotificationTitle] = useState('');
  const [notificationBody, setNotificationBody] = useState('');
  const [fixedName, setFixedName] = useState('');
  const [fixedAmount, setFixedAmount] = useState('');
  const [fixedCurrency, setFixedCurrency] = useState('KRW');
  const [fixedDay, setFixedDay] = useState('1');
  const [recording, setRecording] = useState(false);
  const [actionItem, setActionItem] = useState<InboxItem | null>(null);
  const [editText, setEditText] = useState('');

  const loadItems = useCallback(async () => {
    const chatItems = await getChatItems();
    setItems([...chatItems].reverse());
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    const animation = Animated.timing(searchAnim, {
      toValue: searchOpen ? 0 : -72,
      duration: 180,
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !searchOpen) {
        setSearchVisible(false);
      }
    });
  }, [searchAnim, searchOpen]);

  const matchingIndexes = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return items.reduce<number[]>((matches, item, index) => {
      const haystack = `${getItemPrimaryText(item)} ${formatDetail(item) ?? ''}`.toLowerCase();
      return haystack.includes(query) ? [...matches, index] : matches;
    }, []);
  }, [items, searchText]);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const openSearch = useCallback(() => {
    setSearchVisible(true);
    setSearchOpen(true);
    setMatchIndex(-1);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchText('');
    setHighlightedId(null);
    setMatchIndex(-1);
  }, []);

  const jumpToNextMatch = useCallback(() => {
    if (!matchingIndexes.length) {
      setHighlightedId(null);
      return;
    }

    const nextMatch = (matchIndex + 1) % matchingIndexes.length;
    const itemIndex = matchingIndexes[nextMatch];
    setMatchIndex(nextMatch);
    setHighlightedId(items[itemIndex]?.id ?? null);
    listRef.current?.scrollToIndex({
      index: itemIndex,
      animated: true,
      viewPosition: 0.15,
    });
  }, [items, matchIndex, matchingIndexes]);

  const handleSend = useCallback(async () => {
    const cleanText = text.trim();
    if (!cleanText) {
      return;
    }

    const intent = classifyComposerText(cleanText);
    const item = intent.type === 'link' ? await createLink(intent.value) : await createNote(intent.value);
    setItems((current) => [...current, item]);
    setText('');
    scrollToEnd();
  }, [scrollToEnd, text]);

  const openItemActions = useCallback((item: InboxItem) => {
    setActionItem(item);
    setEditText(getItemPrimaryText(item));
    setSheet('itemActions');
  }, []);

  const handleDeleteItem = useCallback(async () => {
    if (!actionItem) {
      return;
    }
    await deleteItem(actionItem.id);
    setItems((current) => current.filter((item) => item.id !== actionItem.id));
    setActionItem(null);
    setSheet(null);
  }, [actionItem]);

  const handleEditItem = useCallback(async () => {
    if (!actionItem || !editText.trim()) {
      return;
    }
    await updateItem(actionItem.id, actionItem.type, editText.trim());
    await loadItems();
    setActionItem(null);
    setSheet(null);
  }, [actionItem, editText, loadItems]);

  const saveFile = useCallback(
    async (name: string, uri: string, mimeType: string | null, source: string) => {
      const item = await createFileItem(name, uri, mimeType, source);
      setItems((current) => [...current, item]);
      setSheet(null);
      scrollToEnd();
    },
    [scrollToEnd],
  );

  const pickCamera = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets[0]) {
      await saveFile('Camera photo', result.assets[0].uri, result.assets[0].mimeType ?? null, 'Camera');
    }
  }, [saveFile]);

  const pickImage = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (!result.canceled && result.assets[0]) {
      await saveFile('Photo', result.assets[0].uri, result.assets[0].mimeType ?? null, 'Photo');
    }
  }, [saveFile]);

  const pickDocument = useCallback(async (type = '*/*', source = 'File') => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      await saveFile(asset.name, asset.uri, asset.mimeType ?? null, source);
    }
  }, [saveFile]);

  const startRecording = useCallback(async () => {
    const permission = await Audio.requestPermissionsAsync();
    if (!permission.granted) {
      return;
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });
    const { recording: nextRecording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY,
    );
    recordingRef.current = nextRecording;
    setRecording(true);
    setSheet(null);
  }, []);

  const stopRecording = useCallback(async () => {
    const activeRecording = recordingRef.current;
    if (!activeRecording) {
      return;
    }
    await activeRecording.stopAndUnloadAsync();
    const uri = activeRecording.getURI();
    recordingRef.current = null;
    setRecording(false);
    if (uri) {
      await saveFile('Audio recording', uri, 'audio/m4a', 'Recording');
    }
  }, [saveFile]);

  const saveNotification = useCallback(async () => {
    const title = notificationTitle.trim();
    const body = notificationBody.trim();
    if (!title && !body) {
      return;
    }
    await createAnnouncement(title || body, body || title);
    setNotificationTitle('');
    setNotificationBody('');
    setSheet(null);
  }, [notificationBody, notificationTitle]);

  const saveFixed = useCallback(async () => {
    const fixed = parseFixedFields(fixedName, fixedAmount, fixedCurrency, fixedDay);
    if (!fixed.name) {
      return;
    }
    await createRecurringExpense(fixed.name, fixed.amount, fixed.currency, fixed.billingDay);
    setFixedName('');
    setFixedAmount('');
    setFixedCurrency('KRW');
    setFixedDay('1');
    setSheet(null);
  }, [fixedAmount, fixedCurrency, fixedDay, fixedName]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 72 : 0}
        style={styles.screen}
      >
        <View style={styles.header}>
          <Pressable
            onPress={openSearch}
            style={styles.iconButton}
          >
            <Ionicons name="search" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>MeBox</Text>
          <Pressable onPress={() => setSheet('more')} style={styles.iconButton}>
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
          </Pressable>
        </View>

        <View style={[styles.searchSlot, !searchVisible && styles.searchSlotClosed]}>
          {searchVisible ? (
            <Animated.View
              style={[styles.searchBar, { transform: [{ translateY: searchAnim }] }]}
            >
              <TextInput
                autoCapitalize="none"
                returnKeyType="search"
                value={searchText}
                onChangeText={(value) => {
                  setSearchText(value);
                  setMatchIndex(-1);
                }}
                onSubmitEditing={jumpToNextMatch}
                placeholder="Search messages..."
                placeholderTextColor={colors.subtext}
                style={styles.searchInput}
              />
              <Pressable onPress={closeSearch} style={styles.searchClose}>
                <Ionicons name="close" size={19} color={colors.text} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={items.length ? styles.listContent : styles.emptyContent}
          onContentSizeChange={scrollToEnd}
          onScrollToIndexFailed={({ index }) => {
            setTimeout(() => listRef.current?.scrollToIndex({ index, animated: true }), 100);
          }}
          ListEmptyComponent={<Text style={styles.emptyText}>Type a message to save it.</Text>}
          renderItem={({ item }) => {
            const detail = formatDetail(item);
            const textColor = bubbleTextColor(item.type);
            const highlighted = highlightedId === item.id;
            return (
              <View style={styles.messageRow}>
                <Pressable
                  onLongPress={() => openItemActions(item)}
                  style={[
                    styles.itemBubble,
                    { backgroundColor: bubbleColors[item.type] },
                    item.type === 'file' && styles.attachmentBubble,
                    highlighted && styles.highlightedBubble,
                  ]}
                >
                  {item.type === 'file' ? (
                    <View style={styles.attachmentContent}>
                      <View style={styles.attachmentIconCircle}>
                        {isImageAttachment(item) && typeof item.detail?.uri === 'string' ? (
                          <Image source={{ uri: item.detail.uri }} style={styles.attachmentThumb} />
                        ) : (
                          <Ionicons
                            name={getAttachmentIcon(detail)}
                            size={21}
                            color={colors.text}
                          />
                        )}
                      </View>
                      <View style={styles.attachmentCopy}>
                        <Text style={styles.attachmentTitle}>{getItemPrimaryText(item)}</Text>
                        {detail ? <Text style={styles.attachmentLabel}>{detail}</Text> : null}
                      </View>
                    </View>
                  ) : (
                    <>
                      <Text style={[styles.itemText, { color: textColor }]}>
                        {getItemPrimaryText(item)}
                      </Text>
                      {detail ? (
                        <Text style={[styles.itemDetail, { color: textColor }]}>{detail}</Text>
                      ) : null}
                    </>
                  )}
                </Pressable>
                <Text style={styles.itemTime}>{formatTime(item.createdAt)}</Text>
              </View>
            );
          }}
        />

        {recording ? (
          <View style={styles.recordingPill}>
            <Text style={styles.recordingText}>Recording...</Text>
            <Pressable onPress={stopRecording} style={styles.stopButton}>
              <Text style={styles.stopText}>Stop</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.composerArea}>
          <View style={styles.composer}>
            <Pressable onPress={() => setSheet('attach')} style={styles.clipButton}>
              <Ionicons name="attach" size={24} color={colors.subtext} />
            </Pressable>
            <TextInput
              multiline
              value={text}
              onChangeText={setText}
              placeholder="Type a message..."
              placeholderTextColor={colors.subtext}
              style={styles.input}
            />
            <Pressable
              onPress={text.trim() ? handleSend : () => setSheet('voice')}
              style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}
            >
              <Ionicons name={text.trim() ? 'arrow-up' : 'mic'} size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <Modal transparent visible={Boolean(sheet)} animationType="fade">
          <Pressable style={styles.backdrop} onPress={() => setSheet(null)}>
            <Pressable style={styles.sheet}>
              {sheet === 'more' ? (
                <>
                  <Pressable onPress={() => setSheet('notification')} style={styles.sheetRow}>
                    <Ionicons name="notifications" size={20} color="#a78bfa" />
                    <Text style={styles.sheetRowText}>Notification 추가</Text>
                  </Pressable>
                  <Pressable onPress={() => setSheet('fixed')} style={styles.sheetRow}>
                    <Ionicons name="card" size={20} color="#ffd93d" />
                    <Text style={styles.sheetRowText}>Fixed 추가</Text>
                  </Pressable>
                </>
              ) : null}

              {sheet === 'itemActions' ? (
                <>
                  <Pressable onPress={() => setSheet('editItem')} style={styles.sheetRow}>
                    <Ionicons name="create" size={20} color="#4f8cff" />
                    <Text style={styles.sheetRowText}>Edit</Text>
                  </Pressable>
                  <Pressable onPress={handleDeleteItem} style={styles.sheetRow}>
                    <Ionicons name="trash" size={20} color="#ff6b6b" />
                    <Text style={styles.sheetRowText}>Delete</Text>
                  </Pressable>
                  <Pressable onPress={() => setSheet(null)} style={styles.sheetRow}>
                    <Ionicons name="close" size={20} color={colors.subtext} />
                    <Text style={styles.sheetRowText}>Cancel</Text>
                  </Pressable>
                </>
              ) : null}

              {sheet === 'editItem' ? (
                <FormSheet title="Edit">
                  <TextInput
                    multiline
                    value={editText}
                    onChangeText={setEditText}
                    placeholder="Text"
                    placeholderTextColor={colors.subtext}
                    style={[styles.formInput, styles.multilineInput]}
                  />
                  <Pressable onPress={handleEditItem} style={styles.saveButton}>
                    <Text style={styles.saveButtonText}>Save</Text>
                  </Pressable>
                </FormSheet>
              ) : null}

              {sheet === 'attach' ? (
                <View style={styles.actionGrid}>
                  <ActionCircle label="Camera" icon="camera" color="#4f8cff" onPress={pickCamera} />
                  <ActionCircle label="Photo" icon="image" color="#00d4aa" onPress={pickImage} />
                  <ActionCircle label="Scan" icon="scan" color="#ff8c42" onPress={pickCamera} />
                  <ActionCircle
                    label="File"
                    icon="document"
                    color="#a78bfa"
                    onPress={() => pickDocument('*/*', 'File')}
                  />
                </View>
              ) : null}

              {sheet === 'voice' ? (
                <View style={styles.actionGrid}>
                  <ActionCircle label="Record" icon="mic" color="#ff6b6b" onPress={startRecording} />
                  <ActionCircle
                    label="File"
                    icon="folder"
                    color="#4f8cff"
                    onPress={() => pickDocument('audio/*', 'Audio file')}
                  />
                </View>
              ) : null}

              {sheet === 'notification' ? (
                <FormSheet title="Notification">
                  <TextInput
                    value={notificationTitle}
                    onChangeText={setNotificationTitle}
                    placeholder="Title"
                    placeholderTextColor={colors.subtext}
                    style={styles.formInput}
                  />
                  <TextInput
                    multiline
                    value={notificationBody}
                    onChangeText={setNotificationBody}
                    placeholder="Body"
                    placeholderTextColor={colors.subtext}
                    style={[styles.formInput, styles.multilineInput]}
                  />
                  <Pressable onPress={saveNotification} style={styles.saveButton}>
                    <Text style={styles.saveButtonText}>Save</Text>
                  </Pressable>
                </FormSheet>
              ) : null}

              {sheet === 'fixed' ? (
                <FormSheet title="Fixed">
                  <TextInput
                    value={fixedName}
                    onChangeText={setFixedName}
                    placeholder="Name"
                    placeholderTextColor={colors.subtext}
                    style={styles.formInput}
                  />
                  <TextInput
                    keyboardType="numeric"
                    value={fixedAmount}
                    onChangeText={setFixedAmount}
                    placeholder="Amount"
                    placeholderTextColor={colors.subtext}
                    style={styles.formInput}
                  />
                  <View style={styles.formRow}>
                    <TextInput
                      value={fixedCurrency}
                      onChangeText={setFixedCurrency}
                      placeholder="Currency"
                      placeholderTextColor={colors.subtext}
                      style={[styles.formInput, styles.formHalf]}
                    />
                    <TextInput
                      keyboardType="numeric"
                      value={fixedDay}
                      onChangeText={setFixedDay}
                      placeholder="Day"
                      placeholderTextColor={colors.subtext}
                      style={[styles.formInput, styles.formHalf]}
                    />
                  </View>
                  <Pressable onPress={saveFixed} style={styles.saveButton}>
                    <Text style={styles.saveButtonText}>Save</Text>
                  </Pressable>
                </FormSheet>
              ) : null}
            </Pressable>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ActionCircle({
  label,
  icon,
  color,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionItem}>
      <View style={[styles.actionCircle, { backgroundColor: color }]}>
        <Ionicons name={icon} size={24} color={colors.text} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

function FormSheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text style={styles.formTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    zIndex: 3,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: 18,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  title: { color: colors.text, fontSize: 27, fontWeight: '900' },
  searchBar: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: 20,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchSlot: {
    height: 58,
    overflow: 'hidden',
    paddingHorizontal: 16,
    zIndex: 1,
  },
  searchSlotClosed: {
    height: 0,
  },
  searchInput: { color: colors.text, flex: 1, fontSize: 15, minHeight: 34 },
  searchClose: { alignItems: 'center', height: 34, justifyContent: 'center', width: 34 },
  listContent: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 18 },
  emptyContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: colors.subtext, fontSize: 15 },
  messageRow: { alignItems: 'flex-end', marginBottom: 8 },
  itemBubble: {
    borderRadius: 18,
    maxWidth: '82%',
    minWidth: 96,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  attachmentBubble: {
    backgroundColor: colors.panelStrong,
    minWidth: 210,
  },
  attachmentContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  attachmentIconCircle: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 40,
  },
  attachmentThumb: {
    height: 40,
    width: 40,
  },
  attachmentCopy: {
    flex: 1,
  },
  attachmentTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  attachmentLabel: {
    color: colors.subtext,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  highlightedBubble: {
    borderColor: colors.text,
    borderWidth: 2,
  },
  itemText: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  itemDetail: { fontSize: 13, fontWeight: '700', lineHeight: 18, marginTop: 5, opacity: 0.74 },
  itemTime: {
    color: colors.subtext,
    fontSize: 11,
    marginTop: 5,
    paddingRight: 4,
    textAlign: 'right',
  },
  recordingPill: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.panel,
    borderRadius: 18,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recordingText: { color: colors.text, fontSize: 13, fontWeight: '800' },
  stopButton: { backgroundColor: '#ff6b6b', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  stopText: { color: colors.text, fontSize: 12, fontWeight: '900' },
  composerArea: {
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
  },
  composer: {
    alignItems: 'flex-end',
    backgroundColor: colors.panel,
    borderRadius: 24,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  clipButton: { alignItems: 'center', height: 38, justifyContent: 'center', minWidth: 38 },
  input: {
    color: colors.text,
    flex: 1,
    fontSize: 16,
    maxHeight: 112,
    minHeight: 38,
    paddingHorizontal: 2,
    paddingTop: Platform.OS === 'ios' ? 9 : 6,
    paddingBottom: 6,
  },
  roundButton: {
    alignItems: 'center',
    backgroundColor: colors.orange,
    borderRadius: 19,
    height: 38,
    justifyContent: 'center',
    width: 42,
  },
  pressed: { opacity: 0.75 },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  sheet: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
  },
  sheetRow: {
    alignItems: 'center',
    borderRadius: 16,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  sheetRowText: { color: colors.text, fontSize: 16, fontWeight: '800' },
  actionGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  actionItem: { alignItems: 'center', gap: 8, minWidth: 68 },
  actionCircle: {
    alignItems: 'center',
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  actionLabel: { color: colors.text, fontSize: 12, fontWeight: '800' },
  formTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginBottom: 14 },
  formInput: {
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
  multilineInput: { minHeight: 90, textAlignVertical: 'top' },
  formRow: { flexDirection: 'row', gap: 10 },
  formHalf: { flex: 1 },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.orange,
    borderRadius: 18,
    paddingVertical: 12,
  },
  saveButtonText: { color: colors.text, fontSize: 15, fontWeight: '900' },
});
