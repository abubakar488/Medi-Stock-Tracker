import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, FlatList, ActivityIndicator, Linking, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { errandAPI } from '../services/api';
import { joinErrandRoom, leaveErrandRoom, getSocket } from '../services/socket';

const STATUS_LABELS = {
  pending: 'Waiting for rider to accept',
  accepted: 'Rider accepted',
  picking_up: 'Rider is picking up',
  on_the_way: 'On the way to you',
  reached: 'Rider has arrived',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function ErrandTrackScreen({ route, navigation }) {
  const errandId = route.params?.errandId;
  const [errand, setErrand] = useState(null);
  const [riderLoc, setRiderLoc] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  const load = useCallback(async () => {
    if (!errandId) return;
    try {
      const res = await errandAPI.getById(errandId);
      setErrand(res.data.errand);
      if (res.data.riderLiveLocation) {
        setRiderLoc(res.data.riderLiveLocation);
      }
      const msgRes = await errandAPI.getMessages(errandId);
      setMessages(msgRes.data.messages || []);
    } catch (e) {
      Alert.alert('Error', e.response?.data?.message || 'Could not load errand.');
    } finally {
      setLoading(false);
    }
  }, [errandId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
      const interval = setInterval(load, 15000);
      return () => clearInterval(interval);
    }, [load])
  );

  useEffect(() => {
    if (!errandId) return undefined;
    let socket;
    (async () => {
      socket = await joinErrandRoom(errandId);
      if (!socket) return;
      socket.on('chat:message', (msg) => {
        setMessages(prev => {
          if (prev.some(m => String(m._id) === String(msg._id))) return prev;
          return [...prev, msg];
        });
      });
      socket.on('rider:location', (payload) => {
        if (String(payload.errandId) === String(errandId)) {
          setRiderLoc({
            latitude: payload.latitude,
            longitude: payload.longitude,
            updatedAt: payload.updatedAt,
          });
        }
      });
    })();
    return () => {
      leaveErrandRoom(errandId);
      const s = getSocket();
      if (s) {
        s.off('chat:message');
        s.off('rider:location');
      }
    };
  }, [errandId]);

  const sendChat = async () => {
    const t = text.trim();
    if (!t) return;
    setSending(true);
    try {
      await errandAPI.sendMessage(errandId, t);
      setText('');
      await load();
    } catch (e) {
      Alert.alert('Chat', e.response?.data?.message || 'Could not send.');
    } finally {
      setSending(false);
    }
  };

  const openRiderOnMap = () => {
    if (!riderLoc) return;
    Linking.openURL(`https://maps.google.com/?q=${riderLoc.latitude},${riderLoc.longitude}`);
  };

  if (loading && !errand) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  if (!errand) {
    return (
      <View style={s.center}>
        <Text>Errand not found.</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={{ color: '#6366f1' }}>Go back</Text></TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={s.back}>‹</Text></TouchableOpacity>
        <Text style={s.title}>{errand.title || 'Your errand'}</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 8 }}>
        <View style={s.statusCard}>
          <Text style={s.statusLabel}>{STATUS_LABELS[errand.status] || errand.status}</Text>
          <Text style={s.riderName}>Rider: {errand.riderId?.name}</Text>
          <Text style={s.meta}>{errand.instructions}</Text>
        </View>

        <View style={s.locCard}>
          <Text style={s.locTitle}>Live rider location</Text>
          {riderLoc ? (
            <>
              <Text style={s.coords}>
                {riderLoc.latitude.toFixed(5)}, {riderLoc.longitude.toFixed(5)}
              </Text>
              <TouchableOpacity style={s.mapBtn} onPress={openRiderOnMap}>
                <Text style={s.mapBtnTxt}>Open on map</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={s.meta}>Location updates when rider is moving (rider app open).</Text>
          )}
        </View>

        <View style={s.feeCard}>
          <Text style={s.feeLine}>Delivery fee: Rs.{errand.deliveryFee}</Text>
          <Text style={s.feeLine}>Items (COD): Rs.{errand.itemAmount}</Text>
          <Text style={s.feeTotal}>Pay rider in cash: Rs.{errand.cashToCollect}</Text>
        </View>
      </ScrollView>

      <View style={s.chatBox}>
        <Text style={s.chatTitle}>Chat with rider</Text>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => String(item._id)}
          style={{ maxHeight: 200 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd?.({ animated: true })}
          renderItem={({ item }) => (
            <View style={[s.bubble, item.senderRole === 'patient' ? s.bubbleMe : s.bubbleThem]}>
              <Text style={s.bubbleTxt}>{item.text}</Text>
            </View>
          )}
          ListEmptyComponent={<Text style={s.meta}>No messages yet. Coordinate pickup details here.</Text>}
        />
        <View style={s.chatRow}>
          <TextInput
            style={s.chatInput}
            value={text}
            onChangeText={setText}
            placeholder="Type a message..."
            placeholderTextColor="#94a3b8"
          />
          <TouchableOpacity style={s.sendBtn} onPress={sendChat} disabled={sending}>
            <Text style={s.sendTxt}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f1f5f9' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 54, padding: 16, backgroundColor: '#312e81', gap: 8 },
  back: { fontSize: 32, color: '#fff' },
  title: { fontSize: 17, fontWeight: '800', color: '#fff', flex: 1 },
  statusCard: { backgroundColor: '#fff', padding: 16, borderRadius: 16, marginBottom: 12 },
  statusLabel: { fontSize: 16, fontWeight: '800', color: '#6366f1' },
  riderName: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4, lineHeight: 20 },
  locCard: { backgroundColor: '#eef2ff', padding: 16, borderRadius: 16, marginBottom: 12 },
  locTitle: { fontWeight: '800', color: '#312e81', marginBottom: 8 },
  coords: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13, color: '#4338ca' },
  mapBtn: { marginTop: 10, backgroundColor: '#6366f1', padding: 10, borderRadius: 10, alignSelf: 'flex-start' },
  mapBtnTxt: { color: '#fff', fontWeight: '700' },
  feeCard: { backgroundColor: '#0f172a', padding: 16, borderRadius: 16 },
  feeLine: { color: '#94a3b8', fontSize: 14 },
  feeTotal: { color: '#10b981', fontSize: 18, fontWeight: '800', marginTop: 8 },
  chatBox: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e2e8f0', padding: 12, paddingBottom: 28 },
  chatTitle: { fontWeight: '800', marginBottom: 8, color: '#0f172a' },
  chatRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  chatInput: { flex: 1, backgroundColor: '#f1f5f9', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: '#0f172a' },
  sendBtn: { backgroundColor: '#6366f1', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12 },
  sendTxt: { color: '#fff', fontWeight: '800' },
  bubble: { padding: 10, borderRadius: 12, marginBottom: 6, maxWidth: '85%' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#6366f1' },
  bubbleThem: { alignSelf: 'flex-start', backgroundColor: '#e2e8f0' },
  bubbleTxt: { fontSize: 14 },
});
