import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { riderCashAPI } from '../services/api';

export default function WalletScreen({ riderInfo, onBack }) {
  const [logs, setLogs]       = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await riderCashAPI.getMyLogs();
      setLogs(res.data.logs || []);
    } catch {}
    finally { setLoading(false); }
  };

  const handleSubmitToPharmacy = async (logId, amount) => {
    Alert.alert(
      'Submit Cash to Pharmacy',
      `Confirm submitting Rs.${amount} to pharmacy?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              await riderCashAPI.submitToPharmacy(logId);
              Alert.alert('Done', 'Cash submitted to pharmacy successfully!');
              load();
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || 'Failed to submit. Try again.');
            }
          },
        },
      ]
    );
  };

  useEffect(() => { load(); }, []);

  const totalEarned  = logs.reduce((s, l) => s + (l.amountCollected || 0), 0);
  const totalSettled = logs.reduce((s, l) => s + (l.amountSubmitted || 0), 0);
  const pending      = totalEarned - totalSettled;

  const avgRating   = riderInfo?.averageRiderRating || 0;
  const ratingCount = riderInfo?.riderRatingCount   || 0;

  return (
    <View style={s.screen}>
      <View style={s.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={s.backBtn}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.title}>💰 My Earnings</Text>
          <Text style={s.sub}>Last 30 days</Text>
        </View>
        {/* Rider Rating Badge */}
        <View style={s.ratingBadge}>
          <Text style={s.ratingStar}>★</Text>
          <View>
            <Text style={s.ratingVal}>
              {avgRating > 0 ? avgRating.toFixed(1) : '—'}
            </Text>
            <Text style={s.ratingLbl}>
              {ratingCount > 0 ? `${ratingCount} reviews` : 'No ratings yet'}
            </Text>
          </View>
        </View>
      </View>

      <View style={s.balanceCard}>
        <Text style={s.balLabel}>Wallet Balance</Text>
        <Text style={s.balAmount}>Rs.{riderInfo?.walletBalance ?? 0}</Text>
        <View style={s.balRow}>
          <View style={s.balStat}>
            <Text style={s.balStatVal}>Rs.{totalEarned}</Text>
            <Text style={s.balStatLbl}>Total Collected</Text>
          </View>
          <View style={s.balDivider} />
          <View style={s.balStat}>
            <Text style={s.balStatVal}>Rs.{totalSettled}</Text>
            <Text style={s.balStatLbl}>Submitted</Text>
          </View>
          <View style={s.balDivider} />
          <View style={s.balStat}>
            <Text style={[s.balStatVal, { color: '#f59e0b' }]}>Rs.{pending}</Text>
            <Text style={s.balStatLbl}>Pending</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#10b981" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={logs}
          keyExtractor={i => i._id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 40 }}>
              <Text style={{ fontSize: 40, marginBottom: 12 }}>📭</Text>
              <Text style={{ color: '#64748b', fontSize: 15 }}>No cash logs in last 30 days</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={s.logCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.logOrderId}>Order #{item.orderId?.toString().slice(-6).toUpperCase()}</Text>
                <Text style={[s.logSettled, {
                  color: item.isSettled ? '#10b981' : item.riderSubmitted ? '#38bdf8' : '#f59e0b',
                }]}>
                  {item.isSettled ? 'Settled' : item.riderSubmitted ? 'Submitted' : 'Pending'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={{ color: '#94a3b8', fontSize: 13 }}>Collected</Text>
                <Text style={{ color: '#fff', fontWeight: '700' }}>Rs.{item.amountCollected}</Text>
              </View>
              {item.isSettled && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                  <Text style={{ color: '#94a3b8', fontSize: 13 }}>Submitted</Text>
                  <Text style={{ color: '#10b981', fontWeight: '700' }}>Rs.{item.amountSubmitted}</Text>
                </View>
              )}
              <Text style={{ color: '#475569', fontSize: 11, marginTop: 6 }}>
                {new Date(item.collectedAt).toLocaleDateString()} {new Date(item.collectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>

              {/* Submit button — always visible, changes style based on state */}
              {!item.isSettled && (
                <TouchableOpacity
                  style={[
                    s.submitBtn,
                    item.riderSubmitted
                      ? s.submitBtnDone
                      : s.submitBtnActive,
                  ]}
                  onPress={item.riderSubmitted ? undefined : () => handleSubmitToPharmacy(item._id, item.amountCollected)}
                  activeOpacity={item.riderSubmitted ? 1 : 0.8}
                >
                  <Text style={s.submitBtnTxt}>
                    {item.riderSubmitted ? '✓  Submitted to Pharmacy' : '↑  Submit to Pharmacy'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#0f172a' },
  header:        { flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 16, gap: 12 },
  backBtn:       { width: 40, height: 40, backgroundColor: '#1e293b', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backArrow:     { fontSize: 28, color: '#fff', lineHeight: 32 },
  title:         { fontSize: 22, fontWeight: '800', color: '#fff' },
  sub:           { fontSize: 12, color: '#64748b', marginTop: 2 },
  ratingBadge:   { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#1e293b', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#334155' },
  ratingStar:    { fontSize: 20, color: '#f59e0b' },
  ratingVal:     { fontSize: 15, fontWeight: '800', color: '#fff' },
  ratingLbl:     { fontSize: 10, color: '#64748b', marginTop: 1 },
  balanceCard:   { backgroundColor: '#1e293b', marginHorizontal: 16, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#334155', marginBottom: 8 },
  balLabel:      { fontSize: 13, color: '#64748b', fontWeight: '600', marginBottom: 4 },
  balAmount:     { fontSize: 36, fontWeight: '900', color: '#10b981', marginBottom: 16 },
  balRow:        { flexDirection: 'row', alignItems: 'center' },
  balStat:       { flex: 1, alignItems: 'center' },
  balStatVal:    { fontSize: 16, fontWeight: '800', color: '#fff' },
  balStatLbl:    { fontSize: 11, color: '#64748b', marginTop: 3 },
  balDivider:    { width: 1, height: 32, backgroundColor: '#334155' },
  logCard:       { backgroundColor: '#1e293b', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#334155' },
  logOrderId:    { fontSize: 15, fontWeight: '700', color: '#fff' },
  logSettled:    { fontSize: 12, fontWeight: '700' },
  submitBtn:     { borderRadius: 10, paddingVertical: 11, marginTop: 12, alignItems: 'center' },
  submitBtnActive: { backgroundColor: '#10b981' },
  submitBtnDone: { backgroundColor: '#1e3a2e', borderWidth: 1, borderColor: '#10b981' },
  submitBtnTxt:  { color: '#fff', fontWeight: '700', fontSize: 13, letterSpacing: 0.3 },
});
