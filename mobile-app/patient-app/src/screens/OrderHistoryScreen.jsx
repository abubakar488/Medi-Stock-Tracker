import React, { useState, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { orderAPI } from '../services/api';

const STATUS_CONFIG = {
  placed:     { label: 'New Order',       color: '#dbeafe', textColor: '#1d4ed8', dot: '🔵' },
  accepted:   { label: 'Accepted',        color: '#fef9c3', textColor: '#92400e', dot: '🟡' },
  assigned:   { label: 'Assigned',        color: '#ede9fe', textColor: '#5b21b6', dot: '🟣' },
  on_the_way: { label: 'On The Way',      color: '#ecfdf5', textColor: '#065f46', dot: '🟢' },
  reached:    { label: '📍 At Your Door', color: '#fff7ed', textColor: '#c2410c', dot: '📍' },
  delivered:  { label: 'Delivered',       color: '#f0fdf4', textColor: '#166534', dot: '🟢' },
  cancelled:  { label: 'Cancelled',       color: '#f1f5f9', textColor: '#64748b', dot: '⛔' },
};

function OrderCard({ order, onPress }) {
  const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;

  return (
    <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.8}>
      <View style={s.cardTop}>
        <View>
          <Text style={s.orderId}>#{order._id.slice(-6).toUpperCase()}</Text>
          <Text style={s.orderDate}>
            {new Date(order.createdAt).toLocaleDateString('en-PK', {
              day: 'numeric', month: 'short', year: 'numeric',
            })}
          </Text>
        </View>
        <View style={[s.statusBadge, { backgroundColor: cfg.color }]}>
          <Text style={{ fontSize: 12 }}>{cfg.dot}</Text>
          <Text style={[s.statusTxt, { color: cfg.textColor }]}>{cfg.label}</Text>
        </View>
      </View>
      <View style={s.cardBottom}>
        <View style={s.pharmRow}>
          <Text style={{ fontSize: 16 }}>🏥</Text>
          <Text style={s.pharmName} numberOfLines={1}>{order.pharmacyId?.pharmacyName}</Text>
        </View>
        <Text style={s.totalAmt}>Rs.{order.totalAmount}</Text>
      </View>
      <View style={s.cardFooter}>
        <Text style={s.itemCount}>
          {order.medicines.length} {order.medicines.length === 1 ? 'item' : 'items'}
        </Text>
        <Text style={s.tapHint}>Tap to track →</Text>
      </View>
    </TouchableOpacity>
  );
}

export default function OrderHistoryScreen({ navigation }) {
  const [orders,  setOrders]  = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await orderAPI.getHistory();
      setOrders(res.data.orders);
    } catch {}
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <Text style={s.headerTitle}>My Orders</Text>
        <TouchableOpacity onPress={load} style={s.refreshBtn}>
          <Text style={{ fontSize: 20, color: '#94a3b8' }}>↻</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color="#10b981" /></View>
      ) : orders.length === 0 ? (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>📭</Text>
          <Text style={s.emptyTitle}>No Orders Yet</Text>
          <Text style={s.emptySub}>Search for medicines and place your first order</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={i => i._id}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              onPress={() => navigation.navigate('OrderTracking', {
                orderId: String(item._id),
              })}
            />
          )}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshing={loading}
          onRefresh={load}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen:      { flex: 1, backgroundColor: '#f1f5f9' },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 20, backgroundColor: '#0f172a' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  refreshBtn:  { padding: 6 },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyEmoji:  { fontSize: 56, marginBottom: 16 },
  emptyTitle:  { fontSize: 20, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  emptySub:    { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 22 },
  list:        { padding: 16, gap: 12, paddingBottom: 40 },
  card:        { backgroundColor: '#fff', borderRadius: 20, padding: 18, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  orderId:     { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  orderDate:   { fontSize: 12, color: '#64748b', marginTop: 3 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  statusTxt:   { fontSize: 12, fontWeight: '700' },
  cardBottom:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  pharmRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  pharmName:   { fontSize: 14, color: '#334155', fontWeight: '500', flex: 1 },
  totalAmt:    { fontSize: 18, fontWeight: '800', color: '#10b981' },
  cardFooter:  { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 10 },
  itemCount:   { fontSize: 12, color: '#94a3b8' },
  tapHint:     { fontSize: 12, color: '#10b981', fontWeight: '600' },
});
