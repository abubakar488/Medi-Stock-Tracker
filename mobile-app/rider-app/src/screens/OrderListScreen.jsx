import React, { useState, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { riderOrderAPI, riderErrandAPI } from '../services/api';

const STATUS_CFG = {
  assigned:   { label: 'Ready to Pick Up', color: '#fef9c3', textColor: '#92400e', dot: '🟡' },
  on_the_way: { label: 'On The Way',       color: '#dbeafe', textColor: '#1d4ed8', dot: '🔵' },
};

function OrderCard({ order, onPress }) {
  const cfg = STATUS_CFG[order.status] || STATUS_CFG.assigned;

  return (
    <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.85}>
      {/* Header */}
      <View style={s.cardHead}>
        <View>
          <Text style={s.orderId}>#{order._id.slice(-6).toUpperCase()}</Text>
          <Text style={s.orderTime}>
            {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
        <View style={[s.statusBadge, { backgroundColor: cfg.color }]}>
          <Text>{cfg.dot}</Text>
          <Text style={[s.statusTxt, { color: cfg.textColor }]}>{cfg.label}</Text>
        </View>
      </View>

      {/* Patient */}
      <View style={s.patientRow}>
        <View style={s.patientAvatar}>
          <Text style={{ fontSize: 18 }}>👤</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.patientName}>{order.patientId?.name}</Text>
          <Text style={s.patientPhone}>{order.patientId?.phone}</Text>
        </View>
        <View style={s.callHint}>
          <Text style={s.callHintTxt}>Tap to view</Text>
        </View>
      </View>

      {/* Address */}
      <View style={s.addressRow}>
        <Text style={s.addressIcon}>📍</Text>
        <Text style={s.addressTxt} numberOfLines={2}>
          {order.deliveryLocation?.address || 'Location pinned on map'}
        </Text>
      </View>

      {/* Footer */}
      <View style={s.cardFoot}>
        <Text style={s.itemCount}>{order.medicines.length} item(s)</Text>
        <Text style={s.totalAmt}>Rs.{order.totalAmount}</Text>
      </View>
    </TouchableOpacity>
  );
}

function HistoryCard({ order, onPress }) {
  const isDelivered = order.status === 'delivered';
  return (
    <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.85}>
      <View style={s.cardHead}>
        <View>
          <Text style={s.orderId}>#{order._id.slice(-6).toUpperCase()}</Text>
          <Text style={s.orderTime}>
            {new Date(order.updatedAt || order.createdAt).toLocaleDateString()}
          </Text>
        </View>
        <Text style={{ fontSize: 12, fontWeight: '700', color: isDelivered ? '#10b981' : '#f87171' }}>
          {isDelivered ? 'Delivered' : '⛔ Cancelled'}
        </Text>
      </View>
      <Text style={s.patientName}>{order.patientId?.name}</Text>
      <View style={s.cardFoot}>
        <Text style={s.itemCount}>{order.pharmacyId?.pharmacyName}</Text>
        <Text style={s.totalAmt}>Rs.{order.totalAmount}</Text>
      </View>
    </TouchableOpacity>
  );
}

function ErrandCard({ errand, onPress }) {
  return (
    <TouchableOpacity style={s.card} onPress={onPress}>
      <Text style={s.orderId}>{errand.title}</Text>
      <Text style={[s.statusTxt, { color: '#a5b4fc' }]}>{errand.status}</Text>
      <Text style={s.addressTxt} numberOfLines={2}>{errand.instructions}</Text>
      <Text style={s.totalAmt}>COD Rs.{errand.cashToCollect}</Text>
    </TouchableOpacity>
  );
}

