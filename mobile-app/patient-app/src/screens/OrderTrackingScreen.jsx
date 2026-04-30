import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Modal, TextInput, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { orderAPI, ratingAPI } from '../services/api';

const STEPS = [
  { key: 'placed',     icon: '📋', label: 'Order Placed',        desc: 'Your order has been sent to the pharmacy' },
  { key: 'accepted',   icon: '✅', label: 'Accepted',             desc: 'Pharmacy is preparing your medicines' },
  { key: 'assigned',   icon: '🛵', label: 'Rider Assigned',       desc: 'A rider will pick up your order' },
  { key: 'on_the_way', icon: '🚗', label: 'On The Way',           desc: 'Your order is heading to you!' },
  { key: 'reached',    icon: '📍', label: 'Reached Your Location', desc: 'Rider has arrived at your doorstep!' },
  { key: 'delivered',  icon: '🎉', label: 'Delivered',            desc: 'Order delivered successfully!' },
];

const PATIENT_CAN_CANCEL = ['placed', 'accepted'];

function StepperItem({ step, index, currentIndex }) {
  const done   = index < currentIndex;
  const active = index === currentIndex;
  const future = index > currentIndex;

  return (
    <View style={st.stepRow}>
      <View style={st.stepLeft}>
        <View style={[st.circle, done && st.circleDone, active && st.circleActive, future && st.circleFuture]}>
          {done
            ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>✓</Text>
            : active
            ? <Text style={{ fontSize: 16 }}>{step.icon}</Text>
            : <Text style={{ color: '#64748b', fontWeight: '700', fontSize: 12 }}>{index + 1}</Text>}
        </View>
        {index < STEPS.length - 1 && (
          <View style={[st.line, done && st.lineDone]} />
        )}
      </View>
      <View style={[st.stepInfo, index < STEPS.length - 1 && { paddingBottom: 28 }]}>
        <Text style={[st.stepLabel, future && st.stepLabelFuture]}>{step.label}</Text>
        {active && <Text style={st.stepDesc}>{step.desc}</Text>}
      </View>
    </View>
  );
}

