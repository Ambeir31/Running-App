import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanKey } from '@/routes/ors';

const KEY = 'running-app/ors-key';
export const loadApiKey = async () => cleanKey((await AsyncStorage.getItem(KEY)) ?? '');
export const saveApiKey = (k: string) => AsyncStorage.setItem(KEY, cleanKey(k));
export const clearApiKey = () => AsyncStorage.removeItem(KEY);
