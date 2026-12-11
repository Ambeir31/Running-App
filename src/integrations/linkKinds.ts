/** What the step-by-step helper can connect. */
export type LinkKind = 'strava';
export const LINK_KINDS: { id: LinkKind; label: string; hint: string }[] = [
  { id: 'strava', label: 'Garmin-horloge (via Strava)', hint: 'Je loopjes komen vanzelf binnen' },
];
