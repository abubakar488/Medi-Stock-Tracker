import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { orderAPI } from '../services/api';

function RiderCard({ rider, index, onSelect }) {
  const rc = rider.riderRatingCount || 0;
  const avg = rider.averageRiderRating != null ? rider.averageRiderRating : 0;
  const stars = rc > 0 ? `${avg.toFixed(1)} ★ (${rc} reviews)` : 'New rider';
  const dist = rider.distanceKm != null ? `${rider.distanceKm} km away` : 'Distance unknown';

  return (
    <TouchableOpacity style={s.card} onPress={() => onSelect(rider)} activeOpacity={0.85}>
      {index === 0 && (
        <View style={s.nearestBadge}><Text style={s.nearestTxt}>Nearest</Text></View>
      )}
      <View style={s.cardRow}>
        <View style={s.avatar}>
          <Text style={s.avatarTxt}>{(rider.name || '?')[0].toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{rider.name}</Text>
          <Text style={s.dist}>{dist}</Text>
          <Text style={s.stars}>{stars}</Text>
        </View>
        <View style={s.rolePill}>
          <Text style={s.roleTxt}>Select →</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function IndependentRidersScreen({ navigation, route }) {
  const pharmacy = route.params?.pharmacy;
  const medicine = route.params?.medicine;
  const [riders, setRiders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [location, setLocation] = useState(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    setNeedsLogin(false);

    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        setNeedsLogin(true);
        setRiders([]);
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission is required to find nearby independent riders.');
        setRiders([]);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = loc.coords.latitude;
      const lng = loc.coords.longitude;
      setLocation({ lat, lng });

      const res = await orderAPI.getNearbyIndependentRiders(null, lat, lng);
      setRiders(res.data.riders || []);
    } catch (e) {
      if (e.response?.status === 401) {
        setNeedsLogin(true);
        setRiders([]);
      } else {
        setError(e.response?.data?.message || e.message || 'Could not load riders.');
        setRiders([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  const goSearchMedicine = () => {
    navigation.navigate('HomeTab', { screen: 'Home' });
  };

  const goLogin = () => {
    navigation.navigate('ProfileTab');
  };

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Independent Riders</Text>
        <Text style={s.headerSub}>Nearest approved riders within 10 km</Text>
      </View>

      <View style={s.infoBox}>
        <Text style={s.infoTxt}>
          Independent riders are not tied to one pharmacy. Search medicine, place an order, choose
          <Text style={{ fontWeight: '800' }}> Independent rider</Text> at checkout, then notify riders after the pharmacy accepts.
        </Text>
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={s.loadingTxt}>Finding riders near you…</Text>
        </View>
      ) : needsLogin ? (
        <View style={s.center}>
          <Text style={s.emptyTitle}>Login required</Text>
          <Text style={s.emptySub}>Sign in to see independent riders near your location.</Text>
          <TouchableOpacity style={s.primaryBtn} onPress={goLogin}>
            <Text style={s.primaryBtnTxt}>Go to Profile → Login</Text>
          </TouchableOpacity>
        </View>
      ) : error ? (
        <View style={s.center}>
          <Text style={s.emptyTitle}>Could not load riders</Text>
          <Text style={s.emptySub}>{error}</Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => load(false)}>
            <Text style={s.primaryBtnTxt}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={riders}
          keyExtractor={item => String(item._id)}
          contentContainerStyle={s.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor="#6366f1" />
          }
          ListHeaderComponent={
            location ? (
              <Text style={s.listHint}>
                {riders.length} rider{riders.length === 1 ? '' : 's'} found near your GPS location
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={s.emptyBox}>
              <Text style={s.emptyTitle}>No riders online nearby</Text>
              <Text style={s.emptySub}>
                Ask your rider to open the rider app with location on. Riders must be admin-approved and within 10 km.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <RiderCard
              rider={item}
              index={index}
              onSelect={(r) => navigation.navigate('RequestErrand', { rider: r, pharmacy, medicine })}
            />
          )}
        />
      )}

      <TouchableOpacity style={s.footerBtn} onPress={goSearchMedicine}>
        <Text style={s.footerBtnTxt}>Search medicine to place order →</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  screen:      { flex: 1, backgroundColor: '#f1f5f9' },
  header:      { paddingTop: 54, paddingBottom: 16, paddingHorizontal: 20, backgroundColor: '#312e81' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  headerSub:   { fontSize: 13, color: '#c7d2fe', marginTop: 4 },
  infoBox:     { margin: 16, marginBottom: 8, backgroundColor: '#eef2ff', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#c7d2fe' },
  infoTxt:     { fontSize: 13, color: '#4338ca', lineHeight: 20 },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingTxt:  { marginTop: 12, color: '#64748b', fontSize: 14 },
  list:        { padding: 16, paddingBottom: 100 },
  listHint:    { fontSize: 12, fontWeight: '700', color: '#6366f1', marginBottom: 12 },
  card:        { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e0e7ff' },
  cardRow:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar:      { width: 48, height: 48, borderRadius: 14, backgroundColor: '#e0e7ff', alignItems: 'center', justifyContent: 'center' },
  avatarTxt:   { fontSize: 20, fontWeight: '800', color: '#4338ca' },
  name:        { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  dist:        { fontSize: 13, color: '#6366f1', fontWeight: '600', marginTop: 2 },
  stars:       { fontSize: 12, color: '#d97706', marginTop: 4 },
  rolePill:    { backgroundColor: '#eef2ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  roleTxt:     { fontSize: 10, fontWeight: '800', color: '#6366f1' },
  nearestBadge:{ position: 'absolute', top: 10, right: 10, backgroundColor: '#6366f1', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  nearestTxt:  { color: '#fff', fontSize: 10, fontWeight: '800' },
  emptyBox:    { padding: 24, alignItems: 'center' },
  emptyTitle:  { fontSize: 17, fontWeight: '700', color: '#0f172a', textAlign: 'center' },
  emptySub:    { fontSize: 14, color: '#64748b', textAlign: 'center', marginTop: 8, lineHeight: 22 },
  primaryBtn:  { marginTop: 16, backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14 },
  primaryBtnTxt:{ color: '#fff', fontWeight: '800', fontSize: 15 },
  footerBtn:   { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#10b981', padding: 18, paddingBottom: 28, alignItems: 'center' },
  footerBtnTxt:{ color: '#fff', fontWeight: '800', fontSize: 15 },
});
