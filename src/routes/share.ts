import { Platform, Share } from 'react-native';

/** Web: download the GPX file. Native: open the share sheet with the GPX text. */
export async function shareGpx(name: string, gpx: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${name.replace(/[^\w-]+/g, '_')}.gpx`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: `${name}.gpx`, message: gpx });
}

/** Web: download a text file (or open the share sheet where available). Native: share sheet. */
export async function shareText(name: string, text: string) {
  if (Platform.OS === 'web') {
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: name, text }); return; } catch { /* cancelled: fall through to download */ }
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${name.replace(/[^\w-]+/g, '_')}.txt`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: name, message: text });
}

/** Copy text to the clipboard (web); falls back to the share sheet / download. */
export async function copyText(name: string, text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  }
  await shareText(name, text);
  return false;
}

/** Web: download a file with this name and type (an .ics opens the agenda app on iPhone). Native: share sheet. */
export async function downloadText(filename: string, text: string, mime: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: filename, message: text });
}

/** Web: read the clipboard (asks permission on some browsers). Undefined when not allowed. */
export async function pasteText(): Promise<string | undefined> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
    try { return await navigator.clipboard.readText(); } catch { return undefined; }
  }
  return undefined;
}
