import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { isAssignableStaffRole, isInternalRole } from '../staff/staffPermissions';

const AuthContext = createContext(null);

const EMAIL_OTP_TYPES = new Set([
  'invite',
  'recovery',
  'magiclink',
  'email',
  'signup',
  'email_change',
]);

const CALLBACK_PARAM_KEYS = [
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'token_hash',
  'code',
  'type',
  'error',
  'error_code',
  'error_description',
];

function emptyParsedCallback() {
  return {
    pathname: '',
    type: '',
    accessToken: '',
    refreshToken: '',
    tokenHash: '',
    code: '',
    error: '',
    errorCode: '',
    errorDescription: '',
    hasCallbackParams: false,
    isInviteOrRecovery: false,
  };
}

function parseAuthCallback(urlString) {
  if (!urlString) return emptyParsedCallback();
  try {
    const parsed = new URL(urlString, 'http://localhost');
    const params = {};
    if (parsed.hash && parsed.hash.startsWith('#')) {
      try {
        const hashParams = new URLSearchParams(parsed.hash.slice(1));
        hashParams.forEach((value, key) => {
          params[key] = value;
        });
      } catch {
        // Ignore non-query hash fragments.
      }
    }
    parsed.searchParams.forEach((value, key) => {
      params[key] = value;
    });

    const type = String(params.type || '').trim().toLowerCase();
    const accessToken = params.access_token || '';
    const refreshToken = params.refresh_token || '';
    const tokenHash = params.token_hash || '';
    const code = params.code || '';
    const error = params.error || '';
    const errorCode = params.error_code || '';
    const errorDescription = params.error_description || '';

    const hasCallbackParams = Boolean(
      accessToken || tokenHash || code || error || errorCode || errorDescription
    );

    return {
      pathname: parsed.pathname || '',
      type,
      accessToken,
      refreshToken,
      tokenHash,
      code,
      error,
      errorCode,
      errorDescription,
      hasCallbackParams,
      isInviteOrRecovery: type === 'invite' || type === 'recovery',
    };
  } catch {
    return emptyParsedCallback();
  }
}

function getCallbackCacheKey(parsed) {
  if (!parsed || (!parsed.hasCallbackParams && !parsed.type)) return '';
  return [
    parsed.pathname,
    parsed.type,
    parsed.tokenHash,
    parsed.code,
    parsed.accessToken ? 'implicit' : '',
    parsed.errorCode,
    parsed.error,
    parsed.errorDescription,
  ].join('|');
}

function stripCallbackParamsFromUrl() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    let changed = false;

    for (const key of CALLBACK_PARAM_KEYS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }

    if (url.hash && url.hash.startsWith('#')) {
      const hashParams = new URLSearchParams(url.hash.slice(1));
      let hashChanged = false;
      for (const key of CALLBACK_PARAM_KEYS) {
        if (hashParams.has(key)) {
          hashParams.delete(key);
          hashChanged = true;
        }
      }
      if (hashChanged) {
        const remainingHash = hashParams.toString();
        url.hash = remainingHash ? `#${remainingHash}` : '';
        changed = true;
      }
    }

    if (changed) {
      window.history.replaceState(window.history.state, '', url.toString());
    }
  } catch {
    // Ignore history cleanup errors in constrained environments.
  }
}

function formatAuthCallbackError({
  error = '',
  errorCode = '',
  errorDescription = '',
  type = '',
  isPkceCode = false,
} = {}) {
  const normalizedCode = String(errorCode || '').trim().toLowerCase();
  const rawDescription = String(errorDescription || '').replaceAll('+', ' ').trim();
  const combined = `${error} ${normalizedCode} ${rawDescription}`.toLowerCase();
  const isInvite = String(type || '').trim().toLowerCase() === 'invite';

  if (combined.includes('ban') || combined.includes('disabled') || combined.includes('inactive')) {
    return 'This account has been deactivated. Contact your STRIDE STUDIO administrator.';
  }

  if (isPkceCode && (combined.includes('verifier') || combined.includes('pkce') || combined.includes('implicit'))) {
    return 'This verification link could not be completed in this browser session. Request a new recovery email and open it in the same browser.';
  }

  if (
    normalizedCode === 'otp_expired' ||
    combined.includes('expired') ||
    combined.includes('already') ||
    combined.includes('invalid') ||
    String(error || '').toLowerCase() === 'access_denied'
  ) {
    if (isInvite) {
      return 'This staff invitation link is invalid, expired, or was already used. Ask an administrator to send a new password reset email from Staff Management, or request one from Staff Sign In.';
    }
    return 'This password recovery link is invalid or has expired. Request a new recovery email from the Sign In page.';
  }

  return normalizeSupabaseError(
    { message: rawDescription },
    isInvite
      ? 'Unable to verify your staff invitation link. Request a new password setup email from your administrator.'
      : 'Unable to verify this recovery link. Request a new recovery email from the Sign In page.'
  );
}

let initialPendingCallback =
  typeof window !== 'undefined' ? parseAuthCallback(window.location.href) : null;
