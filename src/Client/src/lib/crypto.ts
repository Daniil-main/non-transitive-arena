export type VerifyHmacResult =
  | { status: 'verified'; computedHex: string }
  | { status: 'mismatch'; computedHex: string }
  | { status: 'unavailable' };

function toUtf8Buffer(value: string): Uint8Array {
  const encoded = new TextEncoder().encode(value);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const view = new Uint8Array(buffer);
  view.set(encoded);
  return view;
}

function bytesToLowerHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies the server commitment locally using the browser's Web Crypto API.
 * Matches server protocol strictly:
 *  - key: 64-char lowercase hex string encoded as UTF-8 bytes
 *  - message: exact computer move name encoded as UTF-8 bytes
 */
export async function verifyHmacSha256(
  secretKeyUtf8Hex: string,
  message: string,
  expectedHmacHex: string,
): Promise<VerifyHmacResult> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    return { status: 'unavailable' };
  }

  const keyBytes = toUtf8Buffer(secretKeyUtf8Hex);
  const messageBytes = toUtf8Buffer(message);

  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign'],
  );

  const signature = await globalThis.crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    messageBytes as BufferSource,
  );

  const computedHex = bytesToLowerHex(signature);
  const expectedNormalized = expectedHmacHex.trim().toLowerCase();

  return constantTimeEqual(computedHex, expectedNormalized)
    ? { status: 'verified', computedHex }
    : { status: 'mismatch', computedHex };
}

export function createClientId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
