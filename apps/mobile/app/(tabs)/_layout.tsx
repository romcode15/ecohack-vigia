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
      // Alto suficiente para ícono y texto: con menos, la web recorta la parte baja de letras como la "p".
      minHeight: 64,
      paddingTop: 6,
      paddingBottom: 6,
    },
    tabBarItemStyle: { minHeight: 52 },
    tabBarLabelStyle: { fontSize: 11, lineHeight: 16, fontWeight: '700', paddingBottom: 2 },
  }}>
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
