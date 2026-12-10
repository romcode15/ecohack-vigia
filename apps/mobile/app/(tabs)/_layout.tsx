import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors } from '../../src/theme';

const tabs = [
  { name: 'index', title: 'Inicio', icon: '◈' },
  { name: 'report', title: 'Reportar', icon: '＋' },
  { name: 'favorites', title: 'Mis zonas', icon: '☆' },
];

export default function TabLayout() {
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: colors.brand,
    tabBarInactiveTintColor: colors.muted,
    tabBarAllowFontScaling: true,
    tabBarStyle: {
      backgroundColor: colors.paper,
      borderTopColor: colors.line,
      minHeight: 58,
      paddingTop: 4,
      paddingBottom: 4,
    },
    tabBarItemStyle: { minHeight: 48 },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
  }}>
    <Tabs.Screen name="alerts" options={{ href: null }} />
    <Tabs.Screen name="assistant" options={{ href: null }} />
    {tabs.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{
      title: tab.title,
      tabBarAccessibilityLabel: tab.title + ', pestaña',
      tabBarIcon: ({ color }) => (
        <Text accessible={false} importantForAccessibility="no" accessibilityElementsHidden
          style={{ color, fontSize: 22, lineHeight: 26 }}>{tab.icon}</Text>
      ),
    }} />)}
  </Tabs>;
}
