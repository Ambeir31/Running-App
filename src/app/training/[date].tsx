import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keyOf } from '@/domain/progress';
import { estMinutes, fmtDur, PHASE_LABEL, whyText } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { amountText, asDone, hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { usePlan } from '@/state/PlanContext';
import { Chip, Heading } from '@/ui/components';
import { SwapIcon, TabIcon } from '@/ui/icons';
import { LogModal } from '@/ui/LogModal';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Tile, TileGrid, TileLabel, TileSub, TileValue } from '@/ui/Tile';
import { colors, radius } from '@/ui/theme';

/** One training: what, how hard, why, and one button to log it (the log sheet also asks how it felt). */
export default function TrainingDetail() {
  const { date, type } = useLocalSearchParams<{ date: string; type?: string }>();
  const { sessionsByDate, logs, logRun, removeLog, weeks, fitness } = usePlan();
  const [logging, setLogging] = useState(false);
  const all = Object.values(sessionsByDate).flat();
  const found = all.find((s) => s.origDate === date && (!type || s.type === type));
  const log = found ? logs[keyOf(found)] : undefined;
  const x = found && asDone(found, log); // logged km/minutes replace the planned ones
  const phase = x ? weeks.find((w) => w.sessions.some((q) => q.date === x.origDate && q.type === x.type))?.phase : undefined;
  const today = todayIso();
  const run = x && x.type !== 'strength' && x.type !== 'rest';
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        {!x ? <ScreenHeader title="Training niet gevonden" /> : (
          <>
            <ScreenHeader kicker={prettyDate(x.date)} title={x.type === 'strength' ? x.note : TYPE_LABEL[x.type]} />
            <View style={s.hero}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {phase ? <Chip tone="dark" label={phase === 'start' ? 'Start to Run' : `${PHASE_LABEL[phase]}fase`} /> : null}
                {x.date === today ? <Chip tone="lime" label="Vandaag" /> : null}
                {log ? <Chip tone="dark" label="✓" /> : null}
              </View>
              {x.type !== 'strength' ? (
                <Text style={s.big}>{amountText(x).replace(/\s*(km|min)$/, '')}<Text style={s.unit}> {/min$/.test(amountText(x)) ? 'min' : 'km'}</Text></Text>
              ) : <Text style={s.big}>{fmtDur(estMinutes(x))}</Text>}
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 18 }}>
                <Pressable onPress={() => setLogging(true)} accessibilityRole="button" style={({ pressed }) => [s.logBtn, pressed && { opacity: 0.85 }]}>
                  <View style={s.logIc}><SwapIcon name={log ? 'check' : 'arrow'} color="#FFFFFF" size={18} weight="600" /></View>
                  <Text style={s.logTxt} numberOfLines={1}>{log ? `Gelogd · ${log.km ? log.km + ' km · ' : ''}${log.minutes} min` : 'Gedaan? Log het'}</Text>
                </Pressable>
                {run ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Route maken" onPress={() => router.push(`/route?km=${x.km}&type=${x.type}&label=${encodeURIComponent(TYPE_LABEL[x.type])}`)} style={({ pressed }) => [s.round, pressed && { opacity: 0.8 }]}>
                    <TabIcon name="route" color={colors.onHero} size={20} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {x.type !== 'strength' && (
              <TileGrid style={{ marginTop: 12 }}>
                <Tile><TileLabel>Tempo</TileLabel><TileValue size="md">{paceText(x)}</TileValue><TileSub>indicatief</TileSub></Tile>
                <Tile tone="accent"><TileLabel tone="accent">Duur</TileLabel><TileValue size="md" tone="accent">{fmtDur(estMinutes(x))}</TileValue><TileSub tone="accent">ongeveer</TileSub></Tile>
                {hrText(x, fitness.maxHr) !== '—' && <Tile full><TileLabel>Hartslag</TileLabel><TileValue size="md">{hrText(x, fitness.maxHr)}</TileValue><TileSub>gaat voor tempo</TileSub></Tile>}
              </TileGrid>
            )}
            {x.type !== 'strength' && x.note && x.note !== TYPE_LABEL[x.type] ? <TileGrid><Tile full><Text style={s.note}>{x.note}</Text></Tile></TileGrid> : null}
            {x.exercises && (
              <TileGrid><Tile full>
                <Heading size={18}>Oefeningen</Heading>
                {x.exercises.map((e) => <Text key={e} style={s.ex}>{e}</Text>)}
              </Tile></TileGrid>
            )}
            <TileGrid><Tile full>
              <Text style={s.small}>Waarom deze training?</Text>
              <Text style={s.note}>{whyText(x.type, phase)}</Text>
              {(x.type === 'easy' || x.type === 'long') && fitness.maxHr ? <Text style={[s.note, { color: colors.muted, marginTop: 8 }]}>Hartslag gaat voor tempo: kom je boven het plafond, loop dan trager.</Text> : null}
            </Tile></TileGrid>
            <LogModal visible={logging} title={`${TYPE_LABEL[x.type]} · ${prettyDate(x.date)}`} strength={x.type === 'strength'} planned={{ km: x.km, minutes: estMinutes(x) }} existing={log} keyId={keyOf(x)} dateIso={x.date <= today ? x.date : today} onSave={logRun} onRemove={() => removeLog(keyOf(x))} onClose={() => setLogging(false)} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: colors.hero, borderRadius: radius.card, padding: 22, marginTop: 18 },
  big: { color: colors.onHero, fontSize: 68, fontWeight: '200', letterSpacing: -3, marginTop: 14 },
  unit: { fontSize: 20, fontWeight: '500', letterSpacing: 0, color: colors.heroMuted },
  logBtn: { flex: 1, height: 56, borderRadius: 28, backgroundColor: colors.onHero, flexDirection: 'row', alignItems: 'center', padding: 6, gap: 12 },
  logTxt: { color: '#101815', fontWeight: '600', fontSize: 16, flexShrink: 1 },
  logIc: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#101815', alignItems: 'center', justifyContent: 'center' },
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.heroFill, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.heroLine },
  note: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  small: { color: colors.muted, fontSize: 13, marginBottom: 6 },
  ex: { color: colors.text, fontSize: 15.5, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
