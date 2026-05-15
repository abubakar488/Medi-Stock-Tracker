import React from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen            from '../screens/HomeScreen';
import SearchResultsScreen   from '../screens/SearchResultsScreen';
import OrderScreen           from '../screens/OrderScreen';
import OrderTrackingScreen   from '../screens/OrderTrackingScreen';
import OrderHistoryScreen    from '../screens/OrderHistoryScreen';
import ProfileScreen         from '../screens/ProfileScreen';
import IndependentRidersScreen from '../screens/IndependentRidersScreen';
import RequestErrandScreen from '../screens/RequestErrandScreen';
import ErrandTrackScreen from '../screens/ErrandTrackScreen';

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
      <Stack.Screen name="Home"          component={HomeScreen} />
      <Stack.Screen name="SearchResults" component={SearchResultsScreen} />
      <Stack.Screen name="Order"         component={OrderScreen} />
      <Stack.Screen name="NearbyRiders"  component={IndependentRidersScreen} />
    </Stack.Navigator>
  );
}

function RidersStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="RiderList" component={IndependentRidersScreen} />
      <Stack.Screen name="RequestErrand" component={RequestErrandScreen} />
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
        component={OrderHistoryScreen}
        options={{
          title: 'My Orders',
          tabBarIcon: ({ focused }) => <TabIcon icon="📦" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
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
        <Root.Screen name="OrderTracking" component={OrderTrackingScreen} />
        <Root.Screen name="ErrandTrack" component={ErrandTrackScreen} />
      </Root.Navigator>
    </NavigationContainer>
  );
}
