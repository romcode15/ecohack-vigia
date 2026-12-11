import { useEffect } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useInternalNotices } from '../state/InternalNoticesProvider';
import { announceImportant, Body, Button, Card, SectionTitle, Tag } from './ui';

export function InternalNoticeBanner() {
  const notices = useInternalNotices(), insets = useSafeAreaInsets(), window = useWindowDimensions();
  const n = notices.notice;
  useEffect(() => { if (n) announceImportant(n.title + '. ' + n.text); }, [n?.id]);
  if (!n) return null;
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 68,
    alignItems: 'center', zIndex: 10000 }}>
    <View style={{ maxWidth: 660, width: '100%', maxHeight: Math.max(180, window.height * 0.5) }}>
      <Card style={{ padding: 14 }}>
        <ScrollView style={{ maxHeight: Math.max(110, window.height * 0.3) }}>
          <Tag text={n.source === 'risk' ? 'AVISO DE TUS ZONAS' : 'RESULTADO DE TU REPORTE'} />
          <SectionTitle>{n.title}</SectionTitle><Body>{n.text}</Body>
        </ScrollView>
        {notices.queued > 1 ? <Body muted>{notices.queued - 1} avisos más pendientes de mostrar.</Body> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label={n.source === 'risk' ? 'Ver aviso' : 'Ver mis reportes'} onPress={() => {
            notices.dismiss();
            router.push(n.source === 'risk' ? { pathname: '/alerts', params: { event: n.entity } } : '/my-reports');
          }} />
          <Button label="Cerrar aviso" variant="tertiary" onPress={notices.dismiss} />
        </View>
      </Card>
    </View>
  </View>;
}
