import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { colors, shadow } from '@/ui/theme';

/** Top-right on every tab: settings and the profile avatar (in the profile's accent colour). */
export function HeaderButtons() {
  const { profiles, activeId, openPicker } = usePlan();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const name = profiles.find((p) => p.id === activeId)?.name ?? '';
  const top = insets.top + 12;
  return (
    <>
      <View style={[s.row, { top }]} pointerEvents="box-none">
        <Pressable onPress={() => router.push('/instellingen')} accessibilityRole="button" accessibilityLabel="Instellingen" style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}>
          <TabIcon name="settings" color={colors.text} size={20} />
        </Pressable>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Profiel ${name}, wissel profiel`} style={({ pressed }) => [s.btn, s.avatar, pressed && { opacity: 0.8 }]}>
          <Text style={s.initial}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
        </Pressable>
      </View>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          <View style={[s.menu, shadow, { top: top + 52 }]}>
            <Text style={s.who}>{name}</Text>
            <Pill solid label="Wissel profiel" style={{ marginTop: 12 }} onPress={() => { setOpen(false); openPicker(); }} />
            <Pill label="Profielen beheren" style={{ marginTop: 8 }} onPress={() => { setOpen(false); router.push('/profiles?beheer=1'); openPicker(); }} />
            <Pill label="Instellingen" style={{ marginTop: 8 }} onPress={() => { setOpen(false); router.push('/instellingen'); }} />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  row: { position: 'absolute', right: 18, flexDirection: 'row', gap: 8, zIndex: 20 },
  btn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  avatar: { backgroundColor: colors.accent, borderColor: colors.accent },
  initial: { fontSize: 17, fontWeight: '700', color: colors.onAccent },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  menu: { position: 'absolute', right: 18, width: 240, backgroundColor: colors.surface, borderRadius: 24, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  who: { color: colors.text, fontSize: 17, fontWeight: '700' },
});
