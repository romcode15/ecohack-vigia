import { useState } from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, FieldError, Screen } from '../src/components/ui';
import { useVigia } from '../src/state/AppProvider';
import { normalizeApiUrl } from '../src/services/risk-repository';

export default function ManagementRoute() {
  const app = useVigia();
  const [error, setError] = useState<string | null>(null);
  async function open() {
    try { await Linking.openURL(normalizeApiUrl(app.apiUrl) + '/admin'); }
    catch { setError('No se pudo abrir el panel. Revisa la conexión o la configuración del servicio.'); }
  }
  return <Screen eyebrow="PERSONAL AUTORIZADO" title="Gestión de publicaciones.">
    <Body>El panel requiere una cuenta de Administrador o Moderador. La aprobación revisa el contenido, no confirma que el incidente haya ocurrido.</Body>
    <Button label="Abrir panel de moderación" disabled={!app.apiUrl || !!app.configurationError} onPress={open} />
    <FieldError message={error} />
    <Button label="Volver a Mis zonas" variant="tertiary" onPress={() => router.replace('/favorites')} />
  </Screen>;
}