export default function OrderTrackingScreen({ route, navigation }) {
  const rawId = route.params?.orderId;
  const orderId = rawId != null && String(rawId).trim() !== '' ? String(rawId) : '';

  const [order,      setOrder]  = useState(null);
  const [loading,    setLoad]   = useState(true);
  const [loadError,  setErr]    = useState('');
  const [rateOpen,   setRateOpen] = useState(false);
  const [stars,      setStars]  = useState(0);
  const [review,     setReview] = useState('');
  const [submitting, setSub]    = useState(false);
  const [cancelling, setCancel] = useState(false);
  const [riderStars, setRiderStars] = useState(0);

  const load = useCallback(async () => {
    if (!orderId) {
      setOrder(null);
      setErr('Missing order id.');
      setLoad(false);
      return;
    }
    setErr('');
    try {
      const res = await orderAPI.getById(orderId);
      setOrder(res.data.order);
    } catch (err) {
      setOrder(null);
      const msg = err.response?.data?.message
        || err.message
        || 'Could not load this order. Check your connection and API URL (EXPO_PUBLIC_API_URL).';
      setErr(msg);
    } finally {
      setLoad(false);
    }
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      if (!orderId) return undefined;
      load();
      const interval = setInterval(load, 20000);
      return () => clearInterval(interval);
    }, [orderId, load])
  );

  const cancelOrder = () => {
    Alert.alert(
      'Cancel order?',
      'The pharmacy will see this order as cancelled. You cannot undo this.',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, cancel',
          style: 'destructive',
          onPress: async () => {
            setCancel(true);
            try {
              await orderAPI.updateStatus(orderId, { status: 'cancelled' });
              await load();
              Alert.alert('Cancelled', 'Your order has been cancelled.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || 'Could not cancel order.');
            } finally {
              setCancel(false);
            }
          },
        },
      ]
    );
  };

  const submitRating = async () => {
    if (stars === 0) { Alert.alert('Please select a star rating'); return; }
    const hasRider = Boolean(order?.riderId);
    // Default rider stars when a rider was assigned (independent or pharmacy) so submit is never blocked by a stale 0.
    const riderRatingOut = hasRider ? Math.min(5, Math.max(1, riderStars || 5)) : undefined;
    setSub(true);
    try {
      const idForRating = order?._id != null ? String(order._id) : String(orderId);
      await ratingAPI.submit({
        orderId: idForRating,
        rating: stars,
        review,
        ...(hasRider ? { riderRating: riderRatingOut } : {}),
      });
      setRateOpen(false);
      Alert.alert('Thank You!', 'Your rating has been submitted.');
      load();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Could not submit rating.');
    } finally { setSub(false); }
  };

  if (!orderId) {
    return (
      <View style={st.screen}>
        <View style={st.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={st.backBtn}>
            <Text style={st.backArrow}>‹</Text>
          </TouchableOpacity>
          <View>
            <Text style={st.headerTitle}>Order</Text>
            <Text style={st.headerSub}>Tracking</Text>
          </View>
        </View>
        <View style={st.center}>
          <Text style={st.errTxt}>No order was selected.</Text>
          <TouchableOpacity style={st.retryBtn} onPress={() => navigation.goBack()}>
            <Text style={st.retryBtnTxt}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (loading && !order) return (
    <View style={st.center}><ActivityIndicator size="large" color="#10b981" /></View>
  );

  if (!order) {
    return (
      <View style={st.screen}>
        <View style={st.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={st.backBtn}>
            <Text style={st.backArrow}>‹</Text>
          </TouchableOpacity>
          <View>
            <Text style={st.headerTitle}>Order</Text>
            <Text style={st.headerSub}>Tracking</Text>
          </View>
        </View>
        <View style={st.center}>
          <Text style={st.errTxt}>{loadError || 'Order not found'}</Text>
          <TouchableOpacity style={st.retryBtn} onPress={() => { setLoad(true); load(); }}>
            <Text style={st.retryBtnTxt}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const isCancelled = order.status === 'cancelled';
  const currentIdx = isCancelled ? -1 : STEPS.findIndex(s => s.key === order.status);
  const currentStep = isCancelled
    ? { icon: '⛔', label: 'Order cancelled', desc: 'This order will not be delivered.' }
    : (currentIdx >= 0 ? STEPS[currentIdx] : {
        icon: '📋',
        label: order.status?.replace(/_/g, ' ') || 'In progress',
        desc: 'Your order is being processed.',
      });
  const isDelivered = order.status === 'delivered';
  const isReached   = order.status === 'reached';
  const canPatientCancel = PATIENT_CAN_CANCEL.includes(order.status);

  return (
    <View style={st.screen}>
      <View style={st.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={st.backBtn}>
          <Text style={st.backArrow}>‹</Text>
        </TouchableOpacity>
        <View>
          <Text style={st.headerTitle}>Order #{order._id.slice(-6).toUpperCase()}</Text>
          <Text style={st.headerSub}>Live tracking</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
        {/* Status Banner */}
        <View style={[
          st.banner,
          isDelivered && st.bannerGreen,
          isReached && st.bannerOrange,
          isCancelled && st.bannerCancelled,
        ]}>
          <Text style={st.bannerIcon}>{currentStep?.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.bannerTitle}>{currentStep?.label}</Text>
            <Text style={st.bannerDesc}>{currentStep?.desc}</Text>
          </View>
          {!isDelivered && !isCancelled && (
            <ActivityIndicator size="small" color="#6366f1" />
          )}
        </View>

        {/* Stepper — hidden when cancelled */}
        {!isCancelled && (
          <View style={st.card}>
            <Text style={st.cardTitle}>Delivery Progress</Text>
            {STEPS.map((step, i) => (
              <StepperItem key={step.key} step={step} index={i} currentIndex={currentIdx} />
            ))}
          </View>
        )}

        {canPatientCancel && (
          <TouchableOpacity
            style={[st.cancelBtn, cancelling && { opacity: 0.6 }]}
            onPress={cancelOrder}
            disabled={cancelling}
          >
            {cancelling
              ? <ActivityIndicator color="#b91c1c" />
              : <Text style={st.cancelBtnTxt}>Cancel order</Text>}
          </TouchableOpacity>
        )}

        {/* Rider Info */}
        {order.riderId && (
          <View style={st.card}>
            <Text style={st.cardTitle}>🛵 Your Rider</Text>
            <View style={st.infoRow}><Text style={st.infoKey}>Name</Text><Text style={st.infoVal}>{order.riderId.name}</Text></View>
            <View style={st.infoRow}><Text style={st.infoKey}>Phone</Text><Text style={[st.infoVal, { color: '#10b981' }]}>{order.riderId.phone}</Text></View>
          </View>
        )}

        {/* Pharmacy */}
        <View style={st.card}>
          <Text style={st.cardTitle}>🏥 Pharmacy</Text>
          <Text style={st.infoVal}>{order.pharmacyId?.pharmacyName}</Text>
          <Text style={[st.infoKey, { marginTop: 4 }]}>{order.pharmacyId?.address}</Text>
          {order.pharmacyId?.contactNumber && (
            <Text style={[st.infoKey, { color: '#10b981', marginTop: 4 }]}>{order.pharmacyId.contactNumber}</Text>
          )}
        </View>

        {/* Order Items */}
        <View style={st.card}>
          <Text style={st.cardTitle}>💊 Items Ordered</Text>
          {order.medicines.map((m, i) => (
            <View key={i} style={st.infoRow}>
              <Text style={st.infoKey}>{m.medicineName} × {m.quantity}</Text>
              <Text style={st.infoVal}>Rs.{m.totalPrice}</Text>
            </View>
          ))}
          <View style={st.totalRow}>
            <Text style={[st.infoKey, { fontWeight: '700', color: '#0f172a' }]}>Total Paid</Text>
            <Text style={st.totalVal}>Rs.{order.totalAmount}</Text>
          </View>
        </View>

        {/* Rate Button */}
        {isDelivered && !order.isRated && (
          <TouchableOpacity style={st.rateBtn} onPress={() => { setRiderStars(order.riderId ? 5 : 0); setRateOpen(true); }}>
            <Text style={st.rateIcon}>⭐</Text>
            <Text style={st.rateTxt}>Rate This Order</Text>
          </TouchableOpacity>
        )}
        {order.isRated && (
          <View style={st.ratedBadge}>
            <Text style={{ color: '#16a34a', fontWeight: '600', fontSize: 14 }}>⭐ You rated this order</Text>
          </View>
        )}
      </ScrollView>

      {/* Rating Modal */}
      <Modal visible={rateOpen} transparent animationType="slide">
        <View style={st.modalOverlay}>
          <View style={st.modalSheet}>
            <Text style={st.modalTitle}>Rate Your Experience</Text>
            <Text style={st.modalSub}>{order.pharmacyId?.pharmacyName}</Text>
            <Text style={st.modalLabel}>Pharmacy</Text>
            <View style={st.starsRow}>
              {[1,2,3,4,5].map(n => (
                <TouchableOpacity key={n} onPress={() => setStars(n)}>
                  <Text style={{ fontSize: 44, color: n <= stars ? '#f59e0b' : '#1e293b' }}>★</Text>
                </TouchableOpacity>
              ))}
            </View>
            {order.riderId ? (
              <>
                <Text style={[st.modalLabel, { marginTop: 16 }]}>Rider delivery</Text>
                <View style={st.starsRow}>
                  {[1,2,3,4,5].map(n => (
                    <TouchableOpacity key={`r-${n}`} onPress={() => setRiderStars(n)}>
                      <Text style={{ fontSize: 44, color: n <= riderStars ? '#38bdf8' : '#1e293b' }}>★</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            <TextInput
              value={review}
              onChangeText={setReview}
              placeholder="Write a review (optional)..."
              placeholderTextColor="#475569"
              multiline
              numberOfLines={3}
              style={st.reviewInput}
            />
            <TouchableOpacity
              style={[st.submitBtn, submitting && { opacity: 0.6 }]}
              onPress={submitRating}
              disabled={submitting}>
              {submitting
                ? <ActivityIndicator color="#fff" />
                : <Text style={st.submitTxt}>Submit Rating</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setRateOpen(false)} style={{ marginTop: 12 }}>
              <Text style={{ textAlign: 'center', color: '#64748b', fontSize: 14 }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  screen:      { flex: 1, backgroundColor: '#f1f5f9' },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:      { flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, backgroundColor: '#0f172a', gap: 8 },
  backBtn:     { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  backArrow:   { fontSize: 34, color: '#fff', lineHeight: 38 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#fff' },
  headerSub:   { fontSize: 12, color: '#64748b', marginTop: 2 },
  scroll:      { padding: 16, gap: 12, paddingBottom: 40 },
  banner:      { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#1e293b', padding: 18, borderRadius: 20, borderLeftWidth: 4, borderLeftColor: '#6366f1' },
  bannerGreen:  { borderLeftColor: '#10b981' },
  bannerOrange: { borderLeftColor: '#f59e0b' },
  bannerCancelled: { borderLeftColor: '#94a3b8', backgroundColor: '#334155' },
  bannerIcon:  { fontSize: 32 },
  bannerTitle: { fontSize: 17, fontWeight: '700', color: '#fff' },
  bannerDesc:  { fontSize: 13, color: '#94a3b8', marginTop: 3 },
  card:        { backgroundColor: '#fff', borderRadius: 20, padding: 18, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, elevation: 3 },
  cardTitle:   { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 16 },
  stepRow:     { flexDirection: 'row', gap: 14 },
  stepLeft:    { alignItems: 'center' },
  circle:      { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#334155' },
  circleDone:  { backgroundColor: '#10b981', borderColor: '#10b981' },
  circleActive:{ backgroundColor: '#1e293b', borderColor: '#6366f1', borderWidth: 3 },
  circleFuture:{ backgroundColor: '#f1f5f9', borderColor: '#e2e8f0' },
  line:        { width: 2, flex: 1, backgroundColor: '#1e293b', marginVertical: 4 },
  lineDone:    { backgroundColor: '#10b981' },
  stepInfo:    { flex: 1, paddingTop: 6 },
  stepLabel:   { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  stepLabelFuture: { color: '#94a3b8' },
  stepDesc:    { fontSize: 12, color: '#64748b', marginTop: 4 },
  infoRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  infoKey:     { fontSize: 13, color: '#64748b' },
  infoVal:     { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  totalRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12, marginTop: 4 },
  totalVal:    { fontSize: 20, fontWeight: '800', color: '#10b981' },
  rateBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#fef9c3', borderRadius: 16, paddingVertical: 16, borderWidth: 1.5, borderColor: '#fde68a' },
  rateIcon:    { fontSize: 22 },
  rateTxt:     { fontSize: 16, fontWeight: '700', color: '#92400e' },
  ratedBadge:  { backgroundColor: '#f0fdf4', borderRadius: 16, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#bbf7d0' },
  modalOverlay:{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalSheet:  { backgroundColor: '#0f172a', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, paddingBottom: 44 },
  modalTitle:  { fontSize: 22, fontWeight: '700', color: '#fff', textAlign: 'center', marginBottom: 4 },
  modalSub:    { fontSize: 14, color: '#64748b', textAlign: 'center', marginBottom: 8 },
  modalLabel:  { fontSize: 12, fontWeight: '700', color: '#94a3b8', textAlign: 'center', marginBottom: 8 },
  starsRow:    { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 24 },
  reviewInput: { backgroundColor: '#1e293b', borderRadius: 14, padding: 14, color: '#fff', fontSize: 14, minHeight: 80, textAlignVertical: 'top', marginBottom: 16 },
  submitBtn:   { backgroundColor: '#10b981', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  submitTxt:   { color: '#fff', fontWeight: '800', fontSize: 16 },
  cancelBtn:   { backgroundColor: '#fef2f2', borderRadius: 16, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#fecaca' },
  cancelBtnTxt:{ color: '#b91c1c', fontWeight: '700', fontSize: 15 },
  errTxt:      { color: '#64748b', fontSize: 15, textAlign: 'center', paddingHorizontal: 24, lineHeight: 22 },
  retryBtn:    { marginTop: 16, backgroundColor: '#10b981', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 },
  retryBtnTxt: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
