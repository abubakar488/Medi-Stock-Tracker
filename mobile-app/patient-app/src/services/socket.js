import { io } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from './api';

let socket = null;

export function getSocketServerUrl() {
  const base = getApiBaseUrl();
  return base.replace(/\/api\/?$/i, '');
}

export async function connectSocket() {
  if (socket?.connected) return socket;
  const token = await AsyncStorage.getItem('token');
  if (!token) return null;

  socket = io(getSocketServerUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
  });

  return new Promise((resolve) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', () => resolve(null));
    setTimeout(() => resolve(socket?.connected ? socket : null), 5000);
  });
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export async function joinErrandRoom(errandId) {
  const s = await connectSocket();
  if (!s || !errandId) return null;
  s.emit('errand:join', { errandId: String(errandId) });
  return s;
}

export function leaveErrandRoom(errandId) {
  if (socket && errandId) socket.emit('errand:leave', { errandId: String(errandId) });
}
