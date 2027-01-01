
interface Envelope {
  t: "data";
  seq: number;
  iv: string;
  body: string;
}

type Dir = "c2s" | "s2c";

const enc = new TextEncoder();
const dec = new TextDecoder();

/**
 * Convert Uint8Array into a safe ArrayBuffer.
 * Fixes TypeScript BufferSource compatibility errors.
 */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

/**
 * Encode binary data to Base64.
 */
const b64 = (input: ArrayBuffer | Uint8Array): string => {
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : input;

  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
};

/**
 * Decode Base64 into Uint8Array.
 */
const unb64 = (value: string): Uint8Array => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
};

/**
 * Generate secure random nonce.
 */
export const nonce = (): string => {
  return b64(crypto.getRandomValues(new Uint8Array(16)));
};

/**
 * Derive AES-256-GCM key using HKDF.
 */
export async function deriveKey(
  token: string,
  clientNonce: string,
  serverNonce: string
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(enc.encode(token)),
    "HKDF",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(
        enc.encode(`${clientNonce}.${serverNonce}`)
      ),
      info: toArrayBuffer(enc.encode("adw-v1")),
    },
    base,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt message using AES-256-GCM.
 */
export async function seal(
  key: CryptoKey,
  dir: Dir,
  seq: number,
  msg: unknown
): Promise<string> {
  if (!Number.isSafeInteger(seq) || seq < 0) {
    throw new Error("Invalid message sequence");
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const additionalData = enc.encode(`${dir}:${seq}`);

  const plaintext = enc.encode(JSON.stringify(msg));

  const body = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(additionalData),
    },
    key,
    toArrayBuffer(plaintext)
  );

  const envelope: Envelope = {
    t: "data",
    seq,
    iv: b64(iv),
    body: b64(body),
  };

  return JSON.stringify(envelope);
}

/**
 * Decrypt and verify encrypted message.
 */
export async function open<T>(
  key: CryptoKey,
  dir: Dir,
  expected: number,
  envelope: Envelope
): Promise<T> {
  if (
    !envelope ||
    envelope.t !== "data" ||
    envelope.seq !== expected ||
    !Number.isSafeInteger(envelope.seq) ||
    envelope.seq < 0 ||
    typeof envelope.iv !== "string" ||
    typeof envelope.body !== "string"
  ) {
    throw new Error("Invalid message envelope");
  }

  const iv = unb64(envelope.iv);
  const encryptedBody = unb64(envelope.body);

  if (iv.byteLength !== 12 || encryptedBody.byteLength < 16) {
    throw new Error("Invalid encrypted message data");
  }

  const additionalData = enc.encode(
    `${dir}:${envelope.seq}`
  );

  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(additionalData),
    },
    key,
    toArrayBuffer(encryptedBody)
  );

  return JSON.parse(dec.decode(plain)) as T;
}
