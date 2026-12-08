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
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.ink,
    tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line },
    tabBarLabelStyle: { fontSize: 10, fontWeight: '700' } }}>
    {tabs.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title,
      tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 24, lineHeight: 28 }}>{tab.icon}</Text> }} />)}
  </Tabs>;
}
