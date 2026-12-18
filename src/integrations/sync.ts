import { Activity, autoLogs } from '../domain/activities';
import { RunLog } from '../domain/types';
import { mergeActivities } from '../state/profiles';
import { fetchRuns, freshTokens, StravaApi, StravaLink } from './strava';

export interface SyncResult { strava: StravaLink; activities: Activity[]; newLogs: RunLog[]; found: number }

/**
 * Fetch new Strava runs (also the ones from a Garmin watch that uploads to Strava), keep them with the imported runs (level), mark the planned
 * trainings of those days as done and log any other run as an extra training.
 */
export async function syncStrava(
  api: StravaApi | string, link: StravaLink, existing: Activity[] | undefined,
  placed: { date: string; origDate: string; type: string }[], logs: Record<string, RunLog>, today: string, f: typeof fetch = fetch, ignored: string[] = [],
): Promise<SyncResult> {
  const tokens = await freshTokens(api, link, f);
  // First time: the last 4 months (enough for the level); afterwards a margin of 2 days.
  const after = link.lastSync ? Math.floor(link.lastSync / 1000) - 2 * 86400 : Math.floor(Date.now() / 1000) - 120 * 86400;
  const runs = await fetchRuns(api, tokens.access_token, after, f);
  const activities = mergeActivities(existing, runs, today);
  const newLogs = autoLogs(activities, placed.filter((p) => p.date <= today), logs, today, ignored);
  return { strava: { ...link, ...tokens, lastSync: Date.now() }, activities, newLogs, found: runs.length };
}
