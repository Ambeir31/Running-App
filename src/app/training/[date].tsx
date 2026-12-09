import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keyOf } from '@/domain/progress';
import { estMinutes, whyText } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { amountText, hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill, Stat } from '@/ui/components';
import { LogModal } from '@/ui/LogModal';
import { colors } from '@/ui/theme';

export default function TrainingDetail() {
  const { date, type } = useLocalSearchParams<{ date: string; type?: string }>();
  const { sessionsByDate, logs, logRun, removeLog, weeks, fitness } = usePlan();
  const [logging, setLogging] = useState(false);
  const all = Object.values(sessionsByDate).flat();
  const x = all.find((s) => s.origDate === date && (!type || s.type === type));

  const log = x ? logs[keyOf(x)] : undefined;
  const phase = x ? weeks.find((w) => w.sessions.some((q) => q.date === x.origDate && q.type === x.type))?.phase : undefined;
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
                <Stat label={x.type === 'runwalk' ? 'Duur' : 'Afstand'} value={amountText(x)} />
                <Stat label="Tempo (indicatief)" value={paceText(x)} />
                <Stat label="Hartslag" value={hrText(x, fitness.maxHr)} />
                <Stat label="Soort" value={TYPE_LABEL[x.type]} />
              </View>
            )}
            <Text style={s.note}>{x.type === 'strength' ? '' : x.note}</Text>
            {(x.type === 'easy' || x.type === 'long') && fitness.maxHr ? <Text style={s.note}>Hartslag gaat voor tempo: voel je dat je boven het plafond komt, loop dan trager.</Text> : null}
            {x.exercises && (
              <Card style={{ marginTop: 16 }}>
                {x.exercises.map((e) => <Text key={e} style={s.ex}>• {e}</Text>)}
              </Card>
            )}
            <Text style={s.note}>{whyText(x.type, phase)}</Text>
            <Pill solid label={log ? `Gelogd: ${log.km ? log.km + ' km · ' : ''}${log.minutes} min (aanpassen)` : 'Gedaan ✓ loggen'} style={{ marginTop: 20 }} onPress={() => setLogging(true)} />
            <Pill label="Feedback na de training" style={{ marginTop: 12 }} onPress={() => router.push(`/feedback?date=${x.date}`)} />
            <LogModal visible={logging} title={`${TYPE_LABEL[x.type]} · ${prettyDate(x.date)}`} strength={x.type === 'strength'} planned={{ km: x.km, minutes: estMinutes(x) }} existing={log} keyId={keyOf(x)} dateIso={todayIso() < x.origDate ? x.origDate : todayIso()} onSave={logRun} onRemove={() => removeLog(keyOf(x))} onClose={() => setLogging(false)} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  kicker: { color: colors.muted, fontSize: 14, fontWeight: '700', textTransform: 'capitalize', marginTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  note: { color: colors.text, fontSize: 16, marginTop: 14 },
  ex: { color: colors.text, fontSize: 16, marginVertical: 4 },
});
