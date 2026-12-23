import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, AuthRequiredError, api, onUnauthorized } from "../api/client";
import type { User, UserUpdate } from "../api/types";
import { errorText } from "./errorText";
import { isNative } from "./native";
import { writeCachedNativeLang } from "./preferences";
import { _registerPatchUser } from "./user";

interface AuthState {
  user: User | null;
  loading: boolean;
  /** With no user: the session could not be read, so nobody knows whether there is one. */
  error: string | null;
  /** The session ended while someone was using it. */
  expired: boolean;
}

/** The account is made; what is left is to sign in. */
export class AccountExists extends Error {}

export interface AuthContextValue extends AuthState {
  reload: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: {
    email: string;
    password: string;
    display_name?: string;
    native_language?: string;
    invite_token?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  patchUser: (patch: UserUpdate) => Promise<User>;
  applyUserResponse: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const signedIn = useRef(false);
  signedIn.current = user !== null;
  // One question at a time about whose session this is. The answer to an older one, from before signing in, would
  // take the person out of the session that they have now.
  const asking = useRef<AbortController | null>(null);

  const fetchMe = useCallback(async () => {
    asking.current?.abort();
    const mine = (asking.current = new AbortController());
    const tooLong = setTimeout(() => mine.abort(), 30_000);
    try {
      const u = await api.getMe(mine.signal);
      setUser(u);
      writeCachedNativeLang(u.native_language);
      setError(null);
      setExpired(false);
    } catch (e) {
      if (asking.current !== mine) return;
      if (e instanceof AuthRequiredError) {
        setUser(null);
        setError(null);
      } else {
        setError(errorText(e));
      }
    } finally {
      clearTimeout(tooLong);
      if (asking.current === mine) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
    return onUnauthorized(() => {
      if (signedIn.current) setExpired(true);
      setUser(null);
    });
  }, [fetchMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      await api.login(email, password);
      await fetchMe();
    },
    [fetchMe],
  );

  const signup = useCallback(
    async (input: {
      email: string;
      password: string;
      display_name?: string;
      native_language?: string;
      invite_token?: string;
    }) => {
      try {
        await api.signup(input);
      } catch (e) {
        // Made by an earlier try whose answer was lost: the login below gets them in.
        if (!(e instanceof ApiError && e.detail === "REGISTER_USER_ALREADY_EXISTS")) throw e;
      }
      // FastAPI-Users doesn't auto-login on register; do an explicit login so
      // the user lands authenticated and we don't have to bounce through /login.
      try {
        await api.login(input.email, input.password);
      } catch {
        throw new AccountExists();
      }
      await fetchMe();
    },
    [fetchMe],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch (e) {
      // On the web only the server can clear the session's cookie: without its answer it is still open. The phone
      // forgets its token whatever happens.
      if (!isNative() && !(e instanceof AuthRequiredError)) throw e;
    }
    setUser(null);
    setExpired(false);
  }, []);

  const applyUserResponse = useCallback((u: User) => {
    setUser(u);
    writeCachedNativeLang(u.native_language);
  }, []);

  const patchUser = useCallback(async (patch: UserUpdate): Promise<User> => {
    const updated = await api.updateMe(patch);
    applyUserResponse(updated);
    return updated;
  }, [applyUserResponse]);

  useEffect(() => {
    _registerPatchUser(patchUser);
  }, [patchUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, error, expired, reload: fetchMe, login, signup, logout, patchUser, applyUserResponse }),
    [user, loading, error, expired, fetchMe, login, signup, logout, patchUser, applyUserResponse],
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error("useAuth must be used within an <AuthProvider>");
  }
  return ctx;
}

/** Sign out and go to the login; `failed` is what to show if it could not be done. */
export function useSignOut() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [failed, setFailed] = useState<string | null>(null);
  const signOut = async () => {
    setFailed(null);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (e) {
      setFailed(errorText(e));
    }
  };
  return { signOut, failed };
}
