import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from 'expo-router';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  exportDatabaseJson,
  getSettings,
  importDatabaseJson,
  updateSetting,
} from '../src/db';
import type { MeboxSettings } from '../src/types';

const colors = {
  background: '#1a1f35',
  panel: '#252b42',
  text: '#ffffff',
  subtext: '#8892a4',
  accent: '#a78bfa',
  orange: '#ff8c42',
  border: 'rgba(255,255,255,0.08)',
};

export default function SettingsScreen() {
  const [settings, setSettings] = useState<MeboxSettings>({
    userName: 'MeBox User',
    defaultReminderAdvance: '10 minutes',
  });
  const [editing, setEditing] = useState<keyof MeboxSettings | null>(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setSettings(await getSettings());
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings]),
  );

  const openEdit = useCallback((key: keyof MeboxSettings) => {
    setEditing(key);
    setDraft(settings[key]);
  }, [settings]);

  const saveEdit = useCallback(async () => {
    if (!editing) {
      return;
    }
    await updateSetting(editing, draft.trim() || settings[editing]);
    setEditing(null);
    await loadSettings();
  }, [draft, editing, loadSettings, settings]);

  const handleExport = useCallback(async () => {
    const data = await exportDatabaseJson();
    const uri = `${FileSystem.cacheDirectory}mebox-export-${Date.now()}.json`;
    await FileSystem.writeAsStringAsync(uri, JSON.stringify(data, null, 2));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/json',
        dialogTitle: 'Export MeBox Data',
      });
    }
    setStatus('Export file created.');
  }, []);

  const handleImport = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type: 'application/json',
    });
    if (result.canceled || !result.assets[0]) {
      return;
    }
    const json = await FileSystem.readAsStringAsync(result.assets[0].uri);
    await importDatabaseJson(JSON.parse(json));
    setStatus('Import complete.');
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Settings</Text>

        <Section title="Account">
          <SettingRow
            icon="person"
            label="User name"
            value={settings.userName}
            onPress={() => openEdit('userName')}
          />
        </Section>

        <Section title="Data">
          <ActionRow icon="download" label="Export Data (JSON)" onPress={handleExport} />
          <ActionRow icon="cloud-upload" label="Import Data" onPress={handleImport} />
        </Section>

        <Section title="Reminder Advance">
          <SettingRow
            icon="alarm"
            label="Default alert"
            value={settings.defaultReminderAdvance}
            onPress={() => openEdit('defaultReminderAdvance')}
          />
        </Section>

        <Section title="Information">
          <SettingRow icon="information-circle" label="Version" value="1.0.0" />
        </Section>

        {status ? <Text style={styles.status}>{status}</Text> : null}
      </ScrollView>

      <Modal transparent visible={Boolean(editing)} animationType="fade">
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}>
          <Pressable style={styles.sheet}>
            <Text style={styles.sheetTitle}>Edit</Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Value"
              placeholderTextColor={colors.subtext}
              style={styles.input}
            />
            <Pressable onPress={saveEdit} style={styles.saveButton}>
              <Text style={styles.saveButtonText}>Save</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.panel}>{children}</View>
    </View>
  );
}

function SettingRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </Pressable>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.orange} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.subtext} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  title: { color: colors.text, fontSize: 28, fontWeight: '900', marginBottom: 18 },
  section: { marginBottom: 18 },
  sectionTitle: {
    color: colors.subtext,
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowLabel: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '800' },
  rowValue: { color: colors.subtext, flexShrink: 1, fontSize: 13, fontWeight: '700' },
  status: { color: colors.subtext, fontSize: 13, fontWeight: '700', marginTop: 4 },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  sheet: { backgroundColor: colors.panel, borderRadius: 24, padding: 16 },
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
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 18,
    paddingVertical: 12,
  },
  saveButtonText: { color: colors.text, fontSize: 15, fontWeight: '900' },
});
