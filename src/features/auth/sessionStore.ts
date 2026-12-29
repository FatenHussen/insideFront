import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AccessGrant, Capabilities, StaffProfile } from '@/domain/types';
import { queryClient } from '@/app/queryClient';

/** Why the last session ended, shown once on the login page. */
export type EndReason = 'expired' | 'unauthenticated';

interface SessionState {
  /** Sanctum access token (ability "staff"). The only thing persisted, in sessionStorage. */
  token: string | null;
  expiresAt: string | null;
  /** Loaded from GET /auth/me and GET /dashboard/capabilities; memory only. */
  staff: StaffProfile | null;
  capabilities: Capabilities | null;
  ended: EndReason | null;
  signIn(grant: AccessGrant): void;
  load(staff: StaffProfile, capabilities: Capabilities): void;
  /** The API rejected the token (401): forget it; the route guard then sends the user to /login. */
  end(code?: string): void;
  /** Sign-out: forget the token and everything loaded with it. */
  clear(): void;
}

const signedOut = { token: null, expiresAt: null, staff: null, capabilities: null } as const;

/** sessionStorage, not localStorage: a team session should die with the tab. */
export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      ...signedOut,
      ended: null,
      signIn: (grant) => {
        queryClient.clear();
        set({ token: grant.token, expiresAt: grant.expiresAt, staff: grant.staff, capabilities: null, ended: null });
      },
      load: (staff, capabilities) => set({ staff, capabilities }),
      end: (code) => {
        queryClient.clear();
        set({ ...signedOut, ended: code === 'TOKEN_EXPIRED' ? 'expired' : 'unauthenticated' });
      },
      clear: () => {
        queryClient.clear();
        set({ ...signedOut, ended: null });
      },
    }),
    {
      name: 'inside.session',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ token: s.token, expiresAt: s.expiresAt }),
      // A token already past its expires_at is not worth a round trip.
      onRehydrateStorage: () => (state) => {
        if (state?.token && state.expiresAt && Date.parse(state.expiresAt) <= Date.now()) state.end('TOKEN_EXPIRED');
      },
    },
  ),
);

export const useCurrentUser = () => useSession((s) => s.staff);

/** Stable fallback so a missing permissions list does not allocate a new array on every snapshot. */
const NO_PERMISSIONS: string[] = [];

/** The signed-in staff member's permissions, from GET /dashboard/capabilities. */
export const usePermissions = () => useSession((s) => s.capabilities?.permissions ?? s.staff?.permissions ?? NO_PERMISSIONS);
