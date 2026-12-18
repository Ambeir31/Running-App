import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { randomId } from '@/integrations/config';
import { copyText } from '@/routes/share';
import { Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { st } from './common';

export const REPO = 'https://github.com/ambeir31/running-app';
const PUSH_KEY = 'running-app/garmin-push-key';

/** A random push key, made once on this device and kept, so the Garmin portal and GitHub get the same one. */
function pushKey(): string {
  try {
    const k = localStorage.getItem(PUSH_KEY);
    if (k) return k;
    const n = randomId(24); localStorage.setItem(PUSH_KEY, n); return n;
  } catch { return randomId(24); }
}

export function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <View style={s.copy}>
      <View style={s.copyRow}>
        <Text style={s.copyLbl}>{label}</Text>
        <Pressable accessibilityRole="button" onPress={async () => { if (await copyText(label, value)) { setDone(true); setTimeout(() => setDone(false), 1500); } }} style={s.copyBtn}>
          <Text style={s.copyBtnTxt}>{done ? '✓' : 'Kopieer'}</Text>
        </Pressable>
      </View>
      <Text selectable style={s.copyVal}>{value}</Text>
    </View>
  );
}

export function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <View style={s.step}>
      <View style={s.num}><Text style={s.numTxt}>{n}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={s.stepTitle}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

/**
 * Fill-in-only setup for Garmin Connect: every address is ready to copy, every GitHub page opens with one tap.
 * The person only pastes their own Consumer Key and Secret, and never in a chat.
 */
export function GarminSetup({ bridge, onCheck, checking }: { bridge: string; onCheck: () => void; checking: boolean }) {
  const [key] = useState(pushKey);
  const open = (url: string) => Linking.openURL(url);
  return (
    <View style={{ marginTop: 6 }}>
      <Text style={st.muted}>Alles staat klaar. Jij vult enkel je eigen Garmin-sleutels in. Plak ze nooit in een chat.</Text>

      <Step n={1} title="Garmin-portaal: adressen invullen">
        <Text style={st.muted}>In het Garmin Developer Portal, bij je app: plak deze adressen.</Text>
        {bridge ? <>
          <Copy label="Callback / Redirect URL" value={`${bridge}/garmin/callback`} />
          <Copy label="Push URL (voor activiteiten, dailies, slaap, HRV)" value={`${bridge}/garmin/push/${key}`} />
        </> : <Text style={st.muted}>Het adres van de tussenserver is nog niet bekend. Draai eerst stap 4 één keer.</Text>}
      </Step>

      <Step n={2} title="GitHub: variabele GARMIN_CLIENT_ID">
        <Text style={st.muted}>Naam: GARMIN_CLIENT_ID · Waarde: je Consumer Key.</Text>
        <Copy label="Naam" value="GARMIN_CLIENT_ID" />
        <Pill label="Open GitHub-variabelen" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/settings/variables/actions/new`)} />
      </Step>

      <Step n={3} title="GitHub: twee geheimen">
        <Text style={st.muted}>GARMIN_CLIENT_SECRET = je Consumer Secret. GARMIN_PUSH_KEY = de sleutel hieronder (dezelfde als in de push-URL).</Text>
        <Copy label="Naam" value="GARMIN_CLIENT_SECRET" />
        <Copy label="Naam" value="GARMIN_PUSH_KEY" />
        <Copy label="Waarde voor GARMIN_PUSH_KEY" value={key} />
        <Pill label="Open GitHub-geheimen" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/settings/secrets/actions/new`)} />
      </Step>

      <Step n={4} title="Tussenserver opnieuw uitrollen">
        <Text style={st.muted}>Tik op “Run workflow” en wacht ± 1 minuut tot het groen is.</Text>
        <Pill label="Open de workflow" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/actions/workflows/deploy-strava-worker.yml`)} />
      </Step>

      <Step n={5} title="Controleer en koppel">
        <Pill solid label={checking ? 'Even kijken…' : 'Controleer'} style={{ marginTop: 8 }} onPress={checking ? undefined : onCheck} />
      </Step>
    </View>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: 'row', gap: 12, marginTop: 18 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numTxt: { color: colors.onAccent, fontWeight: '800', fontSize: 13 },
  stepTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  copy: { marginTop: 8, backgroundColor: colors.cardAlt, borderRadius: 16, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  copyLbl: { flex: 1, color: colors.muted, fontSize: 12, fontWeight: '600' },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copyVal: { color: colors.text, fontSize: 13, fontFamily: 'monospace', marginTop: 6, wordBreak: 'break-all' } as object,
  copyBtn: { backgroundColor: colors.raised, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, minWidth: 64, alignItems: 'center' },
  copyBtnTxt: { color: colors.text, fontWeight: '700', fontSize: 13 },
});
