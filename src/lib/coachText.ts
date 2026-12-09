import { Session, Week } from '@/domain/types';

export const ZONES_OF: Record<Session['type'], string[]> = {
  easy: ['z2'], long: ['z2'], tempo: ['z4'], interval: ['z5'], race: ['z3', 'z4'], strength: [], rest: [],
};

const WHY: Record<Session['type'], string> = {
  easy: 'Rustig lopen bouwt je aerobe motor en je pezen op zonder veel vermoeidheid. Je moet kunnen praten: hartslag onder het plafond, tempo is bijzaak.',
  long: 'De lange duurloop leert je lichaam vet verbranden en trainer je uithouding en mentale souplesse. Rustig tempo, vooral tijd op de benen.',
  tempo: 'Tempo rond je drempel verhoogt het tempo dat je lang kan volhouden. Pittig maar controleerbaar: je zegt nog korte zinnen.',
  interval: 'Korte, snelle herhalingen met herstel verbeteren je maximale zuurstofopname en loopeconomie. Op de piste is het tempo makkelijk te bewaken.',
  strength: 'Kracht voor benen, heupen en core maakt je robuuster en vermindert blessurerisico. Kwaliteit boven zwaar: rustig en gecontroleerd.',
  race: 'Wedstrijddag! Start rustig, loop het tweede deel sneller en geniet.',
  rest: 'Herstel is waar je sterker wordt. Slaap goed, eet voldoende en wandel eventueel licht.',
};
const PHASE: Record<Week['phase'], string> = {
  base: 'Je zit in de basisfase: rustig volume opbouwen.',
  build: 'Opbouwfase: het volume en de lange loop groeien.',
  peak: 'Piekfase: de zwaarste weken, hier haal je je vorm.',
  taper: 'Afbouwfase: minder volume, meer frisheid voor de wedstrijd.',
};
export const PHASE_LABEL: Record<Week['phase'], string> = { base: 'Basis', build: 'Opbouw', peak: 'Piek', taper: 'Afbouw' };
export const whyText = (type: Session['type'], phase?: Week['phase']) => `${WHY[type]}${phase ? ' ' + PHASE[phase] : ''}`;

/** Estimated duration in minutes, from the pace range (or 6 min/km). */
export const estMinutes = (s: Session) => {
  if (!s.km) return s.type === 'strength' ? 40 : 0;
  const pace = s.paceRange ? (s.paceRange[0] + s.paceRange[1]) / 2 : 6;
  return Math.round(s.km * pace);
};
export const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}u${String(min % 60).padStart(2, '0')}` : `${min} min`);
