import React from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const Root  = createNativeStackNavigator();

const ACTIVE_COLOR   = '#10b981';
const INACTIVE_COLOR = '#64748b';
const TAB_BG         = '#0f172a';

function TabIcon({ icon, focused }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{icon}</Text>
    </View>
  );
}

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Home" getComponent={() => require('../screens/HomeScreen').default} />
      <Stack.Screen name="SearchResults" getComponent={() => require('../screens/SearchResultsScreen').default} />
      <Stack.Screen name="Order" getComponent={() => require('../screens/OrderScreen').default} />
      <Stack.Screen name="NearbyRiders" getComponent={() => require('../screens/IndependentRidersScreen').default} />
    </Stack.Navigator>
  );
}

function RidersStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="RiderList" getComponent={() => require('../screens/IndependentRidersScreen').default} />
      <Stack.Screen
        name="RequestErrand"
        getComponent={() => require('../screens/RequestErrandScreen').default}
      />
    </Stack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor:   ACTIVE_COLOR,
        tabBarInactiveTintColor: INACTIVE_COLOR,
        tabBarStyle: {
          backgroundColor:  TAB_BG,
          borderTopWidth:   0,
          height:           70,
          paddingBottom:    12,
          paddingTop:       10,
          elevation:        20,
          shadowColor:      '#000',
          shadowOpacity:    0.4,
          shadowRadius:     20,
        },
        tabBarLabelStyle: {
          fontSize:   10,
          fontWeight: '600',
          marginTop:  2,
        },
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStack}
        options={{
          title: 'Search',
          tabBarIcon: ({ focused }) => <TabIcon icon="🔍" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="RidersTab"
        component={RidersStack}
        options={{
          title: 'Riders',
          tabBarIcon: ({ focused }) => <TabIcon icon="🛵" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="OrdersTab"
        getComponent={() => require('../screens/OrderHistoryScreen').default}
        options={{
          title: 'My Orders',
          tabBarIcon: ({ focused }) => <TabIcon icon="📦" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        getComponent={() => require('../screens/ProfileScreen').default}
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => <TabIcon icon="👤" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Root.Navigator screenOptions={{ headerShown: false }}>
        <Root.Screen name="Main" component={MainTabs} />
        <Root.Screen name="OrderTracking" getComponent={() => require('../screens/OrderTrackingScreen').default} />
        <Root.Screen name="ErrandTrack" getComponent={() => require('../screens/ErrandTrackScreen').default} />
      </Root.Navigator>
    </NavigationContainer>
  );
}
