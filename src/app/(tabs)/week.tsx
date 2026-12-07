import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prettyDate, todayIso } from '@/lib/dates';
import { TYPE_LABEL } from '@/lib/describe';
import { Placed, usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function WeekScreen() {
  const { weeks, sessionsByDate, moveSession } = usePlan();
  const [moving, setMoving] = useState<Placed | null>(null);
  const today = todayIso();
  const week = weeks.find((w) => w.start <= today && today < new Date(new Date(w.start).getTime() + 7 * 86400000).toISOString().slice(0, 10)) ?? weeks[0];
  const days = Array.from({ length: 7 }, (_, i) => new Date(new Date(week.start).getTime() + i * 86400000).toISOString().slice(0, 10));

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Heading size={44}>Week</Heading>
        <Text style={s.muted}>{week.phase} · doel {week.targetKm} km</Text>
        {days.map((d) => (
          <Card key={d} style={{ marginTop: 10, paddingVertical: 14 }}>
            <Text style={s.day}>{prettyDate(d)}</Text>
            {(sessionsByDate[d] ?? []).length === 0 && <Text style={s.muted}>Rust</Text>}
            {(sessionsByDate[d] ?? []).map((x) => (
              <View key={x.type + x.origDate} style={s.item}>
                <Pressable style={{ flex: 1 }} onPress={() => router.push(`/training/${x.origDate}?type=${x.type}`)}>
                  <Text style={s.title}>{x.type === 'strength' ? x.note : `${TYPE_LABEL[x.type]} · ${x.km} km`}</Text>
                </Pressable>
                {x.type !== 'race' && <Pressable onPress={() => setMoving(x)}><Text style={s.move}>Verplaats</Text></Pressable>}
              </View>
            ))}
          </Card>
        ))}
      </ScrollView>
      <Modal visible={!!moving} transparent animationType="slide" onRequestClose={() => setMoving(null)}>
        <View style={s.sheetWrap}>
          <View style={s.sheet}>
            <Heading size={28}>Verplaats naar</Heading>
            {days.map((d) => (
              <Pill key={d} label={prettyDate(d)} style={{ marginTop: 8 }} onPress={() => { moving && moveSession(moving, d); setMoving(null); }} />
            ))}
            <Pill label="Annuleren" style={{ marginTop: 14, borderColor: colors.muted }} onPress={() => setMoving(null)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 15, marginTop: 4 },
  day: { color: colors.text, fontSize: 17, fontWeight: '700', textTransform: 'capitalize' },
  item: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  title: { color: colors.text, fontSize: 16 },
  move: { color: colors.accent, fontWeight: '700', padding: 8 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: colors.bg, padding: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '85%' },
});
