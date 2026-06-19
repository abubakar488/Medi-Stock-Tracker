import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, Alert, ActivityIndicator, Modal, Platform,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { errandAPI } from '../services/api';

export default function RequestErrandScreen({ route, navigation }) {
  const { rider, pharmacy, medicine, orderContext } = route.params || {};

  const [jobType, setJobType] = useState(
    medicine || orderContext ? 'medicine_pickup' : 'general_errand'
  );
  const [instructions, setInstructions] = useState(
    medicine ? `Pick up: ${medicine.name} (qty as discussed)` : ''
  );
  const [itemAmount, setItemAmount] = useState(
    medicine?.price ? String(medicine.price) : '0'
  );
  const [pickupAddr, setPickupAddr] = useState(pharmacy?.address || '');
  const [deliveryAddr, setDeliveryAddr] = useState('');
  const [pickupLoc, setPickupLoc] = useState(
    pharmacy?.location
      ? { latitude: pharmacy.location.coordinates[1], longitude: pharmacy.location.coordinates[0] }
      : null
  );
  const [deliveryLoc, setDeliveryLoc] = useState(null);
  const [quote, setQuote] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Map modal state
  const [mapTarget, setMapTarget] = useState(null); // 'pickup' | 'delivery' | null
  const [mapReady, setMapReady] = useState(false);
  const [mapRegion, setMapRegion] = useState(null);
  const [draftPin, setDraftPin] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const mapRef = useRef(null);

  // Quote calculation
  useEffect(() => {
    if (!pickupLoc || !deliveryLoc) return;
    errandAPI.quote({
      pickupLocation: { coordinates: [pickupLoc.longitude, pickupLoc.latitude] },
      deliveryLocation: { coordinates: [deliveryLoc.longitude, deliveryLoc.latitude] },
    }).then(res => setQuote(res.data)).catch(() => setQuote(null));
  }, [pickupLoc, deliveryLoc]);

  // Open map modal
  const openMap = async (target) => {
    setLocating(true);
    setMapReady(false);
    setSearchQuery('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Location permission is required.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;

      // If we already have a saved pin for this target, center on it
      const existing = target === 'pickup' ? pickupLoc : deliveryLoc;
      const center = existing || { latitude, longitude };

      const region = {
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      };
      setMapRegion(region);
      setDraftPin(center);
      setMapTarget(target);
    } catch {
      Alert.alert('Error', 'Could not get current location.');
    } finally {
      setLocating(false);
    }
  };

  // Go to current GPS location on map
  const goToCurrentLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      const region = { latitude, longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 };
      setDraftPin({ latitude, longitude });
      setMapRegion(region);
      mapRef.current?.animateToRegion(region, 600);
    } catch {
      Alert.alert('Error', 'Could not get location.');
    } finally {
      setLocating(false);
    }
  };

  // Search location by name
  const searchLocation = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const results = await Location.geocodeAsync(searchQuery.trim());
      if (results && results.length > 0) {
        const { latitude, longitude } = results[0];
        const region = { latitude, longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 };
        setDraftPin({ latitude, longitude });
        setMapRegion(region);
        mapRef.current?.animateToRegion(region, 600);
      } else {
        Alert.alert('Not found', 'No location found for that search. Try a different name.');
      }
    } catch {
      Alert.alert('Error', 'Search failed. Check internet connection.');
    } finally {
      setSearching(false);
    }
  };

  // Confirm pin selection
  const confirmPin = async () => {
    if (!draftPin) return;
    const { latitude, longitude } = draftPin;
    let addr = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    try {
      const geo = await Location.reverseGeocodeAsync({ latitude, longitude });
      const g = geo[0] || {};
      const parts = [g.name, g.street, g.district, g.city].filter(Boolean);
      if (parts.length > 0) addr = parts.join(', ');
    } catch { /* use coordinate fallback */ }

    if (mapTarget === 'pickup') {
      setPickupLoc({ latitude, longitude });
      setPickupAddr(addr);
    } else {
      setDeliveryLoc({ latitude, longitude });
      setDeliveryAddr(addr);
    }
    setMapTarget(null);
  };

  // Submit errand
  const submit = async () => {
    const token = await AsyncStorage.getItem('token');
    if (!token) {
      Alert.alert('Not logged in', 'Please log in as a patient first.');
      return;
    }
    if (!rider?._id) { Alert.alert('Error', 'No rider selected.'); return; }
    if (!pickupLoc || !deliveryLoc) { Alert.alert('Locations', 'Set both pickup and delivery locations.'); return; }
    if (!instructions.trim()) { Alert.alert('Instructions', 'Tell the rider what to pick up or do.'); return; }

    setSubmitting(true);
    try {
      const res = await errandAPI.create({
        riderId: rider._id,
        jobType,
        instructions: instructions.trim(),
        title: jobType === 'medicine_pickup' ? 'Medicine pickup' : 'Personal errand',
        itemAmount: Number(itemAmount) || 0,
        pickupLocation: { coordinates: [pickupLoc.longitude, pickupLoc.latitude], address: pickupAddr },
        deliveryLocation: { coordinates: [deliveryLoc.longitude, deliveryLoc.latitude], address: deliveryAddr },
        pharmacyId: pharmacy?.pharmacyId || pharmacy?._id,
        orderId: orderContext?.orderId,
      });
      const errandId = String(res.data.errand._id);
      navigation.getParent()?.navigate('ErrandTrack', { errandId });
    } catch (e) {
      Alert.alert('Failed', e.response?.data?.message || 'Could not create request.');
    } finally {
      setSubmitting(false);
    }
  };

  const cashTotal = (Number(itemAmount) || 0) + (quote?.deliveryFee || 0);

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={s.back}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Request rider</Text>
      </View>

      <ScrollView contentContainerStyle={s.scroll}>
        {/* Rider info */}
        <View style={s.riderCard}>
          <Text style={s.riderLabel}>Selected rider</Text>
          <Text style={s.riderName}>{rider?.name}</Text>
          <Text style={s.riderMeta}>
            {rider?.distanceKm != null ? `${rider.distanceKm} km away` : rider?.phone}
          </Text>
        </View>

        {/* Job type */}
        <Text style={s.label}>Job type</Text>
        <View style={s.row}>
          {['medicine_pickup', 'general_errand'].map(t => (
            <TouchableOpacity
              key={t}
              style={[s.chip, jobType === t && s.chipOn]}
              onPress={() => setJobType(t)}
            >
              <Text style={[s.chipTxt, jobType === t && s.chipTxtOn]}>
                {t === 'medicine_pickup' ? 'Medicine pickup' : 'Other errand'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Instructions */}
        <Text style={s.label}>What should the rider do?</Text>
        <TextInput
          style={s.input}
          multiline
          placeholder="e.g. Buy Panadol from pharmacy X..."
          value={instructions}
          onChangeText={setInstructions}
        />

        {/* Item cost */}
        <Text style={s.label}>Item cost (COD — rider pays shop, you pay rider)</Text>
        <TextInput
          style={s.inputSingle}
          keyboardType="numeric"
          value={itemAmount}
          onChangeText={setItemAmount}
        />

        {/* Pickup location */}
        <Text style={s.label}>Pickup location</Text>
        <TouchableOpacity style={s.locBtn} onPress={() => openMap('pickup')} disabled={locating}>
          <Text style={s.locIcon}>📍</Text>
          <Text style={s.locBtnTxt} numberOfLines={2}>
            {pickupLoc ? `✓ ${pickupAddr}` : 'Tap to set pickup on map'}
          </Text>
        </TouchableOpacity>

        {/* Delivery location */}
        <Text style={s.label}>Deliver to (your location)</Text>
        <TouchableOpacity style={s.locBtn} onPress={() => openMap('delivery')} disabled={locating}>
          <Text style={s.locIcon}>🏠</Text>
          <Text style={s.locBtnTxt} numberOfLines={2}>
            {deliveryLoc ? `✓ ${deliveryAddr}` : 'Tap to set delivery on map'}
          </Text>
        </TouchableOpacity>

        {/* Fee box */}
        {quote && (
          <View style={s.feeBox}>
            <Text style={s.feeRow}>Distance: {quote.distanceKm} km</Text>
            <Text style={s.feeRow}>Delivery fee: Rs.{quote.deliveryFee}</Text>
            <Text style={s.feeTotal}>Cash on delivery total: Rs.{cashTotal}</Text>
            <Text style={s.feeHint}>Pay rider in cash when items arrive.</Text>
          </View>
        )}

        {/* Submit */}
        <TouchableOpacity
          style={[s.submit, submitting && { opacity: 0.6 }]}
          onPress={submit}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.submitTxt}>Send job to rider</Text>
          }
        </TouchableOpacity>
      </ScrollView>

      {/* ── MAP MODAL ── */}
      <Modal visible={!!mapTarget} animationType="slide">
        <View style={s.mapContainer}>

          {/* Search bar */}
          <View style={s.searchBar}>
            <TextInput
              style={s.searchInput}
              placeholder={`Search ${mapTarget === 'pickup' ? 'pickup' : 'delivery'} location...`}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={searchLocation}
              returnKeyType="search"
            />
            <TouchableOpacity style={s.searchBtn} onPress={searchLocation} disabled={searching}>
              {searching
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={s.searchBtnTxt}>🔍</Text>
              }
            </TouchableOpacity>
          </View>

          {/* Map */}
          {mapRegion ? (
            <MapView
              ref={mapRef}
              style={s.map}
              provider={PROVIDER_GOOGLE}
              initialRegion={mapRegion}
              onMapReady={() => setMapReady(true)}
              onPress={(e) => setDraftPin(e.nativeEvent.coordinate)}
              showsUserLocation={true}
              showsMyLocationButton={false}
            >
              {draftPin && (
                <Marker
                  coordinate={draftPin}
                  draggable
                  onDragEnd={(e) => setDraftPin(e.nativeEvent.coordinate)}
                  pinColor={mapTarget === 'pickup' ? '#6366f1' : '#10b981'}
                />
              )}
            </MapView>
          ) : (
            <View style={[s.map, s.mapLoading]}>
              <ActivityIndicator size="large" color="#6366f1" />
              <Text style={{ marginTop: 12, color: '#64748b' }}>Loading map...</Text>
            </View>
          )}

          {/* Center crosshair label */}
          {mapReady && (
            <View style={s.hint} pointerEvents="none">
              <Text style={s.hintTxt}>Tap map or drag pin to set location</Text>
            </View>
          )}

          {/* Current location button */}
          <TouchableOpacity style={s.myLocBtn} onPress={goToCurrentLocation} disabled={locating}>
            {locating
              ? <ActivityIndicator size="small" color="#6366f1" />
              : <Text style={s.myLocIcon}>◎</Text>
            }
          </TouchableOpacity>

          {/* Bottom buttons */}
          <View style={s.mapFooter}>
            <TouchableOpacity style={s.cancelBtn} onPress={() => setMapTarget(null)}>
              <Text style={s.cancelBtnTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.confirmBtn, !draftPin && { opacity: 0.5 }]}
              onPress={confirmPin}
              disabled={!draftPin}
            >
              <Text style={s.confirmBtnTxt}>✓ Confirm Location</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f1f5f9' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 54, padding: 16, backgroundColor: '#312e81', gap: 8 },
  back: { fontSize: 32, color: '#fff' },
  title: { fontSize: 18, fontWeight: '800', color: '#fff' },
  scroll: { padding: 16, paddingBottom: 40 },
  riderCard: { backgroundColor: '#eef2ff', padding: 16, borderRadius: 16, marginBottom: 16 },
  riderLabel: { fontSize: 11, color: '#6366f1', fontWeight: '700' },
  riderName: { fontSize: 18, fontWeight: '800', color: '#312e81', marginTop: 4 },
  riderMeta: { fontSize: 13, color: '#4338ca', marginTop: 2 },
  label: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8, marginTop: 12 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  chip: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: '#fff', borderWidth: 2, borderColor: '#e2e8f0', alignItems: 'center' },
  chipOn: { borderColor: '#6366f1', backgroundColor: '#eef2ff' },
  chipTxt: { fontWeight: '700', color: '#64748b', fontSize: 12 },
  chipTxtOn: { color: '#312e81' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 14, minHeight: 90, textAlignVertical: 'top', fontSize: 14 },
  inputSingle: { backgroundColor: '#fff', borderRadius: 12, padding: 14, fontSize: 16, fontWeight: '700' },
  locBtn: { backgroundColor: '#fff', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#c7d2fe', flexDirection: 'row', alignItems: 'center', gap: 8 },
  locIcon: { fontSize: 18 },
  locBtnTxt: { color: '#0f172a', fontSize: 14, flex: 1 },
  feeBox: { backgroundColor: '#0f172a', padding: 16, borderRadius: 16, marginTop: 16 },
  feeRow: { color: '#94a3b8', fontSize: 14, marginBottom: 4 },
  feeTotal: { color: '#10b981', fontSize: 18, fontWeight: '800', marginTop: 8 },
  feeHint: { color: '#64748b', fontSize: 12, marginTop: 8 },
  submit: { backgroundColor: '#6366f1', padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 20 },
  submitTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  // Map modal
  mapContainer: { flex: 1, backgroundColor: '#fff' },
  searchBar: { flexDirection: 'row', padding: 10, paddingTop: Platform.OS === 'ios' ? 54 : 10, backgroundColor: '#fff', gap: 8, zIndex: 10 },
  searchInput: { flex: 1, backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  searchBtn: { backgroundColor: '#6366f1', borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  searchBtnTxt: { fontSize: 18 },
  map: { flex: 1 },
  mapLoading: { justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9' },
  hint: { position: 'absolute', top: Platform.OS === 'ios' ? 130 : 90, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  hintTxt: { color: '#fff', fontSize: 12 },
  myLocBtn: { position: 'absolute', right: 16, bottom: 110, backgroundColor: '#fff', width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 5 },
  myLocIcon: { fontSize: 24, color: '#6366f1' },
  mapFooter: { flexDirection: 'row', padding: 16, paddingBottom: Platform.OS === 'ios' ? 34 : 16, gap: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 2, borderColor: '#e2e8f0', alignItems: 'center' },
  cancelBtnTxt: { fontWeight: '700', color: '#64748b' },
  confirmBtn: { flex: 2, padding: 14, borderRadius: 12, backgroundColor: '#6366f1', alignItems: 'center' },
  confirmBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