const processedCallbacks = new Map();

function getActiveCallbackCandidate() {
  const currentHref = typeof window !== 'undefined' ? window.location.href : '';
  const currentParsed = parseAuthCallback(currentHref);

  if (currentParsed.hasCallbackParams || currentParsed.type) {
    return currentParsed;
  }

  if (
    initialPendingCallback &&
    initialPendingCallback.hasCallbackParams &&
    currentParsed.pathname === initialPendingCallback.pathname
  ) {
    return initialPendingCallback;
  }

  if (initialPendingCallback && currentParsed.pathname !== initialPendingCallback.pathname) {
    initialPendingCallback = null;
  }

  return currentParsed;
}

async function resolveAuthCallback(parsed) {
  const key = getCallbackCacheKey(parsed);
  if (key && processedCallbacks.has(key)) {
    return processedCallbacks.get(key);
  }

  const run = (async () => {
    let initResult = null;
    if (typeof supabase.auth.initialize === 'function') {
      initResult = await supabase.auth.initialize();
    }

    if (parsed.error || parsed.errorCode || parsed.errorDescription) {
      const callbackError = formatAuthCallbackError({
        error: parsed.error,
        errorCode: parsed.errorCode,
        errorDescription: parsed.errorDescription,
        type: parsed.type,
      });
      stripCallbackParamsFromUrl();
      return {
        session: null,
        callbackType: parsed.type || null,
        callbackError,
        isInviteOrRecovery: parsed.isInviteOrRecovery,
      };
    }

    if (parsed.tokenHash) {
      const otpType = EMAIL_OTP_TYPES.has(parsed.type) ? parsed.type : 'invite';
      const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: parsed.tokenHash,
        type: otpType,
      });
      stripCallbackParamsFromUrl();

      if (otpErr) {
        return {
          session: null,
          callbackType: otpType,
          callbackError: formatAuthCallbackError({
            error: otpErr.name,
            errorCode: otpErr.code,
            errorDescription: otpErr.message,
            type: otpType,
          }),
          isInviteOrRecovery: otpType === 'invite' || otpType === 'recovery',
        };
      }

      return {
        session: otpData?.session ?? null,
        callbackType: otpType,
        callbackError: null,
        isInviteOrRecovery: otpType === 'invite' || otpType === 'recovery',
      };
    }

    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    let currentSession = sessionData?.session ?? null;

    if (parsed.code && !currentSession) {
      if (initResult?.error) {
        stripCallbackParamsFromUrl();
        return {
          session: null,
          callbackType: parsed.type || null,
          callbackError: formatAuthCallbackError({
            error: initResult.error.name,
            errorCode: initResult.error.code,
            errorDescription: initResult.error.message,
            type: parsed.type,
            isPkceCode: true,
          }),
          isInviteOrRecovery: parsed.isInviteOrRecovery,
        };
      }

      const { data: pkceData, error: pkceErr } = await supabase.auth.exchangeCodeForSession(
        parsed.code
      );
      stripCallbackParamsFromUrl();
      if (pkceErr) {
        return {
          session: null,
          callbackType: parsed.type || null,
          callbackError: formatAuthCallbackError({
            error: pkceErr.name,
            errorCode: pkceErr.code,
            errorDescription: pkceErr.message,
            type: parsed.type,
            isPkceCode: true,
          }),
          isInviteOrRecovery: parsed.isInviteOrRecovery,
        };
      }
      currentSession = pkceData?.session ?? null;
    }

    if (initResult?.error && parsed.hasCallbackParams) {
      stripCallbackParamsFromUrl();
      return {
        session: null,
        callbackType: parsed.type || null,
        callbackError: formatAuthCallbackError({
          error: initResult.error.name,
          errorCode: initResult.error.code,
          errorDescription: initResult.error.message,
          type: parsed.type,
        }),
        isInviteOrRecovery: parsed.isInviteOrRecovery,
      };
    }

    if (sessionErr) {
      return {
        session: null,
        callbackType: parsed.type || null,
        callbackError: normalizeSupabaseError(sessionErr, 'Session restoration failed.'),
        isInviteOrRecovery: parsed.isInviteOrRecovery,
      };
    }

    if (parsed.hasCallbackParams) {
      stripCallbackParamsFromUrl();
    }

    return {
      session: currentSession,
      callbackType: parsed.type || null,
      callbackError: null,
      isInviteOrRecovery: parsed.isInviteOrRecovery,
    };
  })();

  if (key) {
    processedCallbacks.set(key, run);
  }

  return run;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authCallbackType, setAuthCallbackType] = useState(null);
  const [callbackError, setCallbackError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadUserProfile = useCallback(async (user) => {
    if (!user || !supabase) {
      setProfile(null);
      setAuthError(null);
      return null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, phone, role, is_active, updated_at')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      setProfile(null);
      setAuthError(normalizeSupabaseError(error, 'Unable to load account profile.'));
      return null;
    }

    if (!data) {
      setProfile(null);
      setAuthError('Profile record not found for this account.');
      return null;
    }

    if (!data.is_active) {
      setProfile(data);
      setAuthError('This account has been deactivated. Contact store support.');
      return null;
    }

    setProfile(data);
    setAuthError(null);
    return data;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    const candidate = getActiveCallbackCandidate();

    if (
      candidate.isInviteOrRecovery &&
      !candidate.error &&
      !candidate.errorCode &&
      !candidate.errorDescription
    ) {
      setIsPasswordRecovery(true);
      setAuthCallbackType(candidate.type);
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setAuthCallbackType((prev) => prev || 'recovery');
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setAuthCallbackType(null);
      }

      setSession(nextSession);
      if (nextSession?.user) {
        loadUserProfile(nextSession.user);
      } else {
        setProfile(null);
        setAuthError(null);
      }
    });

    async function initSession() {
      setLoading(true);
      try {
        const result = await resolveAuthCallback(candidate);
        if (!active) return;

        if (result.callbackType) {
          setAuthCallbackType(result.callbackType);
        }

        if (result.callbackError) {
          setCallbackError(result.callbackError);
          setAuthError(result.callbackError);
          setIsPasswordRecovery(false);
          setSession(null);
          setProfile(null);
          return;
        }

        setCallbackError(null);
        const currentSession = result.session ?? null;

        if (currentSession && result.isInviteOrRecovery) {
          setIsPasswordRecovery(true);
        }

        setSession(currentSession);
        if (currentSession?.user) {
          await loadUserProfile(currentSession.user);
        } else {
          setProfile(null);
          setAuthError(null);
        }
      } catch (err) {
        if (!active) return;
        const message = normalizeSupabaseError(err, 'Session restoration failed.');
        setCallbackError(message);
        setAuthError(message);
        setIsPasswordRecovery(false);
        setSession(null);
        setProfile(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    initSession();

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadUserProfile]);

  const signIn = useCallback(
    async (
      email,
      password,
      { requireAdmin = false, requireStaff = false, requireInternal = false } = {}
    ) => {
      if (!supabase) {
        throw new Error('Supabase client is not configured.');
      }
      initialPendingCallback = null;
      setAuthError(null);
      setCallbackError(null);
      setAuthCallbackType(null);
      setIsPasswordRecovery(false);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        throw new Error(error.message || 'Invalid email or password.');
      }
      const verifiedProfile = await loadUserProfile(data.user);
      if (!verifiedProfile) {
        await supabase.auth.signOut();
        throw new Error('This account is inactive or missing an active profile.');
      }
      if (requireAdmin && verifiedProfile.role !== 'admin') {
        throw new Error('Access denied: administrator privileges are required.');
      }
      if (requireStaff && !isAssignableStaffRole(verifiedProfile.role)) {
        await supabase.auth.signOut();
        throw new Error('Access denied: active staff account privileges are required.');
      }
      if (requireInternal && !isInternalRole(verifiedProfile.role)) {
        await supabase.auth.signOut();
        throw new Error('Access denied: internal store staff or administrator privileges are required.');
      }
      return verifiedProfile;
    },
    [loadUserProfile]
  );

  const signUpCustomer = useCallback(async ({ email, password, fullName }) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/account/login`,
        data: {
          full_name: cleanName,
        },
      },
    });
    if (error) {
      throw new Error(error.message || 'Unable to create customer account.');
    }
    return data;
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      throw new Error('Enter your email address.');
    }
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) {
      throw new Error(error.message || 'Unable to send password recovery email.');
    }
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }
    let returnTo = '/account/login';
    if (profile?.role === 'admin') {
      returnTo = '/admin/login';
    } else if (isAssignableStaffRole(profile?.role)) {
      returnTo = '/staff/login';
    } else if (authCallbackType === 'invite') {
      returnTo = '/staff/login';
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(error.message || 'Unable to update password.');
    }
    initialPendingCallback = null;
    setIsPasswordRecovery(false);
    setAuthCallbackType(null);
    setCallbackError(null);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setAuthError(null);
    return returnTo;
  }, [profile, authCallbackType]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    initialPendingCallback = null;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setIsPasswordRecovery(false);
    setAuthCallbackType(null);
    setCallbackError(null);
    setAuthError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      return loadUserProfile(session.user);
    }
    return null;
  }, [session, loadUserProfile]);

  const isAdmin = Boolean(session?.user && profile?.role === 'admin' && profile?.is_active);
  const isStaff = Boolean(
    session?.user && isAssignableStaffRole(profile?.role) && profile?.is_active
  );
  const isInternalUser = Boolean(session?.user && isInternalRole(profile?.role) && profile?.is_active);
  const isAuthenticated = Boolean(session?.user && profile?.is_active);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        role: profile?.role ?? null,
        isAdmin,
        isStaff,
        isInternalUser,
        isAuthenticated,
        isPasswordRecovery,
        authCallbackType,
        callbackError,
        loading,
        authError,
        isConfigured: isSupabaseConfigured,
        signIn,
        signUpCustomer,
        requestPasswordReset,
        updatePassword,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