export default function OrderListScreen({ riderInfo, onSelect, onSelectErrand, onLogout, onWallet }) {
  const isIndependent = riderInfo?.employmentType === 'independent';
  const [orders,  setOrders]  = useState([]);
  const [errands, setErrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(isIndependent ? 'errands' : 'active');
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await riderOrderAPI.getAssigned();
      setOrders(res.data.orders);
    } catch {}
    finally { setLoading(false); }
  };

  const loadErrands = async () => {
    setLoading(true);
    try {
      const res = await riderErrandAPI.getList();
      setErrands(res.data.errands || []);
    } catch (e) {
      console.error('loadErrands error:', e.response?.status, e.response?.data?.message);
      setErrands([]);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await riderOrderAPI.getHistory();
      setHistory(res.data.orders);
    } catch {}
    finally { setHistoryLoading(false); }
  };

  // Load errands immediately on mount for independent riders
  useEffect(() => {
    if (isIndependent) {
      loadErrands();
    }
  }, []);

  useEffect(() => {
    if (tab === 'active') {
      load();
      const interval = setInterval(load, 20000);
      return () => clearInterval(interval);
    }
    if (tab === 'errands' && isIndependent) {
      loadErrands();
      const interval = setInterval(loadErrands, 15000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [tab, isIndependent]);

  return (
    <View style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>My Deliveries</Text>
          <Text style={s.headerSub}>Hello, {riderInfo?.name}</Text>
          {/* Rider Rating */}
          {(riderInfo?.riderRatingCount > 0) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <Text style={{ color: '#f59e0b', fontSize: 13 }}>★</Text>
              <Text style={{ color: '#f59e0b', fontWeight: '700', fontSize: 13 }}>
                {Number(riderInfo.averageRiderRating).toFixed(1)}
              </Text>
              <Text style={{ color: '#475569', fontSize: 11 }}>
                ({riderInfo.riderRatingCount} {riderInfo.riderRatingCount === 1 ? 'review' : 'reviews'})
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#475569', fontSize: 11, marginTop: 4 }}>No ratings yet</Text>
          )}
        </View>
        <View style={s.headerRight}>
          {onWallet && (
            <TouchableOpacity onPress={onWallet} style={s.iconBtn}>
              <Text style={{ fontSize: 18 }}>💰</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={load} style={s.iconBtn}>
            <Text style={{ fontSize: 20, color: '#94a3b8' }}>↻</Text>
          </TouchableOpacity>
          {/* Professional logout button */}
          <TouchableOpacity onPress={onLogout} style={[s.iconBtn, { backgroundColor: '#1e1a2a' }]}>
            <Text style={{ fontSize: 16, color: '#f87171', fontWeight: '700', lineHeight: 20 }}>
              {'→|'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Stats Bar */}
      <View style={s.statsBar}>
        <View style={s.statItem}>
          <Text style={s.statVal}>{orders.length}</Text>
          <Text style={s.statLbl}>Active</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statItem}>
          <Text style={s.statVal}>{orders.filter(o => o.status === 'on_the_way').length}</Text>
          <Text style={s.statLbl}>On The Way</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statItem}>
          <Text style={s.statVal}>{orders.filter(o => o.status === 'assigned').length}</Text>
          <Text style={s.statLbl}>Pending Pickup</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, backgroundColor: '#1e293b', borderRadius: 12, padding: 4 }}>
        {isIndependent && (
          <TouchableOpacity
            style={[{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
              tab === 'errands' && { backgroundColor: '#6366f1' }]}
            onPress={() => setTab('errands')}
          >
            <Text style={{ color: tab === 'errands' ? '#fff' : '#64748b', fontWeight: '700', fontSize: 12 }}>
              Errands ({errands.length})
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
            tab === 'active' && { backgroundColor: '#10b981' }]}
          onPress={() => setTab('active')}
        >
          <Text style={{ color: tab === 'active' ? '#fff' : '#64748b', fontWeight: '700', fontSize: 12 }}>
            Orders ({orders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
            tab === 'history' && { backgroundColor: '#475569' }]}
          onPress={() => { setTab('history'); if (!history.length) loadHistory(); }}
        >
          <Text style={{ color: tab === 'history' ? '#fff' : '#64748b', fontWeight: '700', fontSize: 12 }}>
            History
          </Text>
        </TouchableOpacity>
      </View>

      {tab === 'errands' && isIndependent ? (
        loading ? (
          <View style={s.center}><ActivityIndicator size="large" color="#6366f1" /></View>
        ) : (
          <FlatList
            data={errands}
            keyExtractor={i => i._id}
            renderItem={({ item }) => (
              <ErrandCard errand={item} onPress={() => onSelectErrand?.(String(item._id))} />
            )}
            contentContainerStyle={s.list}
            ListEmptyComponent={
              <View style={s.center}>
                <Text style={s.emptyTitle}>No errand requests</Text>
                <Text style={s.emptySub}>Patients can book you from the patient app Riders tab</Text>
              </View>
            }
            refreshing={loading}
            onRefresh={loadErrands}
          />
        )
      ) : null}

      {tab !== 'errands' && tab === 'history' ? (
        historyLoading ? (
          <View style={s.center}><ActivityIndicator size="large" color="#6366f1" /></View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={i => i._id}
            renderItem={({ item }) => (
              <HistoryCard order={item} onPress={() => onSelect(item._id)} />
            )}
            contentContainerStyle={s.list}
            ListEmptyComponent={
              <View style={s.center}>
                <Text style={s.emptyEmoji}>📭</Text>
                <Text style={s.emptyTitle}>No History Yet</Text>
              </View>
            }
          />
        )
      ) : tab !== 'errands' && loading ? (
        <View style={s.center}><ActivityIndicator size="large" color="#10b981" /></View>
      ) : tab !== 'errands' && orders.length === 0 ? (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>📭</Text>
          <Text style={s.emptyTitle}>No Active Deliveries</Text>
          <Text style={s.emptySub}>New orders assigned to you will appear here automatically</Text>
          <TouchableOpacity style={s.refreshBtn} onPress={load}>
            <Text style={s.refreshTxt}>↻  Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : tab !== 'errands' ? (
        <FlatList
          data={orders}
          keyExtractor={i => i._id}
          renderItem={({ item }) => (
            <OrderCard order={item} onPress={() => onSelect(item._id)} />
          )}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshing={loading}
          onRefresh={load}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: '#0f172a' },
  header:       { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 20 },
  headerTitle:  { fontSize: 26, fontWeight: '800', color: '#fff' },
  headerSub:    { fontSize: 14, color: '#64748b', marginTop: 4 },
  headerRight:  { flexDirection: 'row', gap: 4, marginTop: 4 },
  iconBtn:      { width: 40, height: 40, backgroundColor: '#1e293b', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statsBar:     { flexDirection: 'row', backgroundColor: '#1e293b', marginHorizontal: 16, borderRadius: 16, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#334155' },
  statItem:     { flex: 1, alignItems: 'center' },
  statVal:      { fontSize: 24, fontWeight: '800', color: '#fff' },
  statLbl:      { fontSize: 11, color: '#64748b', marginTop: 3, fontWeight: '600' },
  statDivider:  { width: 1, backgroundColor: '#334155', marginHorizontal: 8 },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyEmoji:   { fontSize: 56, marginBottom: 16 },
  emptyTitle:   { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 8 },
  emptySub:     { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 22 },
  refreshBtn:   { marginTop: 20, paddingHorizontal: 28, paddingVertical: 12, backgroundColor: '#1e293b', borderRadius: 14, borderWidth: 1, borderColor: '#334155' },
  refreshTxt:   { color: '#10b981', fontWeight: '700', fontSize: 14 },
  list:         { padding: 16, gap: 12, paddingBottom: 40 },
  card:         { backgroundColor: '#1e293b', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#334155' },
  cardHead:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  orderId:      { fontSize: 18, fontWeight: '800', color: '#fff' },
  orderTime:    { fontSize: 12, color: '#64748b', marginTop: 3 },
  statusBadge:  { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  statusTxt:    { fontSize: 12, fontWeight: '700' },
  patientRow:   { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12, backgroundColor: '#0f172a', padding: 12, borderRadius: 14 },
  patientAvatar:{ width: 40, height: 40, backgroundColor: '#1e293b', borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  patientName:  { fontSize: 15, fontWeight: '700', color: '#fff' },
  patientPhone: { fontSize: 12, color: '#64748b', marginTop: 2 },
  callHint:     { backgroundColor: '#0f172a', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#334155' },
  callHintTxt:  { fontSize: 11, color: '#64748b', fontWeight: '600' },
  addressRow:   { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 14 },
  addressIcon:  { fontSize: 14, marginTop: 1 },
  addressTxt:   { flex: 1, fontSize: 13, color: '#94a3b8', lineHeight: 20 },
  cardFoot:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#0f172a', paddingTop: 12 },
  itemCount:    { fontSize: 13, color: '#64748b' },
  totalAmt:     { fontSize: 18, fontWeight: '800', color: '#10b981' },
});
