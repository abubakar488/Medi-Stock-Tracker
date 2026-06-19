import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { CommonActions } from '@react-navigation/native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { orderAPI } from '../services/api';

function getRootNavigation(nav) {
  let current = nav;
  while (current?.getParent?.()) {
    current = current.getParent();
  }
  return current;
}

export default function OrderScreen({ route, navigation }) {
  const { pharmacy, medicine } = route.params;
  /** Search results use `pharmacyId`; some paths may use `_id` only */
  const pharmacyMongoId = pharmacy?.pharmacyId ?? pharmacy?._id;

  const [qty,        setQty]       = useState(1);
  const [delLoc,     setDelLoc]    = useState(null);
  const [delAddr,    setDelAddr]   = useState('');
  const [locLoading, setLocLoad]   = useState(false);
  const [placing,    setPlacing]   = useState(false);
  const [deliveryMode, setDeliveryMode] = useState('independent'); // 'pharmacy' | 'independent'
  const [suggestedRiders, setSuggestedRiders] = useState([]);
  const [independentRiders, setIndependentRiders] = useState([]);
  const [estimatedDeliveryFee, setEstimatedDeliveryFee] = useState(null);
  const [ridersLoading, setRidersLoading] = useState(true);
  const [ridersError,  setRidersError]  = useState('');
  const [hasToken,    setHasToken]    = useState(false);
  const [selectedRiderId, setSelectedRiderId] = useState(null);

  const loadPharmacyRiders = async (signalCancelled) => {
    setRidersLoading(true);
    setRidersError('');
    try {
      const token = await AsyncStorage.getItem('token');
      setHasToken(!!token);
      if (!token) {
        setSuggestedRiders([]);
        setSelectedRiderId(null);
        return;
      }
      if (!pharmacyMongoId) {
        setRidersError('Missing pharmacy id.');
        setSuggestedRiders([]);
        setSelectedRiderId(null);
        return;
      }
      const res = await orderAPI.getSuggestedRiders(pharmacyMongoId);
      if (signalCancelled()) return;
      const list = res.data.riders || [];
      setSuggestedRiders(list);
      setSelectedRiderId(list.length > 0 ? list[0]._id : null);
    } catch (e) {
      if (!signalCancelled()) {
        setSuggestedRiders([]);
        setSelectedRiderId(null);
        setRidersError(e.response?.data?.message || e.message || 'Could not load riders.');
      }
    } finally {
      if (!signalCancelled()) setRidersLoading(false);
    }
  };

  const loadIndependentRiders = async (signalCancelled) => {
    setRidersLoading(true);
    setRidersError('');
    setEstimatedDeliveryFee(null);
    try {
      const token = await AsyncStorage.getItem('token');
      setHasToken(!!token);
      if (!token) {
        setIndependentRiders([]);
        return;
      }
      if (!pharmacyMongoId) {
        setRidersError('Missing pharmacy id.');
        setIndependentRiders([]);
        return;
      }
      const lat = delLoc?.latitude;
      const lng = delLoc?.longitude;
      const res = await orderAPI.getNearbyIndependentRiders(pharmacyMongoId, lat, lng);
      if (signalCancelled()) return;
      setIndependentRiders(res.data.riders || []);
      setEstimatedDeliveryFee(res.data.estimatedDeliveryFee ?? null);
    } catch (e) {
      if (!signalCancelled()) {
        setIndependentRiders([]);
        setRidersError(e.response?.data?.message || e.message || 'Could not load independent riders.');
      }
    } finally {
      if (!signalCancelled()) setRidersLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const signal = () => cancelled;
    if (deliveryMode === 'independent') {
      loadIndependentRiders(signal);
    } else {
      loadPharmacyRiders(signal);
    }
    return () => { cancelled = true; };
  }, [pharmacyMongoId, deliveryMode, delLoc?.latitude, delLoc?.longitude]);

  const maxQty = Math.min(medicine.quantity, 99);
  const total  = (medicine.price * qty).toFixed(0);

  const getLocation = async () => {
    setLocLoad(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Location access is needed to set your delivery address.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      const geo  = await Location.reverseGeocodeAsync({ latitude, longitude });
      const g    = geo[0] || {};
      const addr = [g.name, g.street, g.district, g.city].filter(Boolean).join(', ');
      setDelLoc({ latitude, longitude });
      setDelAddr(addr || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
    } catch {
      Alert.alert('Error', 'Could not get your location. Please try again.');
    } finally {
      setLocLoad(false);
    }
  };

  const placeOrder = async () => {
    if (!delLoc) {
      Alert.alert('Delivery Location Required', 'Please set your delivery location first.');
      return;
    }
    const token = await AsyncStorage.getItem('token');
    if (!token) {
      Alert.alert('Login Required', 'Please login to your account to place an order.');
      navigation.navigate('ProfileTab');
      return;
    }
    setPlacing(true);
    try {
      const res = await orderAPI.place({
        pharmacyId: pharmacyMongoId,
        medicines: [{
          medicineId:   medicine.id.toString(),
          medicineName: medicine.name,
          quantity:     qty,
          price:        medicine.price,
          totalPrice:   medicine.price * qty,
        }],
        deliveryLocation: {
          type:        'Point',
          coordinates: [delLoc.longitude, delLoc.latitude],
          address:     delAddr,
        },
        totalAmount: medicine.price * qty,
        riderType: deliveryMode === 'independent' ? 'independent' : 'pharmacy',
        preferredRiderId: deliveryMode === 'pharmacy' ? (selectedRiderId || undefined) : undefined,
      });
      const oid = String(res.data.order._id);
      const rootNav = getRootNavigation(navigation);
      rootNav.dispatch(
        CommonActions.reset({
          index: 1,
          routes: [
            { name: 'Main' },
            { name: 'OrderTracking', params: { orderId: oid } },
          ],
        })
      );
    } catch (err) {
      Alert.alert('Order Failed', err.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <View style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Place Order</Text>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Delivery mode — first thing on screen */}
        <View style={s.deliveryHero}>
          <Text style={s.deliveryHeroTitle}>Choose delivery type</Text>
          <View style={s.modeRow}>
            <TouchableOpacity
              style={[s.modeBtnLarge, deliveryMode === 'independent' && s.modeBtnLargeInd]}
              onPress={() => { setDeliveryMode('independent'); setSelectedRiderId(null); }}
            >
              <Text style={s.modeBtnLargeIcon}>🛵</Text>
              <Text style={[s.modeBtnLargeTxt, deliveryMode === 'independent' && s.modeBtnLargeTxtOn]}>
                Independent rider
              </Text>
              <Text style={s.modeBtnLargeSub}>Nearest riders near pharmacy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.modeBtnLarge, deliveryMode === 'pharmacy' && s.modeBtnLargePharm]}
              onPress={() => { setDeliveryMode('pharmacy'); setSelectedRiderId(null); }}
            >
              <Text style={s.modeBtnLargeIcon}>🏥</Text>
              <Text style={[s.modeBtnLargeTxt, deliveryMode === 'pharmacy' && s.modeBtnLargeTxtOn]}>
                Pharmacy rider
              </Text>
              <Text style={s.modeBtnLargeSub}>Free delivery</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Pharmacy Card */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>FROM PHARMACY</Text>
          <View style={s.infoCard}>
            <View style={s.infoCardIcon}><Text style={{ fontSize: 24 }}>🏥</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.infoCardTitle}>{pharmacy.pharmacyName}</Text>
              <Text style={s.infoCardSub} numberOfLines={1}>{pharmacy.address}</Text>
              {pharmacy.contactNumber && (
                <Text style={s.infoCardSub}>{pharmacy.contactNumber}</Text>
              )}
            </View>
            {pharmacy.distance !== null && (
              <View style={s.distPill}><Text style={s.distTxt}>{pharmacy.distance} km</Text></View>
            )}
          </View>
        </View>

        {/* Delivery Location — before rider search so independent fee estimate works */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>DELIVERY LOCATION</Text>
          <TouchableOpacity style={s.locCard} onPress={getLocation} disabled={locLoading}>
            <View style={[s.infoCardIcon, { backgroundColor: delLoc ? '#f0fdf4' : '#fff7ed' }]}>
              {locLoading
                ? <ActivityIndicator size="small" color="#10b981" />
                : <Text style={{ fontSize: 24 }}>{delLoc ? '📍' : '📍'}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.infoCardTitle}>
                {delLoc ? 'Location Set' : 'Set Delivery Location'}
              </Text>
              <Text style={s.infoCardSub} numberOfLines={2}>
                {delAddr || 'Tap to use your current GPS location'}
              </Text>
            </View>
            <Text style={[s.distTxt, { color: '#10b981' }]}>
              {delLoc ? 'Change' : 'Set →'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Rider list for selected delivery type */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>
            {deliveryMode === 'independent' ? 'INDEPENDENT RIDERS NEARBY' : 'PHARMACY RIDERS'}
          </Text>
          {deliveryMode === 'independent' && (
            <View style={s.indBanner}>
              <Text style={s.indBannerTxt}>
                Shows approved independent riders within 10 km of the pharmacy (nearest first).
                {!delLoc ? ' Set your delivery location above for an estimated delivery fee.' : ''}
                {estimatedDeliveryFee != null ? ` Est. fee: Rs.${estimatedDeliveryFee}` : ''}
              </Text>
            </View>
          )}

          {ridersLoading ? (
            <View style={s.riderLoading}><ActivityIndicator color="#10b981" /><Text style={s.riderLoadingTxt}>Loading riders…</Text></View>
          ) : ridersError ? (
            <View style={s.riderErrorBox}>
              <Text style={s.riderErrorTxt}>{ridersError}</Text>
              <TouchableOpacity
                style={s.riderRetryBtn}
                onPress={() => (deliveryMode === 'independent' ? loadIndependentRiders(() => false) : loadPharmacyRiders(() => false))}
              >
                <Text style={s.riderRetryTxt}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : !hasToken ? (
            <View style={s.riderLoginBox}>
              <Text style={s.riderLoginTxt}>
                Log in from the <Text style={{ fontWeight: '800', color: '#047857' }}>Profile</Text> tab to see riders. You can still place an order after logging in.
              </Text>
            </View>
          ) : deliveryMode === 'pharmacy' ? (
            suggestedRiders.length === 0 ? (
              <Text style={s.riderEmpty}>No pharmacy riders listed yet. The pharmacy will assign someone when they accept your order.</Text>
            ) : (
              <>
                <Text style={s.riderHint}>Tap a rider to select. Highest-rated first.</Text>
                {suggestedRiders.map(r => {
                  const rid = String(r._id);
                  const sel = selectedRiderId != null && String(selectedRiderId) === rid;
                  const rc = r.riderRatingCount || 0;
                  const avg = r.averageRiderRating != null ? r.averageRiderRating : 0;
                  const stars = rc > 0 ? `${avg.toFixed(1)} ★ (${rc} reviews)` : 'New — no ratings yet';
                  return (
                    <TouchableOpacity
                      key={rid}
                      style={[s.riderCard, sel && s.riderCardSel]}
                      onPress={() => setSelectedRiderId(r._id)}
                      activeOpacity={0.85}
                    >
                      <View style={s.riderAvatar}><Text style={s.riderAvatarTxt}>{(r.name || '?')[0].toUpperCase()}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.riderName}>{r.name}</Text>
                        <Text style={s.riderMeta}>{r.phone}</Text>
                        <Text style={s.riderStars}>{stars}</Text>
                      </View>
                      <View style={[s.riderRadio, sel && s.riderRadioSel]}>{sel ? <Text style={s.riderRadioDot}>✓</Text> : null}</View>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  style={[s.pharmacyPick, selectedRiderId === null && s.riderCardSel]}
                  onPress={() => setSelectedRiderId(null)}
                >
                  <Text style={s.riderName}>Let the pharmacy assign</Text>
                  <Text style={s.riderMeta}>Pharmacy picks a rider when they accept.</Text>
                </TouchableOpacity>
              </>
            )
          ) : independentRiders.length === 0 ? (
            <Text style={s.riderEmpty}>
              No independent riders online near this pharmacy right now. You can still place the order — after the pharmacy accepts, request riders from order tracking.
            </Text>
          ) : (
            <>
              <Text style={s.riderHint}>Nearest independent riders (by distance to pharmacy)</Text>
              {independentRiders.map((r, idx) => {
                const rc = r.riderRatingCount || 0;
                const avg = r.averageRiderRating != null ? r.averageRiderRating : 0;
                const stars = rc > 0 ? `${avg.toFixed(1)} ★ (${rc} reviews)` : 'New — no ratings yet';
                const dist = r.distanceKm != null ? `${r.distanceKm} km from pickup` : '';
                return (
                  <TouchableOpacity
                    key={String(r._id)}
                    style={[s.riderCard, s.riderCardInd]}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('RidersTab', {
                      screen: 'RequestErrand',
                      params: { rider: r, pharmacy, medicine },
                    })}
                  >
                    {idx === 0 && (
                      <View style={s.nearestBadge}><Text style={s.nearestBadgeTxt}>Nearest</Text></View>
                    )}
                    <View style={[s.riderAvatar, s.riderAvatarInd]}>
                      <Text style={[s.riderAvatarTxt, { color: '#4338ca' }]}>{(r.name || '?')[0].toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.riderName}>{r.name}</Text>
                      <Text style={s.riderMeta}>{dist || r.phone}</Text>
                      <Text style={s.riderStars}>{stars}</Text>
                    </View>
                    <Text style={s.indTag}>Independent</Text>
                    <Text style={{ fontSize: 11, color: '#6366f1', fontWeight: '700', marginTop: 4 }}>Tap to request →</Text>
                  </TouchableOpacity>
                );
              })}
              <Text style={s.riderHint}>
                After you place the order and the pharmacy accepts it, nearby riders will be notified to pick up your delivery.
              </Text>
            </>
          )}
        </View>

        {/* Medicine Card */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>MEDICINE</Text>
          <View style={s.infoCard}>
            <View style={[s.infoCardIcon, { backgroundColor: '#eff6ff' }]}>
              <Text style={{ fontSize: 24 }}>💊</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.infoCardTitle}>{medicine.name}</Text>
              {medicine.genericName ? <Text style={s.infoCardSub}>{medicine.genericName}</Text> : null}
              <Text style={[s.infoCardSub, { color: '#16a34a', fontWeight: '600', marginTop: 4 }]}>
                {medicine.quantity} {medicine.unit || 'units'} available
              </Text>
            </View>
            <Text style={s.medicinePrice}>Rs.{medicine.price}</Text>
          </View>
        </View>

        {/* Quantity */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>QUANTITY</Text>
          <View style={s.qtyCard}>
            <TouchableOpacity
              style={[s.qtyBtn, qty <= 1 && s.qtyBtnDim]}
              onPress={() => setQty(q => Math.max(1, q - 1))}
              disabled={qty <= 1}>
              <Text style={s.qtyBtnTxt}>−</Text>
            </TouchableOpacity>
            <TextInput
              style={s.qtyInput}
              value={String(qty)}
              onChangeText={v => setQty(Math.min(maxQty, Math.max(1, parseInt(v) || 1)))}
              keyboardType="numeric"
              textAlign="center"
            />
            <TouchableOpacity
              style={[s.qtyBtn, qty >= maxQty && s.qtyBtnDim]}
              onPress={() => setQty(q => Math.min(maxQty, q + 1))}
              disabled={qty >= maxQty}>
              <Text style={s.qtyBtnTxt}>+</Text>
            </TouchableOpacity>
            <View style={s.qtyTotal}>
              <Text style={s.qtyTotalLabel}>Subtotal</Text>
              <Text style={s.qtyTotalValue}>Rs.{total}</Text>
            </View>
          </View>
        </View>

        {/* Order Summary */}
        <View style={s.summaryCard}>
          <Text style={s.summaryTitle}>Order Summary</Text>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>{medicine.name}</Text>
            <Text style={s.summaryVal}>Rs.{medicine.price}</Text>
          </View>
          <View style={s.summaryRow}>
            <Text style={s.summaryKey}>Quantity</Text>
            <Text style={s.summaryVal}>× {qty}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ color: '#94a3b8', fontSize: 13 }}>Medicines Total</Text>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Rs.{total}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <Text style={{ color: '#94a3b8', fontSize: 13 }}>Delivery Fee</Text>
            <Text style={{
              color: deliveryMode === 'pharmacy' ? '#10b981' : '#f59e0b',
              fontSize: 13,
              fontWeight: deliveryMode === 'pharmacy' ? '700' : '400',
            }}>
              {deliveryMode === 'pharmacy'
                ? 'Free'
                : (estimatedDeliveryFee != null
                  ? `Rs.${estimatedDeliveryFee} (est.)`
                  : 'Added when rider accepts')}
            </Text>
          </View>
          <View style={[s.summaryDivider, { marginVertical: 8 }]} />
          <View style={s.summaryRow}>
            <Text style={[s.summaryKey, { fontWeight: '700', color: '#0f172a' }]}>Total Amount</Text>
            <Text style={s.summaryTotal}>Rs.{total}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Bar */}
      <View style={s.bottomBar}>
        <View>
          <Text style={s.bottomLabel}>Total</Text>
          <Text style={s.bottomTotal}>Rs.{total}</Text>
        </View>
        <TouchableOpacity
          style={[s.orderBtn, (placing || !delLoc) && s.orderBtnDim]}
          onPress={placeOrder}
          disabled={placing || !delLoc}>
          {placing
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.orderBtnTxt}>Place Order →</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#f1f5f9' },
  header:        { flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, backgroundColor: '#0f172a', gap: 8 },
  backBtn:       { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  backArrow:     { fontSize: 34, color: '#fff', lineHeight: 38 },
  headerTitle:   { fontSize: 18, fontWeight: '700', color: '#fff' },
  scroll:        { padding: 16, paddingBottom: 120, gap: 4 },
  section:       { marginBottom: 16 },
  sectionLabel:  { fontSize: 11, fontWeight: '700', color: '#94a3b8', letterSpacing: 1, marginBottom: 8 },
  infoCard:      { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 16, borderRadius: 16, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  infoCardIcon:  { width: 52, height: 52, backgroundColor: '#f0fdf4', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  infoCardTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  infoCardSub:   { fontSize: 12, color: '#64748b', marginTop: 2 },
  distPill:      { backgroundColor: '#dbeafe', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  distTxt:       { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
  medicinePrice: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  qtyCard:       { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 16, borderRadius: 16, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  qtyBtn:        { width: 48, height: 48, backgroundColor: '#10b981', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  qtyBtnDim:     { backgroundColor: '#d1fae5' },
  qtyBtnTxt:     { color: '#fff', fontSize: 22, fontWeight: '700', lineHeight: 26 },
  qtyInput:      { width: 72, height: 48, backgroundColor: '#f8fafc', borderRadius: 14, fontSize: 20, fontWeight: '700', color: '#0f172a', borderWidth: 1.5, borderColor: '#e2e8f0' },
  qtyTotal:      { flex: 1, alignItems: 'flex-end' },
  qtyTotalLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  qtyTotalValue: { fontSize: 20, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  locCard:       { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 16, borderRadius: 16, borderWidth: 2, borderColor: '#10b981', borderStyle: 'dashed' },
  summaryCard:   { backgroundColor: '#0f172a', borderRadius: 20, padding: 20, marginTop: 4 },
  summaryTitle:  { fontSize: 16, fontWeight: '700', color: '#fff', marginBottom: 16 },
  summaryRow:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  summaryKey:    { fontSize: 14, color: '#94a3b8' },
  summaryVal:    { fontSize: 14, fontWeight: '600', color: '#e2e8f0' },
  summaryDivider:{ height: 1, backgroundColor: '#1e293b', marginVertical: 10 },
  summaryTotal:  { fontSize: 22, fontWeight: '800', color: '#10b981' },
  bottomBar:     { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 18, paddingBottom: 30, borderTopWidth: 1, borderTopColor: '#f1f5f9', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20, elevation: 12 },
  bottomLabel:   { fontSize: 12, color: '#94a3b8' },
  bottomTotal:   { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  orderBtn:      { flex: 1, marginLeft: 20, paddingVertical: 16, backgroundColor: '#10b981', borderRadius: 16, alignItems: 'center', shadowColor: '#10b981', shadowOpacity: 0.4, shadowRadius: 12, elevation: 6 },
  orderBtnDim:   { backgroundColor: '#94a3b8', shadowOpacity: 0 },
  orderBtnTxt:   { color: '#fff', fontWeight: '800', fontSize: 16 },
  riderBanner:   { backgroundColor: '#ecfdf5', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#a7f3d0' },
  riderBannerTitle: { fontSize: 16, fontWeight: '800', color: '#065f46' },
  riderBannerSub: { fontSize: 12, color: '#047857', marginTop: 4, lineHeight: 18 },
  riderLoading:  { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', padding: 16, borderRadius: 16 },
  riderLoadingTxt: { color: '#64748b', fontSize: 14 },
  riderErrorBox: { backgroundColor: '#fef2f2', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#fecaca' },
  riderErrorTxt: { fontSize: 13, color: '#b91c1c', lineHeight: 20 },
  riderRetryBtn: { marginTop: 10, alignSelf: 'flex-start', backgroundColor: '#dc2626', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  riderRetryTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  riderLoginBox: { backgroundColor: '#fffbeb', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#fde68a' },
  riderLoginTxt: { fontSize: 13, color: '#92400e', lineHeight: 20 },
  riderEmpty:    { fontSize: 13, color: '#64748b', lineHeight: 20, backgroundColor: '#fff', padding: 16, borderRadius: 16 },
  riderHint:     { fontSize: 12, color: '#64748b', marginBottom: 10 },
  riderCard:     { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 10, borderWidth: 2, borderColor: 'transparent' },
  riderCardSel:  { borderColor: '#10b981', backgroundColor: '#f0fdf4' },
  riderAvatar:   { width: 44, height: 44, borderRadius: 14, backgroundColor: '#d1fae5', alignItems: 'center', justifyContent: 'center' },
  riderAvatarTxt:{ fontSize: 18, fontWeight: '800', color: '#047857' },
  riderName:     { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  riderMeta:     { fontSize: 12, color: '#64748b', marginTop: 2 },
  riderStars:    { fontSize: 12, color: '#d97706', fontWeight: '600', marginTop: 4 },
  riderRadio:    { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#cbd5e1', alignItems: 'center', justifyContent: 'center' },
  riderRadioSel: { borderColor: '#10b981', backgroundColor: '#10b981' },
  riderRadioDot: { color: '#fff', fontSize: 14, fontWeight: '800' },
  pharmacyPick:  { backgroundColor: '#fff', padding: 14, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  deliveryHero:  { backgroundColor: '#312e81', borderRadius: 20, padding: 16, marginBottom: 16 },
  deliveryHeroTitle: { fontSize: 14, fontWeight: '800', color: '#e0e7ff', marginBottom: 12, letterSpacing: 0.5 },
  modeRow:       { flexDirection: 'row', gap: 10 },
  modeBtnLarge:  { flex: 1, padding: 14, borderRadius: 14, backgroundColor: '#1e1b4b', borderWidth: 2, borderColor: '#4338ca', alignItems: 'center' },
  modeBtnLargeInd: { borderColor: '#a5b4fc', backgroundColor: '#4338ca' },
  modeBtnLargePharm: { borderColor: '#6ee7b7', backgroundColor: '#047857' },
  modeBtnLargeIcon: { fontSize: 28, marginBottom: 6 },
  modeBtnLargeTxt: { fontSize: 13, fontWeight: '800', color: '#c7d2fe', textAlign: 'center' },
  modeBtnLargeTxtOn: { color: '#fff' },
  modeBtnLargeSub: { fontSize: 10, color: '#a5b4fc', marginTop: 4, textAlign: 'center' },
  indBanner:     { backgroundColor: '#eef2ff', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#c7d2fe' },
  indBannerTxt:  { fontSize: 12, color: '#4338ca', lineHeight: 18 },
  riderCardInd:  { borderColor: '#e0e7ff', backgroundColor: '#fafafa' },
  riderAvatarInd:{ backgroundColor: '#e0e7ff' },
  indTag:        { fontSize: 10, fontWeight: '800', color: '#6366f1', backgroundColor: '#eef2ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  nearestBadge:  { position: 'absolute', top: 8, right: 8, backgroundColor: '#6366f1', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, zIndex: 1 },
  nearestBadgeTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
});
