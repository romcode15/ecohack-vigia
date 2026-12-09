import { Redirect } from 'expo-router';
import { useVigia } from '../src/state/AppProvider';
import { InternalSettings } from '../src/features/favorites/FavoritesScreen';

export default function InternalRoute() {
  const app = useVigia();
  return app.channel === 'interno' ? <InternalSettings /> : <Redirect href="/" />;
}
