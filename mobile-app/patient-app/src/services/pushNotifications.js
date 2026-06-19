import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { patientAuthAPI } from './api';

function isExpoGo() {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

export async function registerForPushNotifications() {
  if (isExpoGo()) return;

  try {
    const Notifications = await import('expo-notifications');
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    const tokenOptions = projectId ? { projectId } : undefined;
    const token = (await Notifications.getExpoPushTokenAsync(tokenOptions)).data;

    const storedToken = await AsyncStorage.getItem('token');
    if (storedToken) {
      patientAuthAPI.updateFcmToken(token).catch(() => {});
    }
  } catch {
    // Push unavailable in this environment (e.g. missing native module)
  }
}
