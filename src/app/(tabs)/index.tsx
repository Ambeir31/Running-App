import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtMin } from '@/domain/agenda';
import { hrZones } from '@/domain/hrzones';
import { keyOf } from '@/domain/progress';
import { daysUntil, prettyDate, todayIso, weekdayShort } from '@/lib/dates';
import { estMinutes, fmtDur, PHASE_LABEL, whyText, ZONES_OF } from '@/lib/coachText';
import { hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { stageText } from '@/domain/startToRun';
import { Placed, usePlan } from '@/state/PlanContext';
import { Bars, BigNumber, Ring, ZoneBar } from '@/ui/charts';
import { Card, Chip, Heading, Kicker, Pill } from '@/ui/components';
import { LogModal } from '@/ui/LogModal';
import { colors } from '@/ui/theme';

const addDays = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);

export default function Today() {
  const { sessionsByDate, goal, weeks, logs, logRun, removeLog, maxHr, fitness } = usePlan();
  const [logging, setLogging] = useState<Placed | null>(null);
  const today = todayIso();
  const todays = sessionsByDate[today] ?? [];
  const week = weeks.find((w) => w.start <= today && today < addDays(w.start, 7));
  const days = week ? Array.from({ length: 7 }, (_, i) => addDays(week.start, i)) : [];
  const zones = hrZones(maxHr);
  const left = daysUntil(goal.raceDate);

  const bars = days.map((d, i) => ({
    label: weekdayShort((i + 1) % 7),
    planned: (sessionsByDate[d] ?? []).reduce((a, x) => a + x.km, 0),
    value: Object.values(logs).filter((l) => l.date === d).reduce((a, l) => a + l.km, 0),
    highlight: d === today,
  }));
  const doneWeek = bars.reduce((a, b) => a + b.value, 0);
  const planWeek = week?.targetKm ?? 0;
  const mainZone = todays.find((x) => ZONES_OF[x.type].length > 0);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Kicker>{prettyDate(today)}</Kicker>
            <Heading size={46}>Vandaag</Heading>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          <Chip label={goal.name ?? 'Doel'} />
          <Chip tone="lime" label={left > 0 ? `nog ${left} dagen` : left === 0 ? 'wedstrijddag!' : 'afgelopen'} />
        </View>

        {todays.length === 0 && (
          <Card dark style={s.hero}>
            <Kicker color="rgba(255,255,255,0.7)">Rustdag</Kicker>
            <Text style={s.restTitle}>Herstel is training</Text>
            <Text style={s.heroText}>Geen sessie vandaag. Slaap goed, eet voldoende en wandel eventueel licht. Morgen sta je weer fris aan de start.</Text>
          </Card>
        )}

        {todays.map((x) => {
          const log = logs[keyOf(x)];
          const strength = x.type === 'strength';
          const mins = estMinutes(x);
          return (
            <Card dark key={x.type + x.origDate} style={s.hero}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Kicker color="rgba(255,255,255,0.75)">{TYPE_LABEL[x.type]}</Kicker>
                {log ? <Chip tone="lime" label="✓ gedaan" /> : week ? <Chip tone="dark" label={week.phase === 'start' ? 'Start to Run' : `${PHASE_LABEL[week.phase]}fase`} /> : null}
              </View>
              {strength ? <Text style={s.restTitle}>{x.note}</Text> : x.type === 'runwalk' ? <BigNumber value={String(x.minutes ?? mins)} unit="min" color={colors.onAccent} /> : <BigNumber value={x.km ? String(x.km) : '—'} unit={x.km ? 'km' : undefined} color={colors.onAccent} />}
              <View style={s.chips}>
                {mins > 0 && x.type !== 'runwalk' && <Chip tone="dark" label={`≈ ${fmtDur(mins)}`} />}
                {x.type === 'runwalk' && x.intervals && <Chip tone="dark" label={stageText(x.intervals)} />}
                {!strength && <Chip tone="dark" label={paceText(x)} />}
                {!strength && hrText(x, fitness.maxHr) !== '—' && <Chip tone="dark" label={hrText(x, fitness.maxHr)} />}
                {x.exercises && <Chip tone="dark" label={`${x.exercises.length} oefeningen`} />}
                {x.fit?.slot && <Chip tone="lime" label={`Tijd vrij: ${fmtMin(x.fit.slot.from)}–${fmtMin(x.fit.slot.to)}`} />}
              </View>
              {x.fit?.short ? <Text style={s.heroText}>Je agenda laat vandaag maar {x.fit.short} min toe: loop rustig zo lang als past.</Text> : null}
              {x.fit?.auto && !x.manual ? <Text style={s.heroText}>Verplaatst van {prettyDate(x.origDate)} omdat je agenda daar vol zit.</Text> : null}
              {log && <Text style={s.heroText}>Gelogd: {log.km ? `${log.km} km · ` : ''}{log.minutes} min{log.avgHr ? ` · ${log.avgHr} bpm` : ''}</Text>}
              <View style={s.btns}>
                {!strength && x.type !== 'race' && x.type !== 'runwalk' && <Pill light label="Route maken" style={s.btn} onPress={() => router.push(`/route?km=${x.km}&type=${x.type}&label=${encodeURIComponent(TYPE_LABEL[x.type])}`)} />}
                <Pill onDark label="Details" style={s.btn} onPress={() => router.push(`/training/${x.origDate}?type=${x.type}`)} />
                <Pill onDark={!!log} light={!log} label={log ? 'Log aanpassen' : 'Gedaan ✓'} style={s.btn} onPress={() => setLogging(x)} />
              </View>
            </Card>
          );
        })}

        {todays.length > 0 && (
          <Card style={{ marginTop: 14 }}>
            <Kicker>Waarom deze training</Kicker>
            <Text style={s.body}>{whyText(todays[0].type, week?.phase)}</Text>
          </Card>
        )}

        {mainZone && !!fitness.maxHr && (
          <Card style={{ marginTop: 14 }}>
            <Kicker style={{ marginBottom: 10 }}>Hartslagzone vandaag · max {maxHr} bpm</Kicker>
            <ZoneBar zones={zones as unknown as Record<string, [number, number]>} active={ZONES_OF[mainZone.type]} />
          </Card>
        )}

        {week && (
          <Card style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <Ring value={planWeek ? doneWeek / planWeek : 0} size={92} stroke={10} color={colors.accent}>
                <Text style={s.ringNum}>{Math.round(doneWeek)}</Text>
                <Text style={s.ringSub}>van {planWeek} km</Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Kicker>Deze week</Kicker>
                <Heading size={26}>{week.phase === 'start' ? 'Start to Run' : `${PHASE_LABEL[week.phase]}week`}</Heading>
                <Text style={s.muted}>{week.phase === 'start' ? `${week.sessions.filter((x) => x.type === 'runwalk').length} sessies lopen en wandelen (± ${planWeek} km). Gedaan telt wat je logt.` : `Streef ${planWeek} km. Gedaan telt wat je logt.`}</Text>
              </View>
            </View>
            <View style={{ marginTop: 14 }}><Bars data={bars} height={80} /></View>
          </Card>
        )}

        {todays.some((x) => x.type !== 'strength' && x.type !== 'race') && (
          <Pill label="Hoe ging het? Feedback geven" style={{ marginTop: 16 }} onPress={() => router.push(`/feedback?date=${today}`)} />
        )}
      </ScrollView>

      <LogModal
        visible={!!logging}
        title={logging ? `${TYPE_LABEL[logging.type]} · ${prettyDate(today)}` : ''}
        strength={logging?.type === 'strength'}
        planned={{ km: logging?.km ?? 0, minutes: logging ? estMinutes(logging) : 0 }}
        existing={logging ? logs[keyOf(logging)] : undefined}
        keyId={logging ? keyOf(logging) : ''}
        dateIso={today}
        onSave={logRun}
        onRemove={() => logging && removeLog(keyOf(logging))}
        onClose={() => setLogging(null)}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 40 },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  hero: { marginTop: 4, padding: 20, borderBottomWidth: 5, borderBottomColor: colors.accentDark },
  restTitle: { color: colors.onAccent, fontFamily: 'BarlowCondensed_800ExtraBold_Italic', fontSize: 38, textTransform: 'uppercase', marginTop: 6 },
  heroText: { color: 'rgba(255,255,255,0.85)', fontSize: 15, marginTop: 10, lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  btn: { flexGrow: 1, paddingHorizontal: 14 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22, marginTop: 6 },
  muted: { color: colors.muted, fontSize: 14, marginTop: 4 },
  ringNum: { fontFamily: 'BarlowCondensed_800ExtraBold_Italic', fontSize: 30, color: colors.text, lineHeight: 32 },
  ringSub: { fontSize: 10, color: colors.muted, fontWeight: '600' },
});
