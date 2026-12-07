import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'running-app/ors-key';
export const loadApiKey = async () => (await AsyncStorage.getItem(KEY)) ?? '';
export const saveApiKey = (k: string) => AsyncStorage.setItem(KEY, k.trim());
export const clearApiKey = () => AsyncStorage.removeItem(KEY);
