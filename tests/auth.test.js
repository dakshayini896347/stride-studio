import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');
const AUTH_CONTEXT_PATH = path.join(PROJECT_ROOT, 'src/features/auth/AuthContext.jsx');
const RESET_PAGE_PATH = path.join(PROJECT_ROOT, 'src/features/auth/ResetPasswordPage.jsx');

function createHarnessGlobals(initialUrl) {
  let currentUrl = new URL(initialUrl);
  const replacedUrls = [];

  const history = {
    state: null,
    replaceState(_state, _title, nextUrl) {
      currentUrl = new URL(String(nextUrl), currentUrl.origin);
      replacedUrls.push(currentUrl.toString());
    },
  };

  const windowObj = {
    history,
    location: {
      get href() {
        return currentUrl.toString();
      },
      set href(val) {
        currentUrl = new URL(String(val));
      },
      get origin() {
        return currentUrl.origin;
      },
      get pathname() {
        return currentUrl.pathname;
      },
      get search() {
        return currentUrl.search;
      },
      get hash() {
        return currentUrl.hash;
      },
      set hash(val) {
        currentUrl.hash = val ? (String(val).startsWith('#') ? String(val) : `#${val}`) : '';
      },
    },
  };

  return {
    windowObj,
    replacedUrls,
    getHref: () => currentUrl.toString(),
  };
}

function createMockSupabase({
  initialSession = null,
  initializeFn,
  verifyOtpFn,
  exchangeCodeFn,
  signInFn,
  signUpFn,
  resetPasswordFn,
  updateUserFn,
  profileByUserId = {},
} = {}) {
  const calls = {
    initialize: 0,
    verifyOtp: [],
    exchangeCodeForSession: [],
    getSession: 0,
    signInWithPassword: [],
    signUp: [],
    resetPasswordForEmail: [],
    updateUser: [],
    signOut: 0,
  };

  let currentSession = initialSession;
  let authListener = null;

  const client = {
    auth: {
      async initialize() {
        calls.initialize += 1;
        if (initializeFn) {
          const res = await initializeFn({
            setSession(next) {
              currentSession = next;
            },
          });
          return res ?? { error: null };
        }
        return { error: null };
      },
      onAuthStateChange(cb) {
        authListener = cb;
        return {
          data: {
            subscription: {
              unsubscribe() {
                if (authListener === cb) authListener = null;
              },
            },
          },
        };
      },
      async getSession() {
        calls.getSession += 1;
        return { data: { session: currentSession }, error: null };
      },
      async verifyOtp(params) {
        calls.verifyOtp.push(params);
        if (verifyOtpFn) {
          const res = await verifyOtpFn(params);
          if (res?.data?.session) {
            currentSession = res.data.session;
          }
          return res;
        }
        return { data: { user: null, session: null }, error: { message: 'Invalid token' } };
      },
      async exchangeCodeForSession(code) {
        calls.exchangeCodeForSession.push(code);
        if (exchangeCodeFn) {
          const res = await exchangeCodeFn(code);
          if (res?.data?.session) {
            currentSession = res.data.session;
          }
          return res;
        }
        return {
          data: { user: null, session: null },
          error: { message: 'PKCE code verifier missing' },
        };
      },
      async signInWithPassword(creds) {
        calls.signInWithPassword.push(creds);
        if (signInFn) {
          const res = await signInFn(creds);
          if (res?.data?.session) currentSession = res.data.session;
          return res;
        }
        return { data: { user: null, session: null }, error: { message: 'Invalid login' } };
      },
      async signUp(args) {
        calls.signUp.push(args);
        if (signUpFn) return signUpFn(args);
        return { data: { user: { id: 'cust-1' }, session: null }, error: null };
      },
      async resetPasswordForEmail(email, opts) {
        calls.resetPasswordForEmail.push({ email, opts });
        if (resetPasswordFn) return resetPasswordFn(email, opts);
        return { error: null };
      },
      async updateUser(attrs) {
        calls.updateUser.push(attrs);
        if (updateUserFn) return updateUserFn(attrs);
        return { data: { user: currentSession?.user ?? null }, error: null };
      },
      async signOut() {
        calls.signOut += 1;
        currentSession = null;
        if (authListener) {
          authListener('SIGNED_OUT', null);
        }
        return { error: null };
      },
    },
    from(table) {
      assert.equal(table, 'profiles');
      let filterId = null;
      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          if (col === 'id') filterId = val;
          return builder;
        },
        async maybeSingle() {
          const row = filterId ? profileByUserId[filterId] ?? null : null;
          return { data: row, error: null };
        },
      };
      return builder;
    },
    emitAuthEvent(event, session) {
      currentSession = session;
      if (authListener) authListener(event, session);
    },
  };

  return { client, calls };
}

