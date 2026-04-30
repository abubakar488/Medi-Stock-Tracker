import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Linking, Share, Alert,
} from 'react-native';
import { riderOrderAPI } from '../services/api';

export default function OrderDetailScreen({ orderId, onBack }) {
  const [order,   setOrder]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy,    setBusy]    = useState(false);

  const load = async () => {
    try {
      const res = await riderOrderAPI.getById(orderId);
      setOrder(res.data.order);
    } catch {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [orderId]);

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
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: '#10b981' }, busy && s.actionBtnDim]}
                onPress={() => updateStatus('delivered')}
                disabled={busy}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={s.actionBtnIcon}>✅</Text>
                    <Text style={s.actionBtnTxt}>Mark as Delivered</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {isDelivered && (
          <View style={s.deliveredCard}>
            <Text style={{ fontSize: 40, marginBottom: 12 }}>🎉</Text>
            <Text style={s.deliveredCardTitle}>Order Delivered!</Text>
            <Text style={s.deliveredCardSub}>Great job! The order was delivered successfully.</Text>
          </View>
        )}

        {isCancelled && (
          <View style={s.cancelledCard}>
            <Text style={{ fontSize: 40, marginBottom: 12 }}>⛔</Text>
            <Text style={s.cancelledTitle}>Order Cancelled</Text>
            <Text style={s.cancelledSub}>This order was cancelled. You do not need to deliver it.</Text>
          </View>
        )}

      </ScrollView>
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
