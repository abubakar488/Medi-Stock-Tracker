import { io } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from './api';

let socket = null;

export function getSocketServerUrl() {
  return getApiBaseUrl().replace(/\/api\/?$/i, '');
}

export async function connectSocket() {
  if (socket?.connected) return socket;
  const token = await AsyncStorage.getItem('riderToken');
  if (!token) return null;
  socket = io(getSocketServerUrl(), { auth: { token }, transports: ['websocket', 'polling'] });
  return new Promise((resolve) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', () => resolve(null));
    setTimeout(() => resolve(socket?.connected ? socket : null), 5000);
  });
}

export function getSocket() {
  return socket;
}

export async function joinErrandRoom(errandId) {
  const s = await connectSocket();
  if (!s || !errandId) return null;
  s.emit('errand:join', { errandId: String(errandId) });
  return s;
}

export function emitRiderLocation(errandId, latitude, longitude) {
  if (!socket?.connected || !errandId) return;
  socket.emit('rider:location', { errandId: String(errandId), latitude, longitude });
}
