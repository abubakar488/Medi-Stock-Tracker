import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, Animated, Alert,
  ActivityIndicator, StatusBar, Dimensions,
} from 'react-native';
import * as Location from 'expo-location';

const { width } = Dimensions.get('window');

const QUICK_SEARCHES = [
  { name: 'Panadol',    icon: '💊' },
  { name: 'Brufen',     icon: '🔵' },
  { name: 'Augmentin',  icon: '💉' },
  { name: 'Flagyl',     icon: '🟡' },
  { name: 'Vitamin C',  icon: '🍊' },
  { name: 'Insulin',    icon: '⚡' },
  { name: 'Nexium',     icon: '🟢' },
  { name: 'Glucophage', icon: '🔴' },
];

export default function HomeScreen({ navigation }) {
  const [query,      setQuery]    = useState('');
  const [location,   setLocation] = useState(null);
  const [locStatus,  setLocStatus] = useState('loading'); // loading | found | denied
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]).start();
    requestLocation();
  }, []);

  const requestLocation = async () => {
    setLocStatus('loading');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocStatus('denied');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      setLocStatus('found');
    } catch {
      setLocStatus('denied');
    }
  };

  const goSearch = (q = query) => {
    if (!q.trim()) return;
    navigation.navigate('SearchResults', { query: q.trim(), location });
  };

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Hero Background */}
      <View style={s.hero}>
        <View style={s.heroBlobTop} />
        <View style={s.heroBlobBottom} />

        <Animated.View style={[s.heroContent, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {/* Brand */}
          <View style={s.brandRow}>
            <View style={s.brandIcon}>
              <Text style={{ fontSize: 22 }}>💊</Text>
            </View>
            <Text style={s.brandName}>MediStock Tracker</Text>
          </View>

          <Text style={s.heroTitle}>Find Medicines{'\n'}Near You</Text>
          <Text style={s.heroSub}>Real-time search across all pharmacies</Text>

          {/* Location status */}
          <View style={[s.locBadge,
            locStatus === 'found'   && s.locBadgeGreen,
            locStatus === 'denied'  && s.locBadgeRed,
          ]}>
            {locStatus === 'loading' ? (
              <ActivityIndicator size="small" color="#94a3b8" style={{ marginRight: 6 }} />
            ) : (
              <Text style={s.locDot}>
                {locStatus === 'found' ? '📍' : '⚠️'}
              </Text>
            )}
            <Text style={[s.locText,
              locStatus === 'found'  && { color: '#10b981' },
              locStatus === 'denied' && { color: '#f87171' },
            ]}>
              {locStatus === 'loading' ? 'Detecting location...'
               : locStatus === 'found'   ? 'Location detected'
               : 'Location unavailable'}
            </Text>
            {locStatus === 'denied' && (
              <TouchableOpacity onPress={requestLocation} style={s.retryBtn}>
                <Text style={s.retryTxt}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>

      {/* Search Card */}
      <Animated.View style={[s.searchCard, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <Text style={s.searchLabel}>Search Medicine</Text>
        <View style={s.searchRow}>
          <View style={s.searchInputWrap}>
            <Text style={s.searchIcon}>🔍</Text>
            <TextInput
              style={s.searchInput}
              placeholder="e.g. Panadol, Brufen, Augmentin..."
              placeholderTextColor="#64748b"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => goSearch()}
              returnKeyType="search"
              autoCapitalize="words"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} style={s.clearBtn}>
                <Text style={{ color: '#64748b', fontSize: 18 }}>×</Text>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[s.searchBtn, !query.trim() && s.searchBtnDisabled]}
            onPress={() => goSearch()}
            disabled={!query.trim()}>
            <Text style={s.searchBtnTxt}>Search</Text>
          </TouchableOpacity>
        </View>

        {/* Quick Search */}
        <Text style={s.quickTitle}>Quick Search</Text>
        <View style={s.quickGrid}>
          {QUICK_SEARCHES.map((item) => (
            <TouchableOpacity
              key={item.name}
              style={s.quickChip}
              onPress={() => goSearch(item.name)}>
              <Text style={s.quickChipIcon}>{item.icon}</Text>
              <Text style={s.quickChipName}>{item.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Animated.View>

      {/* Independent Riders CTA */}
      <TouchableOpacity
        style={s.ridersCta}
        onPress={() => navigation.navigate('RidersTab')}>
        <View style={s.ordersCtaLeft}>
          <View style={[s.ordersCtaIcon, { backgroundColor: '#eef2ff' }]}>
            <Text style={{ fontSize: 24 }}>🛵</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.ridersCtaTitle}>Find Independent Riders</Text>
            <Text style={s.ridersCtaSub}>See nearest approved riders within 10 km</Text>
          </View>
        </View>
        <Text style={s.ordersCtaArrow}>›</Text>
      </TouchableOpacity>

      {/* Orders CTA */}
      <TouchableOpacity
        style={s.ordersCta}
        onPress={() => navigation.navigate('OrdersTab')}>
        <View style={s.ordersCtaLeft}>
          <View style={s.ordersCtaIcon}>
            <Text style={{ fontSize: 24 }}>📦</Text>
          </View>
          <View>
            <Text style={s.ordersCtaTitle}>Track Your Orders</Text>
            <Text style={s.ordersCtaSub}>View active & past deliveries</Text>
          </View>
        </View>
        <Text style={s.ordersCtaArrow}>›</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container:        { flex: 1, backgroundColor: '#f1f5f9' },
  hero:             { backgroundColor: '#0f172a', paddingTop: 56, paddingBottom: 32, paddingHorizontal: 24, overflow: 'hidden' },
  heroBlobTop:      { position: 'absolute', top: -60, right: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: '#10b981', opacity: 0.08 },
  heroBlobBottom:   { position: 'absolute', bottom: -40, left: -40, width: 160, height: 160, borderRadius: 80,  backgroundColor: '#6366f1', opacity: 0.08 },
  heroContent:      {},
  brandRow:         { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  brandIcon:        { width: 40, height: 40, backgroundColor: '#10b981', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  brandName:        { fontSize: 18, fontWeight: '800', color: '#fff', letterSpacing: 0.5 },
  heroTitle:        { fontSize: 32, fontWeight: '800', color: '#fff', lineHeight: 40, marginBottom: 8 },
  heroSub:          { fontSize: 14, color: '#94a3b8', marginBottom: 20 },
  locBadge:         { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#1e293b', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, gap: 6 },
  locBadgeGreen:    { borderWidth: 1, borderColor: '#10b98140' },
  locBadgeRed:      { borderWidth: 1, borderColor: '#ef444440' },
  locDot:           { fontSize: 14 },
  locText:          { fontSize: 13, color: '#94a3b8', fontWeight: '500' },
  retryBtn:         { backgroundColor: '#10b981', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, marginLeft: 4 },
  retryTxt:         { color: '#fff', fontSize: 11, fontWeight: '700' },
  searchCard:       { backgroundColor: '#fff', marginHorizontal: 16, marginTop: -20, borderRadius: 24, padding: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 24, elevation: 8 },
  searchLabel:      { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  searchRow:        { flexDirection: 'row', gap: 10, marginBottom: 20 },
  searchInputWrap:  { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 14, paddingHorizontal: 14, borderWidth: 1.5, borderColor: '#e2e8f0' },
  searchIcon:       { fontSize: 16, marginRight: 8 },
  searchInput:      { flex: 1, height: 50, fontSize: 14, color: '#0f172a' },
  clearBtn:         { padding: 4 },
  searchBtn:        { paddingHorizontal: 20, height: 50, backgroundColor: '#10b981', borderRadius: 14, justifyContent: 'center', alignItems: 'center', shadowColor: '#10b981', shadowOpacity: 0.4, shadowRadius: 8, elevation: 4 },
  searchBtnDisabled:{ backgroundColor: '#94a3b8', shadowOpacity: 0 },
  searchBtnTxt:     { color: '#fff', fontWeight: '700', fontSize: 14 },
  quickTitle:       { fontSize: 12, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  quickGrid:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip:        { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f8fafc', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  quickChipIcon:    { fontSize: 14 },
  quickChipName:    { fontSize: 13, fontWeight: '600', color: '#334155' },
  ridersCta:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 12, borderRadius: 20, padding: 18, borderWidth: 2, borderColor: '#c7d2fe', shadowColor: '#6366f1', shadowOpacity: 0.12, shadowRadius: 12, elevation: 4 },
  ridersCtaTitle:   { fontSize: 16, fontWeight: '800', color: '#312e81' },
  ridersCtaSub:     { fontSize: 12, color: '#6366f1', marginTop: 2, fontWeight: '600' },
  ordersCta:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10, borderRadius: 20, padding: 18, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  ordersCtaLeft:    { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ordersCtaIcon:    { width: 52, height: 52, backgroundColor: '#f0fdf4', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ordersCtaTitle:   { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  ordersCtaSub:     { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  ordersCtaArrow:   { fontSize: 30, color: '#cbd5e1' },
});
