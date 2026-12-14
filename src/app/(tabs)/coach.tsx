import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { carefulReasons, isCareful } from '@/domain/health';
import { reviewPlan } from '@/domain/review';
import { addDays } from '@/lib/calendar';
import { rulesFor, sourcesFor } from '@/lib/goalTexts';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Bars } from '@/ui/charts';
import { CoachReview } from '@/ui/CoachReview';
import { Heading, Kicker } from '@/ui/components';
import { Fold, More, MoreText } from '@/ui/More';
import { TabIcon } from '@/ui/icons';
import { TAB_SPACE } from '@/ui/TabBar';
import { Tile, TileGrid, TileLabel, TileSub, TileValue } from '@/ui/Tile';
import { colors } from '@/ui/theme';

/** Coach: everything about how and why the plan is built, each part folded until you want to read it. */
export default function Coach() {
  const { weeks, sessionsByDate, goal, feedback, avail, health, fitness, track } = usePlan();
  const today = todayIso();
  const cur = Math.max(0, weeks.findIndex((w) => w.start <= today && today < addDays(w.start, 7)));
  const review = useMemo(
    () => reviewPlan({ weeks, goal, fitness, sessions: Object.values(sessionsByDate).flat(), feedback, today, maxRunDays: avail.maxRunDays }),
    [weeks, goal, fitness, sessionsByDate, feedback, today, avail.maxRunDays]
  );
  const startWeeks = weeks.filter((w) => w.phase === 'start').length;
  const segs = [
    ...(startWeeks ? [{ label: 'Start to Run', weeks: startWeeks, why: track.segments.find((x) => x.kind === 'start')?.why ?? '' }] : []),
    ...track.segments.filter((x) => x.kind !== 'start').map((x) => ({ label: x.label, weeks: x.weeks, why: x.why })),
  ];
  const warnings = review.checks.filter((c) => !c.ok);
  const peak = Math.max(1, ...weeks.map((w) => w.targetKm));
  const rules = rulesFor(goal, fitness);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 104 }}>{goal.name} · {weeks.length} weken</Kicker>
        <Heading size={30} light="Jouw">coach</Heading>

        {/* Key numbers as blocks, then the check with its details and the AI review. */}
        <TileGrid style={{ marginTop: 16 }}>
          <Tile tone={warnings.length ? undefined : 'accent'}>
            <TileLabel tone={warnings.length ? undefined : 'accent'}>Coachcontrole</TileLabel>
            <TileValue tone={warnings.length ? undefined : 'accent'} unit={`/${review.total}`}>{review.passed}</TileValue>
            <TileSub tone={warnings.length ? undefined : 'accent'} color={warnings.length ? colors.warn : undefined}>{warnings.length ? `${warnings.length} aandachtspunt${warnings.length > 1 ? 'en' : ''}` : 'Alles in orde'}</TileSub>
          </Tile>
          <Tile tone="dark">
            <TileLabel tone="dark">Traject</TileLabel>
            <TileValue tone="dark" unit="wk">{weeks.length}</TileValue>
            <TileSub tone="dark">nu week {cur + 1} · piek {peak} km</TileSub>
          </Tile>
          <Tile full>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[s.badge, { backgroundColor: warnings.length ? colors.warnSoft : colors.okSoft }]}>
                <TabIcon name={warnings.length ? 'flag' : 'check'} color={warnings.length ? colors.warnText : colors.okText} size={20} weight="600" />
              </View>
              <Text style={[s.big, { flex: 1 }]}>{review.passed}/{review.total} richtlijnen in orde</Text>
            </View>
            {warnings.map((c) => <Text key={c.id} style={[s.line, { color: colors.warn }]}>! {c.title}</Text>)}
            <More label="Alle controles" style={{ marginTop: 8 }}>
              {review.checks.map((c) => (
                <View key={c.id} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  <Text style={{ color: c.ok ? colors.ok : colors.warn, fontWeight: '900', width: 14 }}>{c.ok ? '✓' : '!'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.title}>{c.title}</Text>
                    <MoreText>{c.detail}</MoreText>
                  </View>
                </View>
              ))}
              <MoreText style={{ fontStyle: 'italic' }}>Automatische toets aan gangbare richtlijnen, geen vervanging van een coach of arts.</MoreText>
            </More>
            <View style={{ marginTop: 6 }}><CoachReview review={review} /></View>
          </Tile>
        </TileGrid>

        {isCareful(health) && (
          <Fold title="Aangepast aan jou" summary={`Voorzichtig schema · ${carefulReasons(health).join(', ')}`}>
            <MoreText>Langere opbouw, trager stijgend en lager maximaal volume, geen harde intervallen. Pijn? Stop en overleg met een arts of fysio.</MoreText>
          </Fold>
        )}

        <Fold title="Jouw traject" summary={segs.map((g) => `${g.label} ${g.weeks} wk`).join(' → ')}>
          {segs.map((g, i) => (
            <View key={g.label} style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
              <View style={[s.step, { backgroundColor: i === 0 ? colors.accent : colors.cardAlt }]}><Text style={{ color: i === 0 ? colors.onAccent : colors.text, fontWeight: '900' }}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{g.label} · {g.weeks} {g.weeks === 1 ? 'week' : 'weken'}</Text>
                <MoreText>{g.why}</MoreText>
              </View>
            </View>
          ))}
          {track.warnings.map((w) => <MoreText key={w} style={{ color: colors.warn }}>{w}</MoreText>)}
        </Fold>

        <Fold title="Opbouw in kilometers" summary={`Piek ${peak} km · nu week ${cur + 1}`} initiallyOpen>
          <Bars height={84} data={weeks.map((w, i) => ({ label: weeks.length <= 16 || i % 4 === 0 || i === cur ? String(i + 1) : '', value: w.targetKm, highlight: i === cur, dim: i < cur }))} />
          <More label="Hoe lees ik dit?" style={{ marginTop: 6 }}>Elke balk is een week. Elke 4e week van de opbouw is lichter om te herstellen; de laatste weken bouw je af naar de wedstrijd.{startWeeks ? ' Start to Run-weken zijn geschat in km.' : ''}</More>
        </Fold>

        <Fold title="Spelregels" summary={rules.map(([t]) => t).join(' · ')}>
          {rules.map(([t, d]) => (
            <View key={t} style={{ marginBottom: 8 }}>
              <More label={t}>{d}</More>
            </View>
          ))}
          <MoreText style={{ fontStyle: 'italic', marginTop: 4 }}>Algemene richtlijnen, geen persoonlijk medisch of voedingsadvies.</MoreText>
        </Fold>

        <Fold title="Waarop gebaseerd" summary="Bronnen van dit schema">
          {sourcesFor(goal, weeks).map((x) => <Text key={x} style={s.src}>• {x}</Text>)}
        </Fold>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  big: { color: colors.text, fontSize: 17, fontWeight: '600', marginTop: 2, letterSpacing: -0.4 },
  line: { fontSize: 14, fontWeight: '700', marginTop: 6 },
  title: { color: colors.text, fontSize: 14, fontWeight: '600' },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  src: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 },
});
