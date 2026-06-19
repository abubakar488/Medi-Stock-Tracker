import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput,
  FlatList, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { riderErrandAPI, riderProfileAPI } from '../services/api';
import { joinErrandRoom, getSocket, emitRiderLocation } from '../services/socket';

const NEXT_STATUS = {
  accepted: 'picking_up',
  picking_up: 'on_the_way',
  on_the_way: 'reached',
  reached: 'completed',
};

export default function RiderErrandDetailScreen({ errandId, onBack }) {
  const [errand, setErrand] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const locInterval = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await riderErrandAPI.getById(errandId);
      setErrand(res.data.errand);
      const m = await riderErrandAPI.getMessages(errandId);
      setMessages(m.data.messages || []);
    } catch (e) {
      const msg = e.response?.data?.message || 'Load failed';
      if (e.response?.status === 403) {
        Alert.alert(
          'Access Denied',
          'This errand does not belong to your account. It may have been assigned to a different rider.',
        );
      } else if (e.response?.status === 401) {
        Alert.alert('Session expired', 'Please log in again.');
      } else {
        Alert.alert('Error', msg);
      }
      onBack();
    }
  }, [errandId, onBack]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 20000);
    return () => clearInterval(poll);
  }, [load]);

  useEffect(() => {
    if (!errandId || !errand || errand.status === 'pending') return undefined;

    let socket;
    (async () => {
      socket = await joinErrandRoom(errandId);
      socket?.on('chat:message', (msg) => {
        setMessages(prev => (prev.some(m => String(m._id) === String(msg._id)) ? prev : [...prev, msg]));
      });
    })();

    const broadcastLoc = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        emitRiderLocation(errandId, loc.coords.latitude, loc.coords.longitude);
        await riderProfileAPI.updateLocation(loc.coords.longitude, loc.coords.latitude);
      } catch { /* ignore */ }
    };
    broadcastLoc();
    locInterval.current = setInterval(broadcastLoc, 15000);

    return () => {
      clearInterval(locInterval.current);
      getSocket()?.off('chat:message');
    };
  }, [errandId, errand?.status]);

  const accept = async () => {
    setBusy(true);
    try {
      await riderErrandAPI.accept(errandId);
      await load();
    } catch (e) {
      Alert.alert('Error', e.response?.data?.message || 'Could not accept');
    } finally {
      setBusy(false);
    }
  };

  const advance = async () => {
    const next = NEXT_STATUS[errand.status];
    if (!next) return;
    setBusy(true);
    try {
      await riderErrandAPI.updateStatus(errandId, next);
      await load();
    } catch (e) {
      Alert.alert('Error', e.response?.data?.message || 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const sendChat = async () => {
    const t = text.trim();
    if (!t) return;
    try {
      await riderErrandAPI.sendMessage(errandId, t);
      setText('');
      await load();
    } catch (e) {
      Alert.alert('Chat', e.response?.data?.message || 'Send failed');
    }
  };

  if (!errand) {
    return (
      <View style={s.center}>
        <ActivityIndicator color="#10b981" />
      </View>
    );
  }

  const next = NEXT_STATUS[errand.status];

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <TouchableOpacity onPress={onBack}><Text style={s.back}>‹</Text></TouchableOpacity>
        <Text style={s.title}>{errand.title}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 8 }}>
        <Text style={s.status}>{errand.status.replace(/_/g, ' ')}</Text>
        <Text style={s.instr}>{errand.instructions}</Text>
        <Text style={s.meta}>Pickup: {errand.pickupLocation?.address}</Text>
        <Text style={s.meta}>Deliver: {errand.deliveryLocation?.address}</Text>
        <Text style={s.fee}>Collect cash: Rs.{errand.cashToCollect} (items Rs.{errand.itemAmount} + fee Rs.{errand.deliveryFee})</Text>

        {errand.status === 'pending' && (
          <TouchableOpacity style={s.btn} onPress={accept} disabled={busy}>
            <Text style={s.btnTxt}>Accept job</Text>
          </TouchableOpacity>
        )}
        {next && errand.status !== 'pending' && (
          <TouchableOpacity style={s.btn} onPress={advance} disabled={busy}>
            <Text style={s.btnTxt}>Mark: {next.replace(/_/g, ' ')}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={s.chat}>
        <FlatList
          data={messages}
          keyExtractor={i => String(i._id)}
          style={{ maxHeight: 160 }}
          renderItem={({ item }) => (
            <View style={[s.bubble, item.senderRole === 'rider' ? s.bubbleMe : s.bubbleThem]}>
              <Text style={[s.bubbleTxt, item.senderRole === 'rider' && { color: '#fff' }]}>{item.text}</Text>
            </View>
          )}
        />
        <View style={s.chatRow}>
          <TextInput style={s.input} value={text} onChangeText={setText} placeholder="Message patient..." placeholderTextColor="#64748b" />
          <TouchableOpacity style={s.send} onPress={sendChat}><Text style={s.sendTxt}>Send</Text></TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0f172a' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 54, padding: 16, gap: 8 },
  back: { fontSize: 32, color: '#fff' },
  title: { fontSize: 17, fontWeight: '800', color: '#fff', flex: 1 },
  status: { color: '#10b981', fontWeight: '800', fontSize: 16, textTransform: 'capitalize' },
  instr: { color: '#fff', marginTop: 12, lineHeight: 22 },
  meta: { color: '#94a3b8', marginTop: 8, fontSize: 13 },
  fee: { color: '#f59e0b', fontWeight: '700', marginTop: 12 },
  btn: { backgroundColor: '#10b981', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  btnTxt: { color: '#fff', fontWeight: '800' },
  chat: { borderTopWidth: 1, borderTopColor: '#334155', padding: 12, paddingBottom: 28 },
  chatRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  input: { flex: 1, backgroundColor: '#1e293b', borderRadius: 10, padding: 10, color: '#fff' },
  send: { backgroundColor: '#6366f1', paddingHorizontal: 14, justifyContent: 'center', borderRadius: 10 },
  sendTxt: { color: '#fff', fontWeight: '700' },
  bubble: { padding: 8, borderRadius: 10, marginBottom: 6, maxWidth: '85%' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#6366f1' },
  bubbleThem: { alignSelf: 'flex-start', backgroundColor: '#334155' },
  bubbleTxt: { color: '#e2e8f0', fontSize: 14 },
});
