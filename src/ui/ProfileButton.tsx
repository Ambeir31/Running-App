import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { AVATAR_TINTS, colors, shadow } from '@/ui/theme';

/** Avatar in the top-right corner of every tab; opens a small menu with "Wissel profiel". */
export function ProfileButton() {
  const { profiles, activeId, openPicker } = usePlan();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const i = Math.max(0, profiles.findIndex((p) => p.id === activeId));
  const name = profiles[i]?.name ?? '';
  const tint = AVATAR_TINTS[i % AVATAR_TINTS.length];
  const light = tint === '#C8F53C';
  const top = insets.top + 10;

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Profiel ${name}, wissel profiel`} style={[s.btn, { top, backgroundColor: tint }]}>
        <Text style={[s.initial, { color: light ? colors.accentDark : '#fff' }]}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          <View style={[s.menu, { top: top + 48 }]}>
            <Text style={s.who}>{name}</Text>
            <Pill solid label="Wissel profiel" style={{ marginTop: 10 }} onPress={() => { setOpen(false); openPicker(); }} />
            <Pill label="Profielen beheren" style={{ marginTop: 8 }} onPress={() => { setOpen(false); router.push('/profiles?beheer=1'); openPicker(); }} />
            <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setOpen(false)} />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  btn: { position: 'absolute', right: 18, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.25)', zIndex: 20 },
  initial: { fontSize: 22, fontFamily: 'BarlowCondensed_800ExtraBold_Italic' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  menu: { position: 'absolute', right: 18, width: 230, backgroundColor: colors.bg, borderRadius: 20, padding: 16, ...shadow },
  who: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
});
