import { useStore } from 'zustand';
import { sessionStore, type SessionState } from '@framescale/photo-backend';

export function useSession<T>(selector: (state: SessionState) => T): T {
  return useStore(sessionStore, selector);
}
