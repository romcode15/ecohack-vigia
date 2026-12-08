import { useState } from 'react';
import { TextInput } from 'react-native';
import { Body, Button, Card, Label, Screen, Segmented, Tag, s } from '../../components/ui';
import { sendReport } from '../../services/risk-repository';
import type { ReportCategory } from '../../services/risk-repository';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';

type SendState = { status: 'idle' } | { status: 'sending' } | { status: 'sent'; id: string } | { status: 'error'; error: string };

export default function ReportScreen() {
  const app = useVigia();
  const { selected } = app;
  const server = app.dataMode === 'api' ? app.serverUrl ?? app.apiUrl : null;
  const [category, setCategory] = useState<ReportCategory>('flood');
  const [description, setDescription] = useState('');
  const [send, setSend] = useState<SendState>({ status: 'idle' });
  const canSend = !!server && !!selected && !!description.trim() && send.status !== 'sending';

  async function submit() {
    if (!server || !selected || !description.trim()) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    setSend({ status: 'sending' });
    try {
      const result = await sendReport(server, {
        hazard: category, description: description.trim(), cell_id: selected.id,
        reported_at: new Date().toISOString(),
      }, controller.signal);
      setSend({ status: 'sent', id: result.report_id });
      setDescription(''); setCategory('flood');
    } catch (error) {
      setSend({ status: 'error', error: error instanceof Error ? error.message : 'No se pudo enviar el reporte.' });
    } finally { clearTimeout(timeout); }
  }

  return <Screen eyebrow="GESTIÓN · EVIDENCIA CIUDADANA" title="Contar lo que ves."
    description="Un reporte describe un hecho y se muestra separado del índice preventivo.">
    <Card>{server ? <Tag text="SE ENVÍA AL SERVIDOR VIGÍA" /> : <Tag text="FORMULARIO DE PRÁCTICA · NO SE ENVÍA" />}
      <Label>Zona elegida en el mapa</Label><Body>{selected?.properties.label || 'Selecciona una zona en Mapa.'}</Body>
      <Label>Situación</Label><Segmented<ReportCategory> label="Situación" value={category} onChange={setCategory} options={[
        { value: 'flood', label: 'Inundación' }, { value: 'landslide', label: 'Derrumbe' }, { value: 'road', label: 'Vía / puente' },
      ]} />
      <Label>Descripción</Label>
      <TextInput style={[s.input, { minHeight: 110, textAlignVertical: 'top' }]} multiline maxLength={500}
        accessibilityLabel="Descripción del reporte" placeholder="Describe la situación sin datos personales."
        value={description} onChangeText={text => { setDescription(text); if (send.status !== 'sending') setSend({ status: 'idle' }); }} />
      <Button label={!server ? 'Conecta el servidor para enviar' : send.status === 'sending' ? 'Enviando…' : 'Enviar reporte'}
        disabled={!canSend} onPress={submit}
        hint="Envía la categoría, la zona elegida y la descripción al servidor Vigía" />
      {send.status === 'sent' ? <Card style={{ borderColor: colors.ink }}>
        <Tag text="REPORTE RECIBIDO" background={colors.accent} />
        <Body>El servidor recibió tu reporte. Queda pendiente de revisión humana.</Body>
        <Body muted>Código: {send.id}</Body>
      </Card> : null}
      {send.status === 'error' ? <Body>{send.error}</Body> : null}
      <Body muted>{server
        ? 'Se envían la categoría, la zona elegida y la descripción. No se envían fotos, ubicación exacta ni datos personales. Un reporte recibido no confirma el incidente.'
        : 'Con ejemplos incluidos el borrador permanece solo en esta pantalla. Elige Servidor Vigía en Favoritas para enviarlo.'}</Body>
    </Card>
    <Body muted>Vigía no es un canal de atención de emergencias. Si hay personas en peligro inmediato, comunícate con el ECU 911.</Body>
  </Screen>;
}
