import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, Share, Linking, Alert, Modal,
  Dimensions, Platform, StatusBar,
} from 'react-native';
import { medicineAPI } from '../services/api';

const { width, height } = Dimensions.get('window');

// ── Star Rating Row ───────────────────────────────────────────────────────────
function StarRow({ rating, total }) {
  const filled = Math.round(rating || 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ flexDirection: 'row', gap: 1 }}>
        {[1,2,3,4,5].map(n => (
          <Text key={n} style={{ fontSize: 13, color: n <= filled ? '#f59e0b' : '#cbd5e1' }}>★</Text>
        ))}
      </View>
      <Text style={{ fontSize: 11, color: '#64748b' }}>
        {rating > 0 ? rating.toFixed(1) : 'New'} ({total || 0})
      </Text>
    </View>
  );
}

// ── Distance Badge ────────────────────────────────────────────────────────────
function DistanceBadge({ distance }) {
  if (distance === null || distance === undefined) return null;
  const km = typeof distance === 'number' ? distance.toFixed(1) : distance;
  return (
    <View style={s.distBadge}>
      <Text style={s.distBadgeIcon}>📍</Text>
      <Text style={s.distBadgeTxt}>{km} km</Text>
    </View>
  );
}

// ── Location Modal (in-app map viewer via Google Maps embed link) ─────────────
function LocationModal({ visible, pharmacy, onClose }) {
  if (!pharmacy) return null;
  const [lng, lat] = pharmacy.location?.coordinates || [0, 0];
  const googleMapsUrl = `https://maps.google.com/?q=${lat},${lng}`;

  const openInMaps = () => {
    Linking.openURL(googleMapsUrl).catch(() =>
      Alert.alert('Error', 'Could not open maps application.')
    );
  };

  const shareLocation = async () => {
    try {
      await Share.share({
        message: `💊 ${pharmacy.pharmacyName}\n📍 ${pharmacy.address}\n\nView on Google Maps:\n${googleMapsUrl}\n\nShared via MediStock`,
        title: pharmacy.pharmacyName,
        url: googleMapsUrl,
      });
    } catch {}
  };

  return (
    <Modal visible={visible} animationType="slide" transparent presentationStyle="overFullScreen">
      <View style={s.mapModalOverlay}>
        <View style={s.mapModalCard}>
          {/* Header */}
          <View style={s.mapModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.mapModalTitle} numberOfLines={1}>{pharmacy.pharmacyName}</Text>
              <Text style={s.mapModalAddr} numberOfLines={2}>📍 {pharmacy.address}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={s.mapModalClose}>
              <Text style={{ fontSize: 22, color: '#64748b' }}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Map Preview Info */}
          <View style={s.mapPreviewBox}>
            <Text style={s.mapCoordsTxt}>
              Coordinates: {lat.toFixed(5)}, {lng.toFixed(5)}
            </Text>
            <View style={s.mapIconRow}>
              <Text style={{ fontSize: 48 }}>🗺️</Text>
              <Text style={s.mapOpenHint}>Tap below to open full map</Text>
            </View>
          </View>

          {/* Info Row */}
          <View style={s.mapInfoRow}>
            {pharmacy.contactNumber && (
              <View style={s.mapInfoItem}>
                <Text style={s.mapInfoLabel}>📞 Contact</Text>
                <Text style={s.mapInfoValue}>{pharmacy.contactNumber}</Text>
              </View>
            )}
            {pharmacy.distance !== null && pharmacy.distance !== undefined && (
              <View style={s.mapInfoItem}>
                <Text style={s.mapInfoLabel}>📏 Distance</Text>
                <Text style={s.mapInfoValue}>{Number(pharmacy.distance).toFixed(1)} km away</Text>
              </View>
            )}
            <View style={s.mapInfoItem}>
              <Text style={s.mapInfoLabel}>⭐ Rating</Text>
              <Text style={s.mapInfoValue}>
                {pharmacy.averageRating > 0 ? pharmacy.averageRating.toFixed(1) : 'New'}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={s.mapModalActions}>
            <TouchableOpacity style={s.mapBtnPrimary} onPress={openInMaps}>
              <Text style={s.mapBtnPrimaryIcon}>🗺️</Text>
              <Text style={s.mapBtnPrimaryTxt}>Open in Google Maps</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.mapBtnSecondary} onPress={shareLocation}>
              <Text style={s.mapBtnSecondaryIcon}>🔗</Text>
              <Text style={s.mapBtnSecondaryTxt}>Share Location</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Medicine Variant Row ───────────────────────────────────────────────────────