async function compileAndLoadAuthContext({ windowObj, supabaseMock, strictMode = false }) {
  const harnessId = `auth_ctx_${Math.random().toString(36).slice(2)}`;

  // Light hook & effect simulator so AuthProvider can execute real React hooks in Node.
  const hookStates = [];
  let effectRecords = [];
  let ctxValue = null;
  let componentFn = null;

  globalThis[harnessId] = {
    windowObj,
    supabaseMock,
    react: {
      createElement(type, props, ...children) {
        if (typeof type === 'object' && type?.__isContextProvider) {
          ctxValue = props.value;
          return { type, props, children };
        }
        return { type, props, children };
      },
      createContext(defaultValue) {
        const ctx = {
          _currentValue: defaultValue,
          Provider: { __isContextProvider: true },
        };
        ctx.Provider._ctx = ctx;
        return ctx;
      },
      useContext() {
        return ctxValue;
      },
      useState(initial) {
        const idx = currentHookIdx++;
        if (!(idx in hookStates)) {
          hookStates[idx] = typeof initial === 'function' ? initial() : initial;
        }
        const setState = (updater) => {
          hookStates[idx] =
            typeof updater === 'function' ? updater(hookStates[idx]) : updater;
        };
        return [hookStates[idx], setState];
      },
      useCallback(fn) {
        return fn;
      },
      useEffect(fn, deps) {
        effectRecords.push({ fn, deps });
      },
    },
  };

  let currentHookIdx = 0;

  const plugin = {
    name: 'mock-auth-deps',
    setup(build) {
      build.onResolve({ filter: /^(react|.*\/lib\/supabase\/client|.*\/lib\/supabase\/errors)$/ }, (args) => ({
        path: args.path,
        namespace: 'mock-ns',
      }));

      build.onLoad({ filter: /.*/, namespace: 'mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const h = globalThis[${JSON.stringify(harnessId)}].react;
              export const createContext = h.createContext;
              export const useCallback = h.useCallback;
              export const useContext = h.useContext;
              export const useEffect = h.useEffect;
              export const useState = h.useState;
              export default h;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('/client') || args.path.endsWith('supabase/client')) {
          return {
            contents: `
              export const isSupabaseConfigured = true;
              export const supabase = globalThis[${JSON.stringify(harnessId)}].supabaseMock;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('/errors') || args.path.endsWith('supabase/errors')) {
          return {
            contents: `
              export function normalizeSupabaseError(err, fallback) {
                return (err && err.message) ? err.message : fallback;
              }
            `,
            loader: 'js',
          };
        }
        return null;
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [AUTH_CONTEXT_PATH],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    jsx: 'transform',
    banner: {
      js: `const React = globalThis[${JSON.stringify(harnessId)}].react;`,
    },
    plugins: [plugin],
    external: [],
  });

  const previousWindow = globalThis.window;
  globalThis.window = windowObj;

  try {
    const codeUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`;
    const mod = await import(codeUrl);
    componentFn = mod.AuthProvider;

    function renderPass() {
      currentHookIdx = 0;
      effectRecords = [];
      componentFn({ children: null });
    }

    renderPass();

    if (strictMode) {
      // Pass 1 mount -> cleanup -> Pass 2 remount (mirrors React 19 <StrictMode>).
      const cleanups = effectRecords.map((rec) => rec.fn()).filter((fn) => typeof fn === 'function');
      cleanups.forEach((cleanup) => cleanup());
      renderPass();
      effectRecords.forEach((rec) => rec.fn());
    } else {
      effectRecords.forEach((rec) => rec.fn());
    }

    // Flush async microtasks / timers cleanly so initSession finishes.
    for (let i = 0; i < 8; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    renderPass();
    return {
      getState: () => {
        renderPass();
        return ctxValue;
      },
      rerender: renderPass,
    };
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

async function renderResetPasswordHtml(authState) {
  const harnessId = `reset_page_${Math.random().toString(36).slice(2)}`;
  globalThis[harnessId] = { authState, react: React };

  const plugin = {
    name: 'mock-reset-deps',
    setup(build) {
      build.onResolve(
        { filter: /^(react|\.\/AuthContext|react-router-dom|lucide-react)$/ },
        (args) => ({
          path: args.path,
          namespace: 'reset-mock-ns',
        })
      );

      build.onLoad({ filter: /.*/, namespace: 'reset-mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export const useState = R.useState;
              export const createElement = R.createElement;
              export default R;
            `,
            loader: 'js',
          };
        }
        if (args.path === './AuthContext') {
          return {
            contents: `
              export function useAuth() {
                return globalThis[${JSON.stringify(harnessId)}].authState;
              }
            `,
            loader: 'js',
          };
        }
        if (args.path === 'react-router-dom') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export function Link({ to, children, ...rest }) {
                return R.createElement('a', { href: to, ...rest }, children);
              }
              export function useNavigate() {
                return () => {};
              }
            `,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              const Icon = () => R.createElement('svg', null);
              export const AlertCircle = Icon;
              export const ArrowLeft = Icon;
              export const KeyRound = Icon;
              export const Loader2 = Icon;
            `,
            loader: 'js',
          };
        }
        return null;
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [RESET_PAGE_PATH],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'transform',
    banner: {
      js: `const React = globalThis[${JSON.stringify(harnessId)}].react;`,
    },
    plugins: [plugin],
  });

  const codeUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`;
  const mod = await import(codeUrl);
  const html = renderToStaticMarkup(React.createElement(mod.ResetPasswordPage));
  delete globalThis[harnessId];
  return html;
}

test('staff token_hash invitation callback verifies once under StrictMode and routes to /staff/login', async () => {
  const { windowObj, replacedUrls, getHref } = createHarnessGlobals(
    'http://localhost:5173/reset-password?token_hash=invite_tok_123&type=invite'
  );
  const { client, calls } = createMockSupabase({
    profileByUserId: {
      'staff-1': {
        id: 'staff-1',
        email: 'manager@stridestudio.in',
        full_name: 'Aarav Mehta',
        role: 'manager',
        is_active: true,
      },
    },
    verifyOtpFn: async ({ token_hash, type }) => ({
      data: {
        user: { id: 'staff-1', email: 'manager@stridestudio.in' },
        session: { access_token: 'jwt-staff', user: { id: 'staff-1', email: 'manager@stridestudio.in' } },
      },
      error: token_hash === 'invite_tok_123' && type === 'invite' ? null : { message: 'Bad OTP' },
    }),
  });

  const mounted = await compileAndLoadAuthContext({
    windowObj,
    supabaseMock: client,
    strictMode: true,
  });

  const state = mounted.getState();
  assert.equal(calls.verifyOtp.length, 1);
  assert.deepEqual(calls.verifyOtp[0], { token_hash: 'invite_tok_123', type: 'invite' });
  assert.equal(state.loading, false);
  assert.equal(state.isPasswordRecovery, true);
  assert.equal(state.authCallbackType, 'invite');
  assert.equal(state.callbackError, null);
  assert.equal(state.isStaff, true);
  assert.equal(getHref(), 'http://localhost:5173/reset-password');
  assert.ok(replacedUrls.length >= 1);

  const returnPath = await state.updatePassword('StrongPass#2026');
  assert.equal(returnPath, '/staff/login');
  assert.equal(calls.updateUser.length, 1);
  assert.equal(calls.signOut, 1);
});

test('implicit invitation redirect (#access_token=...&type=invite) preserves invite setup flow even after hash cleanup', async () => {
  const { windowObj } = createHarnessGlobals(
    'http://localhost:5173/reset-password#access_token=abc&refresh_token=def&expires_in=3600&token_type=bearer&type=invite'
  );
  const { client } = createMockSupabase({
    profileByUserId: {
      'inv-2': {
        id: 'inv-2',
        email: 'inventory@stridestudio.in',
        role: 'inventory_staff',
        is_active: true,
      },
    },
    initializeFn: async ({ setSession }) => {
      // Simulate GoTrueClient._getSessionFromURL consuming the hash fragment and saving session.
      windowObj.location.hash = '';
      setSession({
        access_token: 'abc',
        user: { id: 'inv-2', email: 'inventory@stridestudio.in' },
      });
      return { error: null };
    },
  });

  const mounted = await compileAndLoadAuthContext({
    windowObj,
    supabaseMock: client,
    strictMode: true,
  });

  const state = mounted.getState();
  assert.equal(state.loading, false);
  assert.equal(state.isPasswordRecovery, true);
  assert.equal(state.authCallbackType, 'invite');
  assert.equal(state.callbackError, null);
  assert.equal(state.isStaff, true);

  const returnPath = await state.updatePassword('InventoryPass#2026');
  assert.equal(returnPath, '/staff/login');
});

test('expired invitation URL error surfaces clear error and blocks stale unrelated session', async () => {
  const { windowObj } = createHarnessGlobals(
    'http://localhost:5173/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&type=invite'
  );
  const { client } = createMockSupabase({
    // Simulate a previous session remaining in storage when an expired invite link is opened.
    initialSession: {
      access_token: 'admin-jwt',
      user: { id: 'admin-1', email: 'admin@stridestudio.in' },
    },
    profileByUserId: {
      'admin-1': { id: 'admin-1', email: 'admin@stridestudio.in', role: 'admin', is_active: true },
    },
    initializeFn: async () => ({
      error: { name: 'AuthImplicitGrantRedirectError', message: 'Email link is invalid or has expired' },
    }),
  });

  const mounted = await compileAndLoadAuthContext({ windowObj, supabaseMock: client });
  const state = mounted.getState();

  assert.equal(state.loading, false);
  assert.equal(state.session, null);
  assert.equal(state.isPasswordRecovery, false);
  assert.match(state.callbackError || '', /invalid, expired, or was already used/i);
});

test('invalid token_hash and PKCE code links surface clear errors without crashing', async () => {
  const badOtpWindow = createHarnessGlobals(
    'http://localhost:5173/reset-password?token_hash=bad_tok&type=invite'
  );
  const badOtpMock = createMockSupabase({
    verifyOtpFn: async () => ({
      data: { user: null, session: null },
      error: { name: 'AuthApiError', code: 'otp_expired', message: 'Token has expired or is invalid' },
    }),
  });
  const badOtpMounted = await compileAndLoadAuthContext({
    windowObj: badOtpWindow.windowObj,
    supabaseMock: badOtpMock.client,
  });
  const badOtpState = badOtpMounted.getState();
  assert.equal(badOtpState.session, null);
  assert.match(badOtpState.callbackError || '', /invalid, expired, or was already used/i);

  const pkceWindow = createHarnessGlobals('http://localhost:5173/reset-password?code=pkce_123&type=recovery');
  const pkceMock = createMockSupabase({
    exchangeCodeFn: async () => ({
      data: { user: null, session: null },
      error: { name: 'AuthPKCEGrantCodeExchangeError', message: 'both auth code and code verifier should be non-empty' },
    }),
  });
  const pkceMounted = await compileAndLoadAuthContext({
    windowObj: pkceWindow.windowObj,
    supabaseMock: pkceMock.client,
  });
  const pkceState = pkceMounted.getState();
  assert.equal(pkceMock.calls.exchangeCodeForSession.length, 1);
  assert.equal(pkceState.session, null);
  assert.match(pkceState.callbackError || '', /same browser/i);
});

test('existing customer signup/confirmation, customer login, admin login, and password reset stay intact', async () => {
  // 1. Customer signup confirmation (?type=signup) must NOT trigger isPasswordRecovery.
  const signupWindow = createHarnessGlobals(
    'http://localhost:5173/account/login#access_token=cust_tok&refresh_token=r1&expires_in=3600&token_type=bearer&type=signup'
  );
  const { client, calls } = createMockSupabase({
    profileByUserId: {
      'cust-1': { id: 'cust-1', email: 'buyer@example.com', role: 'customer', is_active: true },
      'admin-1': { id: 'admin-1', email: 'admin@stridestudio.in', role: 'admin', is_active: true },
      'inactive-1': { id: 'inactive-1', email: 'disabled@stridestudio.in', role: 'order_staff', is_active: false },
    },
    initializeFn: async ({ setSession }) => {
      setSession({
        access_token: 'cust_tok',
        user: { id: 'cust-1', email: 'buyer@example.com' },
      });
      return { error: null };
    },
    signInFn: async ({ email }) => {
      if (email === 'admin@stridestudio.in') {
        return {
          data: {
            user: { id: 'admin-1', email },
            session: { access_token: 'admin-jwt', user: { id: 'admin-1', email } },
          },
          error: null,
        };
      }
      if (email === 'disabled@stridestudio.in') {
        return {
          data: {
            user: { id: 'inactive-1', email },
            session: { access_token: 'bad-jwt', user: { id: 'inactive-1', email } },
          },
          error: null,
        };
      }
      return {
        data: {
          user: { id: 'cust-1', email },
          session: { access_token: 'cust-jwt', user: { id: 'cust-1', email } },
        },
        error: null,
      };
    },
  });

  const mounted = await compileAndLoadAuthContext({ windowObj: signupWindow.windowObj, supabaseMock: client });
  const initialState = mounted.getState();
  assert.equal(initialState.isPasswordRecovery, false);
  assert.equal(initialState.isAuthenticated, true);
  assert.equal(initialState.isAdmin, false);

  // Customer password update returns /account/login.
  assert.equal(await initialState.updatePassword('CustomerPass#2026'), '/account/login');

  // Admin signIn succeeds with requireInternal/requireAdmin, rejects customer with requireInternal.
  await assert.rejects(
    () => initialState.signIn('buyer@example.com', 'pass1234', { requireInternal: true }),
    /internal store staff or administrator privileges are required/i
  );
  await assert.rejects(
    () => initialState.signIn('disabled@stridestudio.in', 'pass1234', { requireStaff: true }),
    /inactive/i
  );

  const adminProfile = await mounted.getState().signIn('admin@stridestudio.in', 'AdminPass#2026', {
    requireAdmin: true,
    requireInternal: true,
  });
  assert.equal(adminProfile.role, 'admin');

  // Customer signUp passes emailRedirectTo /account/login & password reset passes /reset-password.
  const prevWin = globalThis.window;
  globalThis.window = signupWindow.windowObj;
  try {
    await mounted.getState().signUpCustomer({
      email: 'newbuyer@example.com',
      password: 'Password#1',
      fullName: 'Rohan Nair',
    });
    assert.equal(calls.signUp[0].options.emailRedirectTo, 'http://localhost:5173/account/login');

    await mounted.getState().requestPasswordReset('buyer@example.com');
    assert.equal(calls.resetPasswordForEmail[0].opts.redirectTo, 'http://localhost:5173/reset-password');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('ResetPasswordPage renders invite onboarding, recovery errors, and staff/customer/admin login links', async () => {
  const inviteFormHtml = await renderResetPasswordHtml({
    session: { access_token: 'jwt', user: { id: 'staff-1' } },
    profile: { id: 'staff-1', role: 'order_staff', is_active: true },
    loading: false,
    isConfigured: true,
    authCallbackType: 'invite',
    callbackError: null,
    authError: null,
    updatePassword: async () => '/staff/login',
    signOut: async () => {},
  });
  assert.match(inviteFormHtml, /Set Staff Password/);
  assert.match(inviteFormHtml, /Activate Account &amp; Save Password/);

  const expiredHtml = await renderResetPasswordHtml({
    session: null,
    profile: null,
    loading: false,
    isConfigured: true,
    authCallbackType: 'invite',
    callbackError: 'This staff invitation link is invalid, expired, or was already used.',
    authError: null,
    updatePassword: async () => '/staff/login',
    signOut: async () => {},
  });
  assert.match(expiredHtml, /invalid, expired, or was already used/);
  assert.match(expiredHtml, /href="\/staff\/login"/);
  assert.match(expiredHtml, /href="\/account\/login"/);
  assert.match(expiredHtml, /href="\/admin\/login"/);

  const recoveryHtml = await renderResetPasswordHtml({
    session: { access_token: 'jwt', user: { id: 'cust-1' } },
    profile: { id: 'cust-1', role: 'customer', is_active: true },
    loading: false,
    isConfigured: true,
    authCallbackType: 'recovery',
    callbackError: null,
    authError: null,
    updatePassword: async () => '/account/login',
    signOut: async () => {},
  });
  assert.match(recoveryHtml, /Set New Password/);
  assert.match(recoveryHtml, /Update Password/);
});
