import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prettyDate } from '@/lib/dates';
import { hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill, Stat } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function TrainingDetail() {
  const { date, type } = useLocalSearchParams<{ date: string; type?: string }>();
  const { sessionsByDate } = usePlan();
  const all = Object.values(sessionsByDate).flat();
  const x = all.find((s) => s.origDate === date && (!type || s.type === type));

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Pill label="‹ Terug" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8 }} />
        {!x ? <Heading>Training niet gevonden</Heading> : (
          <>
            <Text style={s.kicker}>{prettyDate(x.date)}</Text>
            <Heading size={44}>{x.type === 'strength' ? x.note : TYPE_LABEL[x.type]}</Heading>
            {x.type !== 'strength' && (
              <View style={s.grid}>
                <Stat label="Afstand" value={`${x.km} km`} />
                <Stat label="Tempo (indicatief)" value={paceText(x)} />
                <Stat label="Hartslag" value={hrText(x)} />
                <Stat label="Soort" value={TYPE_LABEL[x.type]} />
              </View>
            )}
            <Text style={s.note}>{x.type === 'strength' ? '' : x.note}</Text>
            {x.type === 'easy' || x.type === 'long' ? <Text style={s.note}>Hartslag gaat voor tempo: voel je dat je boven het plafond komt, loop dan trager.</Text> : null}
            {x.exercises && (
              <Card style={{ marginTop: 16 }}>
                {x.exercises.map((e) => <Text key={e} style={s.ex}>• {e}</Text>)}
              </Card>
            )}
            <Pill solid label="Feedback na de training" style={{ marginTop: 20 }} onPress={() => router.push(`/feedback?date=${x.date}`)} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  kicker: { color: colors.muted, fontSize: 14, fontWeight: '600', textTransform: 'capitalize', marginTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  note: { color: colors.text, fontSize: 16, marginTop: 14 },
  ex: { color: colors.text, fontSize: 16, marginVertical: 4 },
});
