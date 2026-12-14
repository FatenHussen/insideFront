import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Session } from '@/domain/types';

interface SessionState {
  session: Session | null;
  set(session: Session): void;
  clear(): void;
}

/** sessionStorage, not localStorage: a team session should die with the tab. */
export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      session: null,
      set: (session) => set({ session }),
      clear: () => set({ session: null }),
    }),
    { name: 'inside.session', storage: createJSONStorage(() => sessionStorage) },
  ),
);

export const useCurrentUser = () => useSession((s) => s.session?.user);