function MedicineVariant({ med, onBuy, onBookRider, pharmacy, isFirst }) {
const normalizedMed = {
    ...med,
    id: med.medicineId || med.id || med._id || '',
  };

  return (
    <View style={[s.variantRow, !isFirst && s.variantBorder]}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={s.medName}>{med.name}</Text>
          {med.genericName && med.genericName !== med.name && (
            <Text style={s.medGeneric}>{med.genericName}</Text>
          )}
        </View>
        {med.manufacturer ? (
          <Text style={s.medManufacturer}>{med.manufacturer}</Text>
        ) : null}
        <View style={s.stockChip}>
          <Text style={s.stockChipTxt}>✓ {med.quantity} {med.unit || 'units'} in stock</Text>
        </View>
      </View>

      <View style={s.priceAndBuy}>
        <View style={s.priceBlock}>
          <Text style={s.priceLabel}>PRICE</Text>
          <Text style={s.priceValue}>Rs.{med.price}</Text>
          <Text style={s.priceUnit}>per unit</Text>
        </View>
        <TouchableOpacity style={s.buyBtn} onPress={() => onBuy(pharmacy, med)}>
          <Text style={s.buyBtnIcon}>🛒</Text>
          <Text style={s.buyBtnTxt}>Buy Now</Text>
        </TouchableOpacity>
        {onBookRider && (
          <TouchableOpacity style={s.riderBtn} onPress={() => onBookRider(pharmacy, med)}>
            <Text style={s.riderBtnTxt}>🛵 Book rider</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ── Pharmacy Result Card ───────────────────────────────────────────────────────
function PharmacyCard({ item, onBuy, onBookRider, onViewLocation, onShare, rank }) {
  return (
    <View style={s.card}>
      {/* Rank indicator for top 3 */}
      {rank <= 3 && (
        <View style={[s.rankBadge, rank === 1 && s.rankGold, rank === 2 && s.rankSilver, rank === 3 && s.rankBronze]}>
          <Text style={s.rankTxt}>#{rank} Nearest</Text>
        </View>
      )}

      {/* Pharmacy Header */}
      <View style={s.cardHead}>
        <View style={s.pharmIcon}>
          <Text style={{ fontSize: 26 }}>🏪</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.pharmName} numberOfLines={1}>{item.pharmacyName}</Text>
          <Text style={s.pharmAddr} numberOfLines={1}>{item.address}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <StarRow rating={item.averageRating} total={item.totalRatings} />
            <DistanceBadge distance={item.distance} />
          </View>
        </View>
      </View>

      <View style={s.divider} />

      {/* All medicines from this pharmacy */}
      {item.medicines.map((med, idx) => (
        <MedicineVariant
          key={med.id || idx}
          med={med}
          pharmacy={item}
          onBuy={onBuy}
          onBookRider={onBookRider}
          isFirst={idx === 0}
        />
      ))}

      <View style={s.divider} />

      {/* Location + Share buttons */}
      <View style={s.locationRow}>
        <TouchableOpacity style={s.locBtn} onPress={() => onViewLocation(item)}>
          <Text style={s.locBtnIcon}>📍</Text>
          <Text style={s.locBtnTxt}>View Location</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.shareBtn} onPress={() => onShare(item)}>
          <Text style={s.locBtnIcon}>🔗</Text>
          <Text style={s.locBtnTxt}>Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Main Search Results Screen ────────────────────────────────────────────────
export default function SearchResultsScreen({ route, navigation }) {
  const { query, location } = route.params;
  const [results,     setResults]     = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [mapPharmacy, setMapPharmacy] = useState(null);

  const fetchResults = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await medicineAPI.search(query, location?.lat, location?.lng);
      setResults(res.data.results || []);
    } catch (err) {
      const msg = err.code === 'ECONNABORTED'
        ? 'Request timed out. Check your internet/server connection.'
        : err.response?.data?.message || 'Search failed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [query, location]);

  useEffect(() => { fetchResults(); }, []);

  const handleShare = async (pharmacy) => {
    const [lng, lat] = pharmacy.location?.coordinates || [0, 0];
    const url = `https://maps.google.com/?q=${lat},${lng}`;
    try {
      await Share.share({
        message: `💊 ${pharmacy.pharmacyName}\n📍 ${pharmacy.address}\n\nFind medicines here:\n${url}\n\nShared via MediStock`,
        title: pharmacy.pharmacyName,
        url,
      });
    } catch {}
  };

  const handleBuy = (pharmacy, medicine) => {
    navigation.navigate('Order', { pharmacy, medicine, query });
  };

  const handleBookRider = (pharmacy, medicine) => {
    navigation.navigate('NearbyRiders', { pharmacy, medicine });
  };

  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle} numberOfLines={1}>"{query}"</Text>
          {!loading && (
            <Text style={s.headerSub}>
              {results.length === 0
                ? 'No pharmacies found'
                : `${results.length} ${results.length === 1 ? 'pharmacy' : 'pharmacies'} found • nearest first`}
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={fetchResults} style={s.refreshBtn}>
          <Text style={{ fontSize: 20, color: '#94a3b8' }}>↻</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color="#10b981" />
          <Text style={s.loadTxt}>Searching all pharmacies...</Text>
          <Text style={s.loadSubTxt}>Checking stock near you</Text>
        </View>
      ) : error ? (
        <View style={s.center}>
          <Text style={{ fontSize: 52, marginBottom: 16 }}>⚠️</Text>
          <Text style={s.errorTxt}>{error}</Text>
          <TouchableOpacity style={s.retryBtn} onPress={fetchResults}>
            <Text style={s.retryTxt}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : results.length === 0 ? (
        <View style={s.center}>
          <Text style={{ fontSize: 56, marginBottom: 16 }}>💊</Text>
          <Text style={s.emptyTitle}>Not Available</Text>
          <Text style={s.emptyMsg}>
            No pharmacy near you has "{query}" in stock right now.
          </Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => navigation.goBack()}>
            <Text style={s.retryTxt}>Search Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={item => item.pharmacyId?.toString()}
          renderItem={({ item, index }) => (
            <PharmacyCard
              item={item}
              rank={index + 1}
              onBuy={handleBuy}
              onBookRider={handleBookRider}
              onViewLocation={setMapPharmacy}
              onShare={handleShare}
            />
          )}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={s.sortHint}>
              <Text style={s.sortHintTxt}>📏 Sorted by distance — nearest pharmacy first</Text>
            </View>
          }
        />
      )}

      {/* Location Modal */}
      <LocationModal
        visible={!!mapPharmacy}
        pharmacy={mapPharmacy}
        onClose={() => setMapPharmacy(null)}
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen:         { flex: 1, backgroundColor: '#f1f5f9' },

  // Header
  header:         { flexDirection: 'row', alignItems: 'center', paddingTop: Platform.OS === 'ios' ? 56 : 40, paddingBottom: 16, paddingHorizontal: 16, backgroundColor: '#0f172a', gap: 8 },
  backBtn:        { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  backArrow:      { fontSize: 34, color: '#fff', lineHeight: 38 },
  headerTitle:    { fontSize: 16, fontWeight: '700', color: '#fff' },
  headerSub:      { fontSize: 12, color: '#64748b', marginTop: 2 },
  refreshBtn:     { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },

  // States
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  loadTxt:        { color: '#334155', marginTop: 20, fontSize: 16, fontWeight: '600' },
  loadSubTxt:     { color: '#94a3b8', marginTop: 6, fontSize: 13 },
  errorTxt:       { color: '#ef4444', textAlign: 'center', fontSize: 14, lineHeight: 22, marginBottom: 8 },
  retryBtn:       { marginTop: 20, paddingHorizontal: 32, paddingVertical: 14, backgroundColor: '#10b981', borderRadius: 16 },
  retryTxt:       { color: '#fff', fontWeight: '700', fontSize: 15 },
  emptyTitle:     { fontSize: 22, fontWeight: '800', color: '#0f172a', marginBottom: 10 },
  emptyMsg:       { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 22 },

  // List
  list:           { padding: 14, gap: 14, paddingBottom: 40 },
  sortHint:       { backgroundColor: '#e0f2fe', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, marginBottom: 4 },
  sortHintTxt:    { fontSize: 12, color: '#0369a1', fontWeight: '600' },

  // Card
  card:           { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, elevation: 5 },
  rankBadge:      { paddingHorizontal: 14, paddingVertical: 6, alignSelf: 'flex-start', marginLeft: 16, marginTop: 12, borderRadius: 20 },
  rankGold:       { backgroundColor: '#fef3c7' },
  rankSilver:     { backgroundColor: '#f1f5f9' },
  rankBronze:     { backgroundColor: '#ffedd5' },
  rankTxt:        { fontSize: 11, fontWeight: '700', color: '#44403c' },

  // Pharmacy header
  cardHead:       { flexDirection: 'row', gap: 14, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14 },
  pharmIcon:      { width: 54, height: 54, backgroundColor: '#f0fdf4', borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d1fae5' },
  pharmName:      { fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 2 },
  pharmAddr:      { fontSize: 12, color: '#64748b', marginBottom: 4 },
  divider:        { height: 1, backgroundColor: '#f1f5f9', marginHorizontal: 18 },

  // Distance badge (inline)
  distBadge:      { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#dbeafe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  distBadgeIcon:  { fontSize: 10 },
  distBadgeTxt:   { fontSize: 11, fontWeight: '700', color: '#1d4ed8' },

  // Medicine variant
  variantRow:     { flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 14, alignItems: 'center', gap: 10 },
  variantBorder:  { borderTopWidth: 1, borderTopColor: '#f8fafc' },
  medName:        { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  medGeneric:     { fontSize: 12, color: '#94a3b8', backgroundColor: '#f8fafc', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  medManufacturer:{ fontSize: 11, color: '#94a3b8', marginTop: 2 },
  stockChip:      { alignSelf: 'flex-start', backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 6 },
  stockChipTxt:   { fontSize: 11, fontWeight: '600', color: '#16a34a' },

  // Price + buy
  priceAndBuy:    { alignItems: 'flex-end', gap: 8 },
  priceBlock:     { alignItems: 'flex-end' },
  priceLabel:     { fontSize: 9, color: '#94a3b8', fontWeight: '700', letterSpacing: 0.5 },
  priceValue:     { fontSize: 22, fontWeight: '800', color: '#0f172a', lineHeight: 26 },
  priceUnit:      { fontSize: 10, color: '#94a3b8' },
  buyBtn:         { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#10b981', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, shadowColor: '#10b981', shadowOpacity: 0.35, shadowRadius: 6, elevation: 3 },
  buyBtnIcon:     { fontSize: 13 },
  buyBtnTxt:      { color: '#fff', fontWeight: '700', fontSize: 13 },
  riderBtn:       { backgroundColor: '#eef2ff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#c7d2fe' },
  riderBtnTxt:    { color: '#4338ca', fontWeight: '800', fontSize: 12 },

  // Location + share row
  locationRow:    { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingVertical: 14 },
  locBtn:         { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, backgroundColor: '#f8fafc', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  shareBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, backgroundColor: '#f8fafc', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  locBtnIcon:     { fontSize: 15 },
  locBtnTxt:      { fontSize: 13, fontWeight: '600', color: '#334155' },

  // Location Modal
  mapModalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  mapModalCard:     { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: Platform.OS === 'ios' ? 40 : 24 },
  mapModalHeader:   { flexDirection: 'row', alignItems: 'flex-start', padding: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  mapModalTitle:    { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  mapModalAddr:     { fontSize: 13, color: '#64748b', marginTop: 4, lineHeight: 20 },
  mapModalClose:    { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9', borderRadius: 18 },
  mapPreviewBox:    { margin: 16, backgroundColor: '#f8fafc', borderRadius: 18, paddingVertical: 24, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
  mapCoordsTxt:     { fontSize: 11, color: '#94a3b8', marginBottom: 12 },
  mapIconRow:       { alignItems: 'center' },
  mapOpenHint:      { fontSize: 13, color: '#64748b', marginTop: 10, fontWeight: '500' },
  mapInfoRow:       { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 16, marginBottom: 16 },
  mapInfoItem:      { alignItems: 'center', gap: 4 },
  mapInfoLabel:     { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  mapInfoValue:     { fontSize: 14, color: '#0f172a', fontWeight: '700' },
  mapModalActions:  { paddingHorizontal: 16, gap: 10 },
  mapBtnPrimary:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#10b981', paddingVertical: 16, borderRadius: 16, shadowColor: '#10b981', shadowOpacity: 0.35, shadowRadius: 10, elevation: 4 },
  mapBtnPrimaryIcon:{ fontSize: 18 },
  mapBtnPrimaryTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  mapBtnSecondary:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#f8fafc', paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, borderColor: '#e2e8f0' },
  mapBtnSecondaryIcon:{ fontSize: 18 },
  mapBtnSecondaryTxt: { color: '#334155', fontWeight: '700', fontSize: 15 },
});
