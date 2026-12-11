import * as DocumentPicker from 'expo-document-picker';
import { Activity } from '../domain/activities';
import { parseActivityFile } from '../domain/garminImport';

export interface PickResult { activities: Activity[]; files: number; errors: string[]; cancelled?: boolean }

/** Let the person choose one or more Garmin exports (CSV, GPX, FIT) and read the runs in them. */
export async function pickActivityFiles(): Promise<PickResult> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*', base64: false });
  if (res.canceled) return { activities: [], files: 0, errors: [], cancelled: true };
  const activities: Activity[] = []; const errors: string[] = [];
  for (const a of res.assets) {
    try {
      const data = a.file ? await a.file.arrayBuffer() : await (await fetch(a.uri)).arrayBuffer();
      const r = parseActivityFile(a.name ?? '', data);
      activities.push(...r.activities);
      if (r.error && !r.activities.length) errors.push(`${a.name}: ${r.error}`);
    } catch {
      errors.push(`${a.name}: kon het bestand niet lezen.`);
    }
  }
  return { activities, files: res.assets.length, errors };
}
