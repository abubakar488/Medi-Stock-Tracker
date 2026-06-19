import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Linking, Share, Alert, TextInput,
  Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { riderOrderAPI, riderOrderChatAPI, riderCashAPI } from '../services/api';

export default function OrderDetailScreen({ orderId, onBack }) {
  const [order,   setOrder]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy,    setBusy]    = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [cashBusy, setCashBusy] = useState(false);
  const [cashDone, setCashDone] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatAvailable, setChatAvailable] = useState(false);

  const loadChat = async () => {
    try {
      const res = await riderOrderChatAPI.getMessages(orderId);
      setChatMessages(res.data.messages || []);
      setChatAvailable(res.data.chatAvailable || false);
    } catch { setChatAvailable(false); }
  };

  const load = async () => {
    try {
      const res = await riderOrderAPI.getById(orderId);
      setOrder(res.data.order);
      await loadChat();
    } catch {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [orderId]);

  useEffect(() => {
    if (order?.paymentStatus === 'collected') {
      setCashDone(true);
      if (order.cashCollectedAmount) setCashAmount(String(order.cashCollectedAmount));
    }
  }, [order?.paymentStatus, order?.cashCollectedAmount]);

  const updateStatus = async (newStatus) => {
    Alert.alert(
      'Confirm',
      newStatus === 'on_the_way'
        ? 'Confirm you have picked up the order and are heading to the customer?'
        : newStatus === 'reached'
        ? 'Confirm that you have reached the customer location?'
        : 'Confirm that the order has been delivered to the customer?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: async () => {
            setBusy(true);
            try {
              await riderOrderAPI.updateStatus(orderId, { status: newStatus });
              await load();
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || 'Update failed. Try again.');
            } finally { setBusy(false); }
          }
        },
      ]
    );
  };

  const openMaps = () => {
    if (!order?.deliveryLocation?.coordinates) return;
    const [lng, lat] = order.deliveryLocation.coordinates;
    Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`);
  };

  const shareLocation = async () => {
    if (!order?.deliveryLocation?.coordinates) return;
    const [lng, lat] = order.deliveryLocation.coordinates;
    const url = `https://maps.google.com/?q=${lat},${lng}`;
    await Share.share({
      message: `📍 Delivery Location\n${order.deliveryLocation?.address || ''}\n\n${url}`,
      title:   'Customer Location',
    });
  };

  const callCustomer = () => {
    if (!order?.patientId?.phone) return;
    Linking.openURL(`tel:${order.patientId.phone}`);
  };

  const handleSendDeliveryOtp = async () => {
    setBusy(true);
    try {
      await riderOrderAPI.sendDeliveryOtp(orderId);
      setOtpSent(true);
      Alert.alert('OTP Sent', 'OTP has been sent to the patient phone number.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to send OTP. Check SMS Gateway app.');
    } finally { setBusy(false); }
  };

  const handleVerifyDeliveryOtp = async () => {
    if (!deliveryOtp || deliveryOtp.length !== 6) {
      Alert.alert('Error', 'Please enter the 6-digit OTP from the patient.');
      return;
    }
    setBusy(true);
    try {
      await riderOrderAPI.verifyDeliveryOtp(orderId, { otp: deliveryOtp });
      await load();
      Alert.alert('Success', 'Delivery confirmed! Order marked as delivered.');
      setDeliveryOtp('');
      setOtpSent(false);
    } catch (err) {
      Alert.alert('Wrong OTP', err.response?.data?.message || 'OTP is incorrect. Ask the patient again.');
    } finally { setBusy(false); }
  };

  const handleCashCollection = async () => {
    const amount = parseFloat(cashAmount);
    if (!cashAmount || isNaN(amount) || amount < 0) {
      Alert.alert('Error', 'Please enter a valid amount.');
      return;
    }
    Alert.alert(
      'Confirm Cash Collection',
      `You collected Rs.${amount} from the patient. Submit this to the pharmacy?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            setCashBusy(true);
            try {
              await riderCashAPI.recordCollection(orderId, amount);
              setCashDone(true);
              Alert.alert('Done', 'Cash collection recorded successfully.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || 'Failed to record cash.');
            } finally { setCashBusy(false); }
          },
        },
      ]
    );
  };

  if (loading) return (
    <View style={s.center}>
      <ActivityIndicator size="large" color="#10b981" />
    </View>
  );

  if (!order) return (
    <View style={s.center}>
      <Text style={{ color: '#64748b', fontSize: 16 }}>Order not found</Text>
      <TouchableOpacity onPress={onBack} style={s.backBtn2}>
        <Text style={{ color: '#10b981', fontWeight: '600' }}>Go Back</Text>
      </TouchableOpacity>
    </View>
  );

  const isAssigned  = order.status === 'assigned';
  const isOnTheWay  = order.status === 'on_the_way';
  const isReached   = order.status === 'reached';
  const isDelivered = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled';

  return (
    <View style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={onBack} style={s.backBtn}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <View>
          <Text style={s.headerTitle}>Order #{order._id.slice(-6).toUpperCase()}</Text>
          <Text style={s.headerStatus}>
            {order.status === 'reached'
              ? '📍 REACHED LOCATION'
              : isCancelled
              ? 'CANCELLED'
              : order.status.replace('_', ' ').toUpperCase()}
          </Text>
        </View>
        {isDelivered && (
          <View style={s.deliveredBadge}>
            <Text style={s.deliveredTxt}>✓ Done</Text>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Customer Card */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Text style={s.cardTitle}>👤 Customer</Text>
            <TouchableOpacity style={s.callBtn} onPress={callCustomer}>
              <Text style={s.callBtnIcon}>📞</Text>
              <Text style={s.callBtnTxt}>Call</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.bigName}>{order.patientId?.name}</Text>
          <Text style={s.phoneTxt}>{order.patientId?.phone}</Text>
        </View>

        {/* Location Card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>📍 Delivery Address</Text>
          <Text style={s.addressTxt}>
            {order.deliveryLocation?.address ||
             `${order.deliveryLocation?.coordinates?.[1]?.toFixed(5)}, ${order.deliveryLocation?.coordinates?.[0]?.toFixed(5)}`}
          </Text>
          <View style={s.locBtns}>
            <TouchableOpacity style={[s.locBtn, { backgroundColor: '#3b82f6' }]} onPress={openMaps}>
              <Text style={s.locBtnIcon}>🗺️</Text>
              <Text style={s.locBtnTxt}>Open in Maps</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.locBtn, { backgroundColor: '#f59e0b' }]} onPress={shareLocation}>
              <Text style={s.locBtnIcon}>📤</Text>
              <Text style={s.locBtnTxt}>Share Location</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Pharmacy Card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>🏥 From Pharmacy</Text>
          <Text style={s.bigName}>{order.pharmacyId?.pharmacyName}</Text>
          <Text style={s.phoneTxt}>{order.pharmacyId?.address}</Text>
          {order.pharmacyId?.contactNumber && (
            <Text style={[s.phoneTxt, { color: '#10b981' }]}>{order.pharmacyId.contactNumber}</Text>
          )}
        </View>

        {/* Order Items */}
        <View style={s.card}>
          <Text style={s.cardTitle}>💊 Order Items</Text>
          {order.medicines.map((m, i) => (
            <View key={i} style={s.itemRow}>
              <Text style={s.itemName}>{m.medicineName} × {m.quantity}</Text>
              <Text style={s.itemPrice}>Rs.{m.totalPrice}</Text>
            </View>
          ))}
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Total to Collect</Text>
            <Text style={s.totalValue}>Rs.{order.totalAmount}</Text>
          </View>
        </View>

        {/* Action Buttons */}
        {!isDelivered && !isCancelled && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Update Delivery Status</Text>
            {isAssigned && (
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: '#6366f1' }, busy && s.actionBtnDim]}
                onPress={() => updateStatus('on_the_way')}
                disabled={busy}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={s.actionBtnIcon}>🚗</Text>
                    <Text style={s.actionBtnTxt}>I've Picked Up — Start Delivery</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
            {isOnTheWay && (
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: '#f59e0b' }, busy && s.actionBtnDim]}
                onPress={() => updateStatus('reached')}
                disabled={busy}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={s.actionBtnIcon}>📍</Text>
                    <Text style={s.actionBtnTxt}>Reached Customer Location</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
            {isReached && (
              <View style={[s.card, { borderColor: '#f59e0b' }]}>
                <Text style={s.cardTitle}>🔐 Delivery Verification</Text>
                {!otpSent ? (
                  <>
                    <Text style={{ color: '#94a3b8', fontSize: 13, marginBottom: 16, lineHeight: 20 }}>
                      You have reached the customer location. Send an OTP to the patient phone to verify delivery.
                    </Text>
                    <TouchableOpacity
                      style={[s.actionBtn, { backgroundColor: '#f59e0b' }, busy && s.actionBtnDim]}
                      onPress={handleSendDeliveryOtp}
                      disabled={busy}
                    >
                      {busy
                        ? <ActivityIndicator color="#fff" />
                        : <>
                            <Text style={s.actionBtnIcon}>📱</Text>
                            <Text style={s.actionBtnTxt}>Send OTP to Patient</Text>
                          </>}
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Text style={{ color: '#6ee7b7', fontSize: 13, marginBottom: 12 }}>
                      OTP sent to patient phone. Ask the patient for the OTP code.
                    </Text>
                    <TextInput
                      style={{
                        backgroundColor: '#0f172a', borderRadius: 12, padding: 14,
                        color: '#fff', fontSize: 24, fontWeight: '800', textAlign: 'center',
                        letterSpacing: 10, borderWidth: 1, borderColor: '#334155', marginBottom: 12,
                      }}
                      placeholder="Patient OTP"
                      placeholderTextColor="#475569"
                      keyboardType="numeric"
                      maxLength={6}
                      value={deliveryOtp}
                      onChangeText={setDeliveryOtp}
                    />
                    <TouchableOpacity
                      style={[s.actionBtn, { backgroundColor: '#10b981' }, busy && s.actionBtnDim]}
                      onPress={handleVerifyDeliveryOtp}
                      disabled={busy}
                    >
                      {busy
                        ? <ActivityIndicator color="#fff" />
                        : <>
                            <Text style={s.actionBtnIcon}>🔓</Text>
                            <Text style={s.actionBtnTxt}>Verify OTP & Complete Delivery</Text>
                          </>}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleSendDeliveryOtp} style={{ marginTop: 10, alignItems: 'center' }}>
                      <Text style={{ color: '#64748b', fontSize: 12 }}>Resend OTP</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}
            {chatAvailable && (
              <TouchableOpacity
                style={{ backgroundColor: '#1e293b', borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}
                onPress={() => { setChatOpen(true); loadChat(); }}
              >
                <Text style={{ fontSize: 20 }}>💬</Text>
                <Text style={{ color: '#a5b4fc', fontWeight: '700', fontSize: 15 }}>Chat with Patient</Text>
                {chatMessages.length > 0 && (
                  <View style={{ backgroundColor: '#6366f1', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 'auto' }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{chatMessages.length}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {isDelivered && (
          <>
            <View style={s.deliveredCard}>
              <Text style={{ fontSize: 40, marginBottom: 12 }}>🎉</Text>
              <Text style={s.deliveredCardTitle}>Order Delivered!</Text>
              <Text style={s.deliveredCardSub}>Great job! The order was delivered successfully.</Text>
            </View>

            {!cashDone ? (
              <View style={[s.card, { borderColor: '#f59e0b', marginTop: 12 }]}>
                <Text style={s.cardTitle}>💰 Cash Collection</Text>
                <Text style={{ color: '#94a3b8', fontSize: 13, marginBottom: 12, lineHeight: 20 }}>
                  Enter the cash amount you collected from the patient and submit it to the pharmacy.
                </Text>
                <Text style={{ color: '#cbd5e1', fontSize: 13, marginBottom: 6 }}>
                  Order Total: <Text style={{ color: '#10b981', fontWeight: '800' }}>Rs.{order.totalAmount}</Text>
                </Text>
                <TextInput
                  style={{
                    backgroundColor: '#0f172a', borderRadius: 12, padding: 14,
                    color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center',
                    borderWidth: 1, borderColor: '#334155', marginBottom: 12,
                  }}
                  placeholder="Amount Collected (Rs.)"
                  placeholderTextColor="#475569"
                  keyboardType="numeric"
                  value={cashAmount}
                  onChangeText={setCashAmount}
                />
                <TouchableOpacity
                  style={[s.actionBtn, { backgroundColor: '#f59e0b' }, cashBusy && s.actionBtnDim]}
                  onPress={handleCashCollection}
                  disabled={cashBusy}
                >
                  {cashBusy
                    ? <ActivityIndicator color="#fff" />
                    : <>
                        <Text style={s.actionBtnIcon}>💵</Text>
                        <Text style={s.actionBtnTxt}>Submit Cash to Pharmacy</Text>
                      </>}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[s.card, { borderColor: '#10b981', marginTop: 12, alignItems: 'center' }]}>
                <Text style={{ fontSize: 32, marginBottom: 8 }}>💵</Text>
                <Text style={{ color: '#10b981', fontWeight: '800', fontSize: 16 }}>Cash Submitted!</Text>
                <Text style={{ color: '#94a3b8', fontSize: 13, marginTop: 4 }}>
                  Rs.{cashAmount} recorded successfully.
                </Text>
              </View>
            )}
          </>
        )}

        {isCancelled && (
          <View style={s.cancelledCard}>
            <Text style={{ fontSize: 40, marginBottom: 12 }}>⛔</Text>
            <Text style={s.cancelledTitle}>Order Cancelled</Text>
            <Text style={s.cancelledSub}>This order was cancelled. You do not need to deliver it.</Text>
          </View>
        )}

      </ScrollView>

      <Modal visible={chatOpen} animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#0f172a' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b', gap: 12 }}>
            <TouchableOpacity onPress={() => setChatOpen(false)}>
              <Text style={{ fontSize: 32, color: '#fff' }}>‹</Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#fff', flex: 1 }}>Chat with Patient</Text>
            <TouchableOpacity onPress={loadChat}>
              <Text style={{ fontSize: 20, color: '#10b981' }}>↻</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1, padding: 16 }} contentContainerStyle={{ paddingBottom: 20 }}>
            {chatMessages.length === 0 && (
              <Text style={{ color: '#475569', textAlign: 'center', marginTop: 40 }}>No messages yet.</Text>
            )}
            {chatMessages.map((msg) => {
              const isMe = msg.senderRole === 'rider';
              return (
                <View key={String(msg._id)} style={{ alignItems: isMe ? 'flex-end' : 'flex-start', marginBottom: 10 }}>
                  <View style={{ backgroundColor: isMe ? '#10b981' : '#1e293b', borderRadius: 14, padding: 12, maxWidth: '80%' }}>
                    <Text style={{ color: '#fff', fontSize: 14 }}>{msg.text}</Text>
                    <Text style={{ color: isMe ? '#a7f3d0' : '#64748b', fontSize: 10, marginTop: 4 }}>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', padding: 12, paddingBottom: Platform.OS === 'ios' ? 30 : 12, borderTopWidth: 1, borderTopColor: '#1e293b', gap: 10 }}>
            <TextInput
              style={{ flex: 1, backgroundColor: '#1e293b', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: '#fff', fontSize: 14 }}
              placeholder="Type a message..."
              placeholderTextColor="#475569"
              value={chatText}
              onChangeText={setChatText}
              multiline
            />
            <TouchableOpacity
              style={{ backgroundColor: '#10b981', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center', opacity: sendingChat ? 0.6 : 1 }}
              onPress={async () => {
                const t = chatText.trim();
                if (!t) return;
                setSendingChat(true);
                try {
                  await riderOrderChatAPI.sendMessage(orderId, t);
                  setChatText('');
                  await loadChat();
                } catch (e) {
                  Alert.alert('Chat', e.response?.data?.message || 'Could not send.');
                } finally { setSendingChat(false); }
              }}
              disabled={sendingChat}
            >
              {sendingChat ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>↑</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen:            { flex: 1, backgroundColor: '#0f172a' },
  center:            { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  backBtn2:          { marginTop: 16 },
  header:            { flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, gap: 12 },
  backBtn:           { width: 40, height: 40, backgroundColor: '#1e293b', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backArrow:         { fontSize: 28, color: '#fff', lineHeight: 32 },
  headerTitle:       { fontSize: 18, fontWeight: '700', color: '#fff' },
  headerStatus:      { fontSize: 12, color: '#64748b', marginTop: 2 },
  deliveredBadge:    { marginLeft: 'auto', backgroundColor: '#064e3b', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  deliveredTxt:      { fontSize: 12, fontWeight: '700', color: '#10b981' },
  scroll:            { padding: 16, gap: 12, paddingBottom: 40 },
  card:              { backgroundColor: '#1e293b', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#334155' },
  cardHeader:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardTitle:         { fontSize: 14, fontWeight: '600', color: '#94a3b8' },
  callBtn:           { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#10b981', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 12 },
  callBtnIcon:       { fontSize: 14 },
  callBtnTxt:        { color: '#fff', fontWeight: '700', fontSize: 14 },
  bigName:           { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 4 },
  phoneTxt:          { fontSize: 14, color: '#64748b', marginTop: 2 },
  addressTxt:        { fontSize: 14, color: '#cbd5e1', lineHeight: 22, marginTop: 4, marginBottom: 16 },
  locBtns:           { flexDirection: 'row', gap: 10 },
  locBtn:            { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12 },
  locBtnIcon:        { fontSize: 14 },
  locBtnTxt:         { color: '#fff', fontWeight: '700', fontSize: 13 },
  itemRow:           { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#0f172a' },
  itemName:          { fontSize: 14, color: '#cbd5e1' },
  itemPrice:         { fontSize: 14, fontWeight: '600', color: '#fff' },
  totalRow:          { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, marginTop: 4 },
  totalLabel:        { fontSize: 14, fontWeight: '700', color: '#94a3b8' },
  totalValue:        { fontSize: 22, fontWeight: '800', color: '#10b981' },
  actionBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16, borderRadius: 16 },
  actionBtnDim:      { opacity: 0.6 },
  actionBtnIcon:     { fontSize: 20 },
  actionBtnTxt:      { color: '#fff', fontWeight: '800', fontSize: 15 },
  deliveredCard:     { backgroundColor: '#064e3b', borderRadius: 20, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#065f46' },
  deliveredCardTitle:{ fontSize: 20, fontWeight: '800', color: '#10b981', marginBottom: 6 },
  deliveredCardSub:  { fontSize: 14, color: '#6ee7b7', textAlign: 'center', lineHeight: 22 },
  cancelledCard:     { backgroundColor: '#334155', borderRadius: 20, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#475569' },
  cancelledTitle:    { fontSize: 18, fontWeight: '800', color: '#f87171', marginBottom: 6 },
  cancelledSub:      { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 22 },
});
