import type { Envelope } from "../types/system";
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const nonce = () => b64(crypto.getRandomValues(new Uint8Array(16)));

/** Fresh AES-256-GCM key per connection, from the pairing token and both nonces. */
export async function deriveKey(token: string, clientNonce: string, serverNonce: string) {
  const base = await crypto.subtle.importKey("raw", enc.encode(token), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode(`${clientNonce}.${serverNonce}`), info: enc.encode("adw-v1") },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
type Dir = "c2s" | "s2c";
export async function seal(key: CryptoKey, dir: Dir, seq: number, msg: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`${dir}:${seq}`) }, key, enc.encode(JSON.stringify(msg)));
  return JSON.stringify({ t: "data", seq, iv: b64(iv), body: b64(body) } satisfies Envelope);
}
/** Throws on tampering, wrong key, replay, reorder or reflection. */
export async function open<T>(key: CryptoKey, dir: Dir, expected: number, e: Envelope): Promise<T> {
  if (e.t !== "data" || e.seq !== expected) throw new Error("bad sequence");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv), additionalData: enc.encode(`${dir}:${e.seq}`) }, key, unb64(e.body));
  return JSON.parse(dec.decode(plain)) as T;
}
