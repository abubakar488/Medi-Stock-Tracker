import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

function LoadingScreen({ message }) {
  return (
    <View style={bootStyles.loading}>
      <ActivityIndicator size="large" color="#10b981" />
      <Text style={bootStyles.loadingText}>{message || 'Loading MediStock…'}</Text>
    </View>
  );
}

export default function App() {
  const [Navigator, setNavigator] = useState(null);
  const [bootError, setBootError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mod = await import('./src/navigation/AppNavigator');
        if (!cancelled) setNavigator(() => mod.default);
      } catch (e) {
        if (!cancelled) {
          setBootError(e?.message || String(e));
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (bootError) {
    return (
      <View style={bootStyles.errorWrap}>
        <Text style={bootStyles.errorTitle}>Could not start app</Text>
        <Text style={bootStyles.errorText}>{bootError}</Text>
        <Text style={bootStyles.errorHint}>
          Try: npm run start:clear{'\n'}
          Or: npm run start:tunnel
        </Text>
      </View>
    );
  }

  if (!Navigator) {
    return <LoadingScreen />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Navigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const bootStyles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  loadingText: { color: '#94a3b8', fontSize: 15 },
  errorWrap: {
    flex: 1,
    backgroundColor: '#0f172a',
    padding: 24,
    paddingTop: 60,
    justifyContent: 'center',
  },
  errorTitle: { color: '#f87171', fontWeight: '800', fontSize: 18, marginBottom: 12 },
  errorText: { color: '#fca5a5', fontSize: 13, lineHeight: 20, marginBottom: 16 },
  errorHint: { color: '#64748b', fontSize: 12, lineHeight: 18 },
});
