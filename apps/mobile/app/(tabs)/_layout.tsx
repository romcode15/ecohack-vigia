import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors } from '../../src/theme';

const tabs = [
  { name: 'index', title: 'Mapa', icon: '◈' },
  { name: 'alerts', title: 'Avisos', icon: '◎' },
  { name: 'report', title: 'Reportar', icon: '＋' },
  { name: 'assistant', title: 'Consultar', icon: '≋' },
  { name: 'favorites', title: 'Favoritas', icon: '☆' },
];

export default function TabLayout() {
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: colors.ink,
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
