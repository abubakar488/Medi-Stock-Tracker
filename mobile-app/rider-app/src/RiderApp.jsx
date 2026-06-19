import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { riderProfileAPI } from './services/api';

import LoginScreen from './screens/LoginScreen';
import RegisterIndependentScreen from './screens/RegisterIndependentScreen';
import OrderListScreen from './screens/OrderListScreen';
import OrderDetailScreen from './screens/OrderDetailScreen';
import WalletScreen from './screens/WalletScreen';
import RiderErrandDetailScreen from './screens/RiderErrandDetailScreen';

export default function RiderApp() {
  const [rider,   setRider]   = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [errandId, setErrandId] = useState(null);
  const [booting, setBooting] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [loginNotice, setLoginNotice] = useState('');
  const [walletOpen, setWalletOpen] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('riderInfo').then(v => {
      if (v) setRider(JSON.parse(v));
      setBooting(false);
    });
  }, []);

  useEffect(() => {
    if (!rider || rider.employmentType !== 'independent') return undefined;

    let interval;
    const publishLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        await riderProfileAPI.updateLocation(loc.coords.longitude, loc.coords.latitude);
      } catch {
        // ignore transient GPS / network errors
      }
    };

    publishLocation();
    interval = setInterval(publishLocation, 60_000);
    return () => clearInterval(interval);
  }, [rider]);

  const handleLogout = async () => {
    await AsyncStorage.multiRemove(['riderToken', 'riderInfo']);
    setRider(null);
    setOrderId(null);
    setErrandId(null);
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
  if (walletOpen) {
    return (
      <WalletScreen riderInfo={rider} onBack={() => setWalletOpen(false)} />
    );
  }
  if (orderId) return <OrderDetailScreen orderId={orderId} onBack={() => setOrderId(null)} />;
  if (errandId) {
    return (
      <RiderErrandDetailScreen
        errandId={String(errandId)}
        onBack={() => setErrandId(null)}
      />
    );
  }
  return (
    <OrderListScreen
      riderInfo={rider}
      onSelect={setOrderId}
      onSelectErrand={setErrandId}
      onLogout={handleLogout}
      onWallet={() => setWalletOpen(true)}
    />
  );
}