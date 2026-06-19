import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Modal, TextInput, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { orderAPI, ratingAPI, deliveryJobAPI, orderChatAPI } from '../services/api';

const STEPS = [
  { key: 'placed',     icon: '📋', label: 'Order Placed',        desc: 'Your order has been sent to the pharmacy' },
  { key: 'accepted',   icon: '🏥', label: 'Accepted',             desc: 'Pharmacy is preparing your medicines' },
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
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [deliveryJob, setDeliveryJob] = useState(null);
  const [nearbyRiders, setNearbyRiders] = useState([]);
  const [ridersLoading, setRidersLoading] = useState(false);
  const [requestingJob, setRequestingJob] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatAvailable, setChatAvailable] = useState(false);

  const loadChat = async () => {
    if (!orderId) return;
    try {
      const res = await orderChatAPI.getMessages(orderId);
      setChatMessages(res.data.messages || []);
      setChatAvailable(res.data.chatAvailable || false);
    } catch {
      setChatAvailable(false);
    }
  };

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
      const o = res.data.order;
      setOrder(o);
      setDeliveryJob(res.data.deliveryJob || null);

      if (o?.riderType === 'independent' && o.status === 'accepted' && !o.riderId) {
        setRidersLoading(true);
        try {
          const coords = o.deliveryLocation?.coordinates;
          const lng = coords?.[0];
          const lat = coords?.[1];
          const phId = o.pharmacyId?._id || o.pharmacyId;
          const ridersRes = await orderAPI.getNearbyIndependentRiders(phId, lat, lng);
          setNearbyRiders(ridersRes.data.riders || []);
        } catch {
          setNearbyRiders([]);
        } finally {
          setRidersLoading(false);
        }
      } else {
        setNearbyRiders([]);
      }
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
      loadChat();
      const interval = setInterval(() => { load(); loadChat(); }, 15000);
      return () => clearInterval(interval);
    }, [orderId, load])
  );

  const sendChat = async () => {
    const t = chatText.trim();
    if (!t) return;
    setSendingChat(true);
    try {
      await orderChatAPI.sendMessage(orderId, t);
      setChatText('');
      await loadChat();
    } catch (e) {
      Alert.alert('Chat', e.response?.data?.message || 'Could not send message.');
    } finally {
      setSendingChat(false);
    }
  };

  const requestIndependentRider = async () => {
    setRequestingJob(true);
    try {
      const res = await deliveryJobAPI.create(orderId);
      Alert.alert(
        'Riders notified',
        `Delivery fee: Rs.${res.data.job?.deliveryFee ?? '—'}. Nearby independent riders can accept your job.`
      );
      await load();
    } catch (err) {
      Alert.alert('Could not request rider', err.response?.data?.message || 'Please try again.');
    } finally {
      setRequestingJob(false);
    }
  };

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

  const handleVerifyDeliveryOtp = async () => {
    if (!deliveryOtp || deliveryOtp.length !== 6) {
      Alert.alert('Error', 'Please enter the 6-digit OTP.');
      return;
    }
    setVerifyingOtp(true);
    try {
      await orderAPI.verifyDeliveryOtp(order._id, { otp: deliveryOtp });
      await load();
      Alert.alert('Success', 'Order delivered successfully!');
      setDeliveryOtp('');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Invalid OTP. Try again.');
    } finally {
      setVerifyingOtp(false);
    }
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

        {order.status === 'reached' && (
          <View style={{ backgroundColor: '#1e293b', borderRadius: 20, padding: 18, marginTop: 12, borderWidth: 1, borderColor: '#f59e0b' }}>
            <Text style={{ color: '#f59e0b', fontWeight: '800', fontSize: 16, marginBottom: 8 }}>
              Rider Has Arrived!
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 13, marginBottom: 16 }}>
              The rider has sent an OTP via SMS. Enter it below to receive your order.
            </Text>
            <TextInput
              style={{
                backgroundColor: '#0f172a', borderRadius: 12, padding: 14,
                color: '#fff', fontSize: 20, fontWeight: '800', textAlign: 'center',
                letterSpacing: 8, borderWidth: 1, borderColor: '#334155', marginBottom: 12,
              }}
              placeholder="Enter OTP"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              maxLength={6}
              value={deliveryOtp}
              onChangeText={setDeliveryOtp}
            />
            <TouchableOpacity
              style={{ backgroundColor: '#10b981', padding: 14, borderRadius: 12, alignItems: 'center' }}
              onPress={handleVerifyDeliveryOtp}
              disabled={verifyingOtp}
            >
              {verifyingOtp
                ? <ActivityIndicator color="#fff" />
                : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Verify & Receive Order</Text>}
            </TouchableOpacity>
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

        {/* Independent rider — find nearest after pharmacy accepts */}
        {order.riderType === 'independent' && order.status === 'accepted' && !order.riderId && (
          <View style={st.indCard}>
            <Text style={st.indCardTitle}>🛵 Independent rider delivery</Text>
            <Text style={st.indCardSub}>
              Find the nearest approved independent riders near the pharmacy and notify them to pick up your order.
            </Text>

            {deliveryJob?.status === 'pending' && (
              <View style={st.indPendingBox}>
                <ActivityIndicator color="#6366f1" size="small" />
                <Text style={st.indPendingTxt}>
                  Waiting for a rider to accept… Fee Rs.{deliveryJob.deliveryFee} • {deliveryJob.distanceKm} km
                </Text>
              </View>
            )}

            {ridersLoading ? (
              <ActivityIndicator color="#6366f1" style={{ marginVertical: 12 }} />
            ) : nearbyRiders.length > 0 ? (
              <>
                <Text style={st.indListLabel}>Nearest riders (online)</Text>
                {nearbyRiders.slice(0, 5).map((r, i) => (
                  <View key={String(r._id)} style={st.indRiderRow}>
                    <Text style={st.indRiderName}>
                      {i === 0 ? '★ ' : ''}{r.name}
                      {r.distanceKm != null ? ` · ${r.distanceKm} km` : ''}
                    </Text>
                    <Text style={st.indRiderMeta}>
                      {(r.averageRiderRating || 0).toFixed(1)} ★ · {r.riderRatingCount || 0} reviews
                    </Text>
                  </View>
                ))}
              </>
            ) : (
              <Text style={st.indEmpty}>No independent riders online within 10 km right now. Try again in a few minutes.</Text>
            )}

            {!deliveryJob && (
              <TouchableOpacity
                style={[st.indRequestBtn, requestingJob && { opacity: 0.6 }]}
                onPress={requestIndependentRider}
                disabled={requestingJob}
              >
                {requestingJob
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={st.indRequestBtnTxt}>Notify nearest independent riders</Text>}
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Rider Info */}
        {order.riderId && (
          <View style={st.card}>
            <Text style={st.cardTitle}>🛵 Your Rider</Text>
            <View style={st.infoRow}>
              <Text style={st.infoKey}>Name</Text>
              <Text style={st.infoVal}>{order.riderId.name}</Text>
            </View>
            {/* Phone number — prominent call button */}
            <View style={[st.infoRow, { marginTop: 8 }]}>
              <Text style={st.infoKey}>📞 Contact</Text>
              <Text style={[st.infoVal, { color: '#10b981', fontSize: 16, fontWeight: '800' }]}>
                {order.riderId.phone}
              </Text>
            </View>
            {/* Chat button */}
            {chatAvailable && (
              <TouchableOpacity
                style={{ backgroundColor: '#eef2ff', borderRadius: 12, padding: 12, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                onPress={() => { setChatOpen(true); loadChat(); }}
              >
                <Text style={{ fontSize: 18 }}>💬</Text>
                <Text style={{ color: '#4338ca', fontWeight: '700', fontSize: 14 }}>Chat with rider</Text>
                {chatMessages.length > 0 && (
                  <View style={{ backgroundColor: '#6366f1', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{chatMessages.length}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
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
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <Text style={{ color: '#94a3b8', fontSize: 13 }}>Delivery Fee</Text>
            <Text style={{
              color: order.riderType === 'pharmacy' || !order.deliveryFee ? '#10b981' : '#f59e0b',
              fontWeight: '700',
            }}>
              {order.riderType === 'pharmacy' || !order.deliveryFee
                ? 'Free'
                : `Rs.${order.deliveryFee}`}
            </Text>
          </View>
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

      {/* Chat Modal */}
      <Modal visible={chatOpen} animationType="slide">
        <View style={{ flex: 1, backgroundColor: '#0f172a' }}>
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b', gap: 12 }}>
            <TouchableOpacity onPress={() => setChatOpen(false)}>
              <Text style={{ fontSize: 32, color: '#fff' }}>‹</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#fff' }}>Chat with Rider</Text>
              <Text style={{ fontSize: 12, color: '#64748b' }}>{order?.riderId?.name}</Text>
            </View>
            <TouchableOpacity onPress={loadChat}>
              <Text style={{ fontSize: 20, color: '#6366f1' }}>↻</Text>
            </TouchableOpacity>
          </View>

          {/* Messages */}
          <ScrollView
            style={{ flex: 1, padding: 16 }}
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            {chatMessages.length === 0 && (
              <Text style={{ color: '#475569', textAlign: 'center', marginTop: 40 }}>
                No messages yet. Say hi to your rider!
              </Text>
            )}
            {chatMessages.map((msg) => {
              const isMe = msg.senderRole === 'patient';
              return (
                <View key={String(msg._id)} style={{ alignItems: isMe ? 'flex-end' : 'flex-start', marginBottom: 10 }}>
                  <View style={{
                    backgroundColor: isMe ? '#6366f1' : '#1e293b',
                    borderRadius: 14,
                    borderBottomRightRadius: isMe ? 4 : 14,
                    borderBottomLeftRadius: isMe ? 14 : 4,
                    padding: 12,
                    maxWidth: '80%',
                  }}>
                    <Text style={{ color: '#fff', fontSize: 14 }}>{msg.text}</Text>
                    <Text style={{ color: isMe ? '#c7d2fe' : '#64748b', fontSize: 10, marginTop: 4 }}>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {/* Input */}
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={{ flexDirection: 'row', padding: 12, paddingBottom: Platform.OS === 'ios' ? 30 : 12, borderTopWidth: 1, borderTopColor: '#1e293b', gap: 10, backgroundColor: '#0f172a' }}>
              <TextInput
                style={{ flex: 1, backgroundColor: '#1e293b', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: '#fff', fontSize: 14 }}
                placeholder="Type a message..."
                placeholderTextColor="#475569"
                value={chatText}
                onChangeText={setChatText}
                multiline
              />
              <TouchableOpacity
                style={{ backgroundColor: '#6366f1', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center', opacity: sendingChat ? 0.6 : 1 }}
                onPress={sendChat}
                disabled={sendingChat}
              >
                {sendingChat ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>↑</Text>}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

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
  indCard:       { backgroundColor: '#eef2ff', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#c7d2fe' },
  indCardTitle:  { fontSize: 16, fontWeight: '800', color: '#312e81', marginBottom: 6 },
  indCardSub:    { fontSize: 13, color: '#4338ca', lineHeight: 20, marginBottom: 12 },
  indPendingBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 12 },
  indPendingTxt: { flex: 1, fontSize: 13, color: '#4338ca', fontWeight: '600' },
  indListLabel:  { fontSize: 12, fontWeight: '700', color: '#6366f1', marginBottom: 8 },
  indRiderRow:   { backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 8 },
  indRiderName:  { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  indRiderMeta:  { fontSize: 12, color: '#64748b', marginTop: 2 },
  indEmpty:      { fontSize: 13, color: '#64748b', marginBottom: 12, lineHeight: 20 },
  indRequestBtn: { backgroundColor: '#6366f1', paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 4 },
  indRequestBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
