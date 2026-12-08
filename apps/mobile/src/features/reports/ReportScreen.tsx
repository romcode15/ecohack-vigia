import { useState } from 'react';
import { TextInput } from 'react-native';
import { Body, Button, Card, Label, Screen, Segmented, Tag, s } from '../../components/ui';
import { useVigia } from '../../state/AppProvider';

export default function ReportScreen() {
  const { selected } = useVigia();
  const [category, setCategory] = useState('flood');
  const [description, setDescription] = useState('');
  return <Screen eyebrow="GESTIÓN · EVIDENCIA CIUDADANA" title="Contar lo que ves."
    description="Un reporte describe un hecho y se muestra separado del índice preventivo.">
    <Card><Tag text="FORMULARIO DE PRÁCTICA · NO SE ENVÍA" />
      <Label>Zona elegida en el mapa</Label><Body>{selected?.properties.label || 'Selecciona una zona en Mapa.'}</Body>
      <Label>Situación</Label><Segmented value={category} onChange={setCategory} options={[
        { value: 'flood', label: 'Inundación' }, { value: 'landslide', label: 'Derrumbe' }, { value: 'road', label: 'Vía / puente' },
      ]} />
      <Label>Descripción</Label>
      <TextInput style={[s.input, { minHeight: 110, textAlignVertical: 'top' }]} multiline maxLength={500}
        accessibilityLabel="Descripción de práctica" placeholder="Describe la situación sin datos personales."
        value={description} onChangeText={setDescription} />
      <Button label="Envío pendiente de conectar" disabled />
      <Body muted>Este borrador permanece solo en esta pantalla. Aún no hay carga de fotos, almacenamiento de reportes ni revisión humana conectada.</Body>
    </Card>
    <Body muted>Vigía no es un canal de atención de emergencias. Si hay personas en peligro inmediato, comunícate con el ECU 911.</Body>
  </Screen>;
}
