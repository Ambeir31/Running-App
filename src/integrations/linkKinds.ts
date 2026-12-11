/** What the step-by-step helper can connect. */
export type LinkKind = 'strava' | 'iphone' | 'google' | 'outlook' | 'bestand';
export const LINK_KINDS: { id: LinkKind; label: string; hint: string }[] = [
  { id: 'strava', label: 'Garmin-horloge (via Strava)', hint: 'Je loopjes komen vanzelf binnen' },
  { id: 'iphone', label: 'iPhone-agenda', hint: 'Alle agenda’s op je iPhone, via de app Opdrachten' },
  { id: 'google', label: 'Google Agenda', hint: 'Trainingen rond je afspraken' },
  { id: 'outlook', label: 'Outlook-agenda', hint: 'Werk of Outlook.com' },
  { id: 'bestand', label: 'Andere agenda', hint: 'Een agendabestand of -link' },
];
