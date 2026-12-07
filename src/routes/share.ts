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
