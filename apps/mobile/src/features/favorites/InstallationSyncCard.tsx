import { Body, Button, Card, Disclosure, FieldError, Label, SwitchRow, Tag } from '../../components/ui';
import { useVigia } from '../../state/AppProvider';
import { View } from 'react-native';
import { useAppearance } from '../../state/AppearanceProvider';

export function InstallationSyncCard() {
  useAppearance();
  const app = useVigia(), sync = app.installationSync;
  const labels = { loading: 'LEYENDO PREFERENCIAS', local: 'SOLO EN ESTE DISPOSITIVO',
    syncing: 'CAMBIOS PENDIENTES', synced: 'ZONAS SINCRONIZADAS', error: 'SIN CONFIRMACIÓN DEL SERVIDOR', paused: 'SINCRONIZACIÓN EN PAUSA' };
  const busy = sync.status === 'loading' || sync.status === 'syncing';
  const update = (changes: Partial<typeof sync.preferences>) => sync.setPreferences(changes);
  return <Card>
    <Label>Compartir mis zonas con Vigía</Label>
    <Body>Es opcional. Se compartirán hasta tres zonas aproximadas. Los nombres que les pongas seguirán solo en este dispositivo.</Body>
    <View accessibilityLiveRegion="polite"><Tag text={labels[sync.status]} /></View>
    {sync.revocationPending ? <Body>El borrado está pendiente. La vinculación no se considera eliminada hasta que el servidor lo confirme.</Body> : null}
    {sync.status === 'paused' ? <Body>El servidor puede conservar la última configuración confirmada. Selecciona Servidor Vigía para sincronizar los cambios.</Body> : null}
    <FieldError message={sync.error} />
    {!sync.enabled && !sync.revocationPending ? <Button label="Autorizar y compartir mis zonas"
      disabled={busy || !sync.canConnect}
      onPress={sync.connect} /> : <>
      <Button label={sync.revocationPending ? 'Reintentar borrado de la vinculación' : 'Sincronizar mis zonas ahora'}
        variant="secondary" disabled={busy} onPress={sync.retry} />
      {!sync.revocationPending ? <Button label="Dejar de compartir mis zonas" variant="secondary" danger
        disabled={busy} onPress={sync.disconnect} /> : null}
    </>}
    <Body muted>La vinculación permite ver avisos de tus zonas mientras Vigía esté abierta. Las favoritas se conservan al desvincular. No se sigue tu ubicación.</Body>
    <Disclosure title="Preferencias de avisos">
      <Body>Se aplican a la bandeja y a los avisos internos con Vigía abierta. No se envían notificaciones con la app cerrada.</Body>
      <SwitchRow label="Incluir mis zonas en los avisos" value={sync.preferences.enabled}
        onValueChange={enabled => update({ enabled })} />
      <SwitchRow label="Incluir avisos preventivos de 24 horas" value={sync.preferences.preventive_24h}
        onValueChange={preventive_24h => update({ preventive_24h, ...(!preventive_24h ? { yellow_24h: false } : {}) })} />
      {sync.preferences.preventive_24h ? <SwitchRow label="Incluir nivel intermedio en los avisos de 24 horas"
        value={sync.preferences.yellow_24h} onValueChange={yellow_24h => update({ yellow_24h })} /> : null}
      <SwitchRow label="Recibir actualizaciones de los avisos" value={sync.preferences.updates}
        onValueChange={updates => update({ updates })} />
      <Body muted>Con los avisos activados se incluirán los prioritarios de 6 horas. Puedes dejar solo estos desactivando los preventivos de 24 horas.</Body>
    </Disclosure>
  </Card>;
}
