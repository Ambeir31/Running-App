import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { carefulReasons, COMPLAINTS, isCareful, LEVELS } from '@/domain/health';
import { hrZones } from '@/domain/hrzones';
import { parseTime, vdotFromRace } from '@/domain/fitness';
import { copyText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const RACES = [{ label: '5 km', km: 5 }, { label: '10 km', km: 10 }, { label: 'Halve', km: 21.0975 }, { label: 'Marathon', km: 42.195 }];

/** "Mijn gegevens" (fitness inputs) and the profiles on this device, incl. export/import. */
export function ProfileCard() {
  const { health, openPicker, maxHr, weeklyKm, longestRunKm, vdot, update, profiles, activeId, switchProfile, newProfile, deleteProfile, renameProfile, exportProfile, importProfile } = usePlan();
  const [hr, setHr] = useState(String(maxHr)); const [wk, setWk] = useState(String(weeklyKm)); const [lr, setLr] = useState(String(longestRunKm));
  const [rKm, setRKm] = useState<number | null>(null); const [rTime, setRTime] = useState('');
  const [msg, setMsg] = useState(''); const [pName, setPName] = useState(''); const [rename, setRename] = useState('');
  const [importText, setImportText] = useState(''); const [confirmDel, setConfirmDel] = useState(false);
  const zones = hrZones(maxHr);

  const saveData = () => {
    const raceMin = rKm && rTime ? parseTime(rTime, rKm) : undefined;
    if (rTime && (!rKm || !raceMin)) return setMsg('Wedstrijd niet begrepen: kies de afstand en een tijd zoals 25:30.');
    if (num(hr) < 120 || num(hr) > 230 || num(wk) <= 0 || num(lr) <= 0) return setMsg('Controleer hartslag (120–230), weekkilometers en langste loop.');
    update({ maxHr: Math.round(num(hr)), weeklyKm: num(wk), longestRunKm: num(lr), ...(raceMin && rKm ? { vdot: vdotFromRace(rKm * 1000, raceMin) } : {}) });
    setMsg('Gegevens bijgewerkt: je schema is herberekend.'); setRTime('');
  };
  const doExport = () => copyText('Mijn profiel', exportProfile()).then((ok) => setMsg(ok ? 'Profiel gekopieerd: plak het op je andere toestel bij "Importeer".' : 'Profiel gedeeld of gedownload.'));
  const doImport = () => { setMsg(importProfile(importText) ? 'Profiel geïmporteerd.' : 'Dat is geen geldig profiel.'); setImportText(''); };

  return (
    <View>
      <View style={{ marginTop: 26 }}><Heading size={28}>Mijn gegevens</Heading></View>
      <Card style={{ marginTop: 8 }}>
        <Text style={s.line}>Conditiescore (VDOT): {vdot.toFixed(1)}</Text>
        <Text style={s.line}>Rustig = zone 2: {zones.z2[0]}–{zones.z2[1]} bpm</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Text style={s.label}>Max. hartslag</Text><TextInput value={hr} onChangeText={setHr} keyboardType="number-pad" style={s.input} /></View>
          <View style={{ flex: 1 }}><Text style={s.label}>Km per week</Text><TextInput value={wk} onChangeText={setWk} keyboardType="decimal-pad" style={s.input} /></View>
          <View style={{ flex: 1 }}><Text style={s.label}>Langste loop</Text><TextInput value={lr} onChangeText={setLr} keyboardType="decimal-pad" style={s.input} /></View>
        </View>
        <Text style={s.label}>Nieuwe wedstrijd of proef (optioneel)</Text>
        <View style={s.wrap}>{RACES.map((r) => <Pill key={r.label} label={r.label} active={rKm === r.km} onPress={() => setRKm(rKm === r.km ? null : r.km)} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />)}</View>
        <TextInput value={rTime} onChangeText={setRTime} placeholder="Tijd, bv. 25:30" placeholderTextColor={colors.muted} style={s.input} />
        <Pill solid label="Gegevens opslaan" style={{ marginTop: 12 }} onPress={saveData} />
      </Card>

      <View style={{ marginTop: 26 }}><Heading size={28}>Gezondheid en niveau</Heading></View>
      <Text style={s.muted}>Het schema past zich hieraan aan en wordt direct herberekend.</Text>
      <View style={s.wrap}>{LEVELS.map((l) => <Pill key={l.id} label={l.label} active={health.level === l.id} onPress={() => update({ health: { ...health, level: l.id } })} />)}</View>
      <Text style={s.label}>Klachten</Text>
      <View style={s.wrap}>
        {COMPLAINTS.map((c) => <Pill key={c.id} label={c.label} active={health.complaints.includes(c.id)} style={{ paddingHorizontal: 12, paddingVertical: 8 }}
          onPress={() => update({ health: { ...health, complaints: health.complaints.includes(c.id) ? health.complaints.filter((x) => x !== c.id) : [...health.complaints, c.id] } })} />)}
      </View>
      <View style={s.wrap}><Pill label={health.medical ? 'Medische aandacht: ja' : 'Medische aandacht: nee'} active={health.medical} onPress={() => update({ health: { ...health, medical: !health.medical } })} /></View>
      {isCareful(health) ? <Text style={s.muted}>Voorzichtig schema door: {carefulReasons(health).join(', ')} (langere opbouw, lager maximaal volume, geen harde intervallen).</Text> : null}

      <View style={{ marginTop: 26 }}><Heading size={28}>Profielen op dit toestel</Heading></View>
      <Pill solid label="Wissel van profiel" style={{ marginTop: 10 }} onPress={openPicker} />
      <Text style={s.muted}>Elk profiel heeft een eigen doel, schema en logboek. Een ander profiel wijzigt jouw doel nooit.</Text>
      <View style={s.wrap}>
        {profiles.map((p) => <Pill key={p.id} label={p.name} active={p.id === activeId} onPress={() => { setConfirmDel(false); switchProfile(p.id); }} />)}
      </View>
      <TextInput value={pName} onChangeText={setPName} placeholder="Naam nieuw profiel, bv. Sam" placeholderTextColor={colors.muted} style={s.input} />
      <Pill label="Nieuw profiel maken" style={{ marginTop: 10 }} onPress={() => { newProfile(pName); setPName(''); }} />
      <TextInput value={rename} onChangeText={setRename} placeholder="Dit profiel hernoemen" placeholderTextColor={colors.muted} style={[s.input, { marginTop: 14 }]} />
      <Pill label="Hernoemen" style={{ marginTop: 10 }} onPress={() => { renameProfile(activeId, rename); setRename(''); }} />

      <View style={{ marginTop: 26 }}><Heading size={28}>Meeverhuizen of wissen</Heading></View>
      <Text style={s.muted}>Je gegevens staan alleen in deze browser. Exporteer ze om ze op een ander toestel te zetten of als back-up.</Text>
      <Pill label="Exporteer dit profiel" style={{ marginTop: 10 }} onPress={doExport} />
      <TextInput value={importText} onChangeText={setImportText} multiline placeholder="Plak hier een geëxporteerd profiel" placeholderTextColor={colors.muted} style={[s.input, { marginTop: 14, minHeight: 70 }]} />
      <Pill label="Importeer (vervangt dit profiel)" disabled={!importText.trim()} style={{ marginTop: 10 }} onPress={doImport} />
      {confirmDel ? (
        <Card style={{ marginTop: 14, borderColor: colors.danger, borderWidth: 2 }}>
          <Text style={[s.muted, { color: colors.text }]}>Dit profiel en zijn schema, feedback en logboek definitief wissen?</Text>
          <Pill solid label="Ja, wis dit profiel" style={{ marginTop: 10 }} onPress={() => { setConfirmDel(false); deleteProfile(activeId); }} />
          <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setConfirmDel(false)} />
        </Card>
      ) : <Pill label="Wis dit profiel" style={{ marginTop: 14 }} onPress={() => setConfirmDel(true)} />}
      {msg ? <Text style={[s.muted, { color: colors.ok, fontWeight: '700', marginTop: 10 }]}>{msg}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, marginTop: 4, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.bg, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
  line: { color: colors.text, fontSize: 16, marginVertical: 3 },
});
