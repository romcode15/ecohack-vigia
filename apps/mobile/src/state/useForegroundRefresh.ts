import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Poll only while the app is active and refresh immediately after resuming. */
export function useForegroundRefresh(refresh: () => void, enabled: boolean) {
  const callback = useRef(refresh);
  callback.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let active = AppState.currentState == null || AppState.currentState === 'active';
    const timer = setInterval(() => { if (active) callback.current(); }, 60_000);
    const subscription = AppState.addEventListener('change', state => {
      const resumed = !active && state === 'active';
      active = state === 'active';
      if (resumed) callback.current();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [enabled]);
}
