import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { daysUntil, prettyDate, todayIso } from '@/lib/dates';
import { hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill, Stat } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function Today() {
  const { sessionsByDate, goal, weeks } = usePlan();
  const today = todayIso();
  const todays = sessionsByDate[today] ?? [];
  const upcoming = Object.keys(sessionsByDate).filter((d) => d > today).sort().slice(0, 6);
  const run = todays.find((x) => x.type !== 'strength');
  const week = weeks[0];

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={s.kicker}>{goal.name} · nog {daysUntil(goal.raceDate)} dagen</Text>
        <Heading size={44}>Training van vandaag</Heading>
        <Text style={s.date}>{prettyDate(today)}</Text>

        {todays.length === 0 && (
          <Card style={{ marginTop: 20 }}><Heading size={28}>Rustdag</Heading><Text style={s.muted}>Geen training gepland. Herstel is ook training.</Text></Card>
        )}

        {todays.map((x) => (
          <Card key={x.type + x.origDate} dark style={{ marginTop: 20 }}>
            <Text style={[s.kicker, { color: colors.onAccent, opacity: 0.8 }]}>{TYPE_LABEL[x.type]}</Text>
            <Text style={s.big}>{x.type === 'strength' ? x.note : x.km ? `${x.km} km` : x.note}</Text>
            {x.type !== 'strength' && (
              <View style={s.row}>
                <Stat dark label="Tempo (indicatief)" value={paceText(x)} />
                <Stat dark label="Hartslag" value={hrText(x)} />
              </View>
            )}
            {x.exercises && <Text style={{ color: colors.onAccent, marginTop: 12 }}>{x.exercises.length} oefeningen</Text>}
            <View style={{ gap: 10, marginTop: 16 }}>
              <Pill light label="Bekijk training" onPress={() => router.push(`/training/${x.origDate}?type=${x.type}`)} />
              {x.type !== 'strength' && <Pill onDark label="Route maken" onPress={() => router.push(`/route?km=${x.km}&type=${x.type}&label=${encodeURIComponent(TYPE_LABEL[x.type])}`)} />}
            </View>
          </Card>
        ))}

        {run && (
          <Pill label="Hoe ging het? Feedback geven" style={{ marginTop: 16 }} onPress={() => router.push(`/feedback?date=${today}`)} />
        )}

        {week && <Text style={[s.kicker, { marginTop: 28 }]}>Deze week · doel {week.targetKm} km</Text>}
        {upcoming.map((d) => (
          <Card key={d} style={{ marginTop: 10, paddingVertical: 14 }}>
            <Text style={s.day}>{prettyDate(d)}</Text>
            <Text style={s.muted}>{sessionsByDate[d].map((x) => (x.type === 'strength' ? 'Kracht' : `${TYPE_LABEL[x.type]} ${x.km} km`)).join(' + ')}</Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 20, paddingBottom: 40 },
  kicker: { color: colors.muted, fontSize: 14, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  date: { color: colors.muted, fontSize: 16, marginTop: 2 },
  big: { color: colors.onAccent, fontSize: 56, fontFamily: 'BarlowCondensed_700Bold', textTransform: 'uppercase', marginTop: 4 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  muted: { color: colors.muted, fontSize: 15, marginTop: 4 },
  day: { color: colors.text, fontSize: 17, fontWeight: '700', textTransform: 'capitalize' },
});
