// ─────────────────────────────────────────────────────────────────────────────
// An invitation that came by link, kept until the server has judged it
//
// Added 22 Dec 2026. An organisation's administrator sends somebody a private
// link, and it works only for a member. Whoever taps it may first have to sign
// in, or to register: several screens and a one-time code, read in another app
// while the phone may close this one. Nothing remembered where they were going,
// so they arrived on the home tab with no invitation in sight.
//
// The code is a secret, but not from the owner of the phone: it is in the chat
// they tapped it in. It makes one ordinary member, once, within a week.
// ─────────────────────────────────────────────────────────────────────────────

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** One tap on a link. The same link tapped again is a new one, so that it opens again. */
export interface KeptInvitation {
  readonly code: string;
  /** Milliseconds since 1970. */
  readonly keptAt: number;
}

interface KeptInvitationState {
  invitation: KeptInvitation | null;
  keep: (code: string) => void;
  /** Forgets this one, and not another that was tapped since. Without one, whichever there is. */
  forget: (invitation?: KeptInvitation) => void;
  /** Reads what an earlier run of the app kept. */
  restore: () => Promise<void>;
}

const KEY = 'diaspora.keptInvitation';

/** As long as a link lasts. The server says whether one still works; this only ends the asking. */
const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;

function isKeptInvitation(value: unknown): value is KeptInvitation {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.code === 'string' && record.code !== '' && typeof record.keptAt === 'number';
}

async function store(invitation: KeptInvitation | null): Promise<void> {
  try {
    if (invitation) await AsyncStorage.setItem(KEY, JSON.stringify(invitation));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // What is in memory is enough, unless the app is closed first.
  }
}

async function readStored(): Promise<KeptInvitation | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    return isKeptInvitation(stored) && Date.now() - stored.keptAt < KEPT_FOR_MS ? stored : null;
  } catch {
    return null;
  }
}

export const useKeptInvitation = create<KeptInvitationState>((set, get) => ({
  invitation: null,

  keep: (code) => {
    const invitation = { code, keptAt: Date.now() };
    set({ invitation });
    void store(invitation);
  },

  forget: (invitation) => {
    if (invitation && get().invitation !== invitation) return;
    set({ invitation: null });
    void store(null);
  },

  restore: async () => {
    const stored = await readStored();
    // The link that started the app is kept before this has read anything, and is the newer one.
    if (stored && !get().invitation) set({ invitation: stored });
  },
}));
