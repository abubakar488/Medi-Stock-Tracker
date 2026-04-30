import { registerRootComponent } from 'expo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import RiderApp from './src/RiderApp';

function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" backgroundColor="#0f172a" />
      <RiderApp />
    </GestureHandlerRootView>
  );
}

registerRootComponent(App);