const DECIMAL_INR_RE = /^\d+(\.\d{1,2})?$/;

export function inrToPaise(amountInr: number | string): number {
  if (typeof amountInr === 'number') {
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      throw new Error('Amount must be a positive finite INR value.');
    }
    const paise = Math.round((amountInr + Number.EPSILON) * 100);
    if (paise < 100) {
      throw new Error('Razorpay requires a minimum order amount of INR 1.00 (100 paise).');
    }
    return paise;
  }

  const trimmed = String(amountInr ?? '').trim();
  if (!DECIMAL_INR_RE.test(trimmed)) {
    throw new Error('Amount must be a valid positive INR decimal with up to 2 decimal places.');
  }

  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = `${fracPart}00`.slice(0, 2);
  const paise = Number(wholePart) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(paise) || paise < 100) {
    throw new Error('Razorpay requires a minimum order amount of INR 1.00 (100 paise).');
  }
  return paise;
}

export function paiseToInr(paise: number | string): number {
  const num = Number(paise);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Paise amount must be a non-negative finite number.');
  }
  return Math.round(num) / 100;
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigins = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('Origin') || '';

  let allowOrigin = '*';
  if (configuredOrigins.length > 0) {
    allowOrigin = configuredOrigins.includes(requestOrigin)
      ? requestOrigin
      : configuredOrigins[0];
  } else if (requestOrigin) {
    allowOrigin = requestOrigin;
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  status: number,
  payload: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export async function computeHmacSha256Hex(
  secret: string,
  payload: string | Uint8Array
): Promise<string> {
  if (!secret) {
    throw new Error('HMAC secret is required.');
  }
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(secret);
  const msgBytes = typeof payload === 'string' ? encoder.encode(payload) : payload;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, msgBytes);
  const bytes = new Uint8Array(signatureBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  const a = String(expectedHex || '').trim().toLowerCase();
  const b = String(actualHex || '').trim().toLowerCase();
  if (!a || !b || a.length !== b.length || !/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function timingSafeEqualText(expectedText: string, actualText: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(String(expectedText || ''));
  const b = encoder.encode(String(actualText || ''));
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyRazorpayCheckoutSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret,
}: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): Promise<boolean> {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(
    keySecret,
    `${razorpayOrderId.trim()}|${razorpayPaymentId.trim()}`
  );
  return timingSafeEqualHex(expected, razorpaySignature);
}

export async function verifyRazorpayWebhookSignature({
  rawBody,
  signatureHeader,
  webhookSecret,
}: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
}): Promise<boolean> {
  if (!rawBody || !signatureHeader || !webhookSecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(webhookSecret, rawBody);
  return timingSafeEqualHex(expected, signatureHeader);
}

export function getRazorpayTestCredentials(): {
  keyId: string;
  keySecret: string;
  error?: string;
} {
  const keyId = (Deno.env.get('RAZORPAY_KEY_ID') || '').trim();
  const keySecret = (Deno.env.get('RAZORPAY_KEY_SECRET') || '').trim();

  if (!keyId || !keySecret) {
    return {
      keyId: '',
      keySecret: '',
      error: 'Razorpay Test Mode credentials are not configured on the server.',
    };
  }

  if (!keyId.startsWith('rzp_test_')) {
    return {
      keyId: '',
      keySecret: '',
      error: 'Server is restricted to Razorpay Test Mode (rzp_test_*) credentials only.',
    };
  }

  return { keyId, keySecret };
}

export async function razorpayApiRequest<T = Record<string, unknown>>({
  keyId,
  keySecret,
  path,
  method = 'GET',
  body,
  fetchFn = fetch,
}: {
  keyId: string;
  keySecret: string;
  path: string;
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; status: number; data: T & { error?: { description?: string; reason?: string } } }> {
  const auth = btoa(`${keyId}:${keySecret}`);
  const res = await fetchFn(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  let data = {} as T & { error?: { description?: string; reason?: string } };
  try {
    data = (await res.json()) as T & { error?: { description?: string; reason?: string } };
  } catch {
    // Handle empty or non-JSON gateway response cleanly
  }
  return { ok: res.ok, status: res.status, data };
}
