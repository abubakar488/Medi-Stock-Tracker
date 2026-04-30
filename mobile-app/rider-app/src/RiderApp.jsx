import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import LoginScreen from './screens/LoginScreen';
import RegisterIndependentScreen from './screens/RegisterIndependentScreen';
import OrderListScreen from './screens/OrderListScreen';
import OrderDetailScreen from './screens/OrderDetailScreen';

export default function RiderApp() {
  const [rider,   setRider]   = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [booting, setBooting] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [loginNotice, setLoginNotice] = useState('');

  useEffect(() => {
    AsyncStorage.getItem('riderInfo').then(v => {
      if (v) setRider(JSON.parse(v));
      setBooting(false);
    });
  }, []);

  const handleLogout = async () => {
    await AsyncStorage.multiRemove(['riderToken', 'riderInfo']);
    setRider(null);
    setOrderId(null);
  };

  if (booting) return (
    <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color="#10b981" />
    </View>
  );

  if (!rider) {
    if (showRegister) {
      return (
        <RegisterIndependentScreen
          onBack={() => setShowRegister(false)}
          onRegistered={() => {
            setShowRegister(false);
            setLoginNotice('Registration submitted. After an admin approves your account, sign in here with your phone and password.');
          }}
        />
      );
    }
    return (
      <LoginScreen
        onLogin={setRider}
        onRegister={() => { setLoginNotice(''); setShowRegister(true); }}
        notice={loginNotice}
      />
    );
  }
  if (orderId) return <OrderDetailScreen orderId={orderId} onBack={() => setOrderId(null)} />;
  return <OrderListScreen riderInfo={rider} onSelect={setOrderId} onLogout={handleLogout} />;
}