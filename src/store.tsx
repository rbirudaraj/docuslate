import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, ApiRequestError } from "./api";
import type { AuthConfig, Envelope, User } from "./types";

interface StoreValue {
  user: User | null;
  config: AuthConfig | null;
  authReady: boolean;
  envelopes: Envelope[];
  envelopesLoading: boolean;
  completeAuth: (user: User, config: AuthConfig) => void;
  signOut: () => Promise<void>;
  refreshEnvelopes: () => Promise<void>;
  upsertEnvelope: (envelope: Envelope) => void;
  removeEnvelope: (id: string) => void;
  getEnvelope: (id: string) => Promise<Envelope>;
}

const StoreContext = createContext<StoreValue | null>(null);

function placeEnvelope(list: Envelope[], envelope: Envelope): Envelope[] {
  const index = list.findIndex((item) => item.id === envelope.id);
  if (index === -1) return [envelope, ...list];
  const next = [...list];
  next[index] = envelope;
  return next;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [envelopes, setEnvelopes] = useState<Envelope[]>([]);
  const [envelopesLoading, setEnvelopesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api.me();
        if (cancelled) return;
        setUser(response.user);
        setConfig(response.config);
      } catch {
        if (cancelled) return;
        setUser(null);
        setConfig(null);
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshEnvelopes = useCallback(async () => {
    if (!user) return;
    setEnvelopesLoading(true);
    try {
      const response = await api.listEnvelopes();
      setEnvelopes(response.envelopes);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setUser(null);
        setConfig(null);
        setEnvelopes([]);
      }
      throw error;
    } finally {
      setEnvelopesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setEnvelopes([]);
      setEnvelopesLoading(false);
      return;
    }
    let cancelled = false;
    setEnvelopesLoading(true);
    api
      .listEnvelopes()
      .then((response) => {
        if (!cancelled) setEnvelopes(response.envelopes);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          setUser(null);
          setConfig(null);
          setEnvelopes([]);
        }
      })
      .finally(() => {
        if (!cancelled) setEnvelopesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const completeAuth = useCallback((nextUser: User, nextConfig: AuthConfig) => {
    setUser(nextUser);
    setConfig(nextConfig);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear the local session view even if the server call fails.
    }
    setUser(null);
    setConfig(null);
    setEnvelopes([]);
  }, []);

  const upsertEnvelope = useCallback((envelope: Envelope) => {
    setEnvelopes((current) => placeEnvelope(current, envelope));
  }, []);

  const removeEnvelope = useCallback((id: string) => {
    setEnvelopes((current) => current.filter((item) => item.id !== id));
  }, []);

  const getEnvelope = useCallback(async (id: string) => {
    const response = await api.getEnvelope(id);
    setEnvelopes((current) => placeEnvelope(current, response.envelope));
    return response.envelope;
  }, []);

  const value = useMemo(
    () => ({
      user,
      config,
      authReady,
      envelopes,
      envelopesLoading,
      completeAuth,
      signOut,
      refreshEnvelopes,
      upsertEnvelope,
      removeEnvelope,
      getEnvelope,
    }),
    [
      user,
      config,
      authReady,
      envelopes,
      envelopesLoading,
      completeAuth,
      signOut,
      refreshEnvelopes,
      upsertEnvelope,
      removeEnvelope,
      getEnvelope,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore(): StoreValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useAppStore must be used inside StoreProvider");
  return context;
}
