import { api } from './api';

const DEVICE_ID_KEY = 'falaq.deviceId';
const KEY_OWNER = 'falaq.keyOwner';
const DB_NAME = 'falaq';
const STORE = 'keys';

/** Stable device identifier for this browser/WebView. */
export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = `tg-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * The device's RSA-OAEP (SHA-256) key pair. The private key is
 * `extractable: false`: it is stored in IndexedDB, but JS cannot read or export
 * it. The server wraps the content key (DEK) with this public key.
 */
export async function deviceKeyPair(): Promise<CryptoKeyPair> {
  const existing = await idb<CryptoKeyPair | undefined>('readonly', (s) => s.get('device'));
  if (existing) return existing;
  // The key for this device id was lost (browser storage cleared). The server
  // still holds the old public key, so start over as a new device.
  if (localStorage.getItem(KEY_OWNER) === deviceId()) localStorage.removeItem(DEVICE_ID_KEY);
  const pair = await crypto.subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    false,
    ['decrypt', 'unwrapKey'],
  );
  await idb('readwrite', (s) => s.put(pair, 'device'));
  localStorage.setItem(KEY_OWNER, deviceId());
  return pair;
}

async function publicKeyPem(): Promise<string> {
  const { publicKey } = await deviceKeyPair();
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey));
  const b64 = btoa(String.fromCharCode(...spki));
  return `-----BEGIN PUBLIC KEY-----\n${b64.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----`;
}

/** After sign-in: registers the device with the `TELEGRAM` platform. */
export async function registerDevice(): Promise<void> {
  await api('/devices', {
    method: 'POST',
    body: {
      deviceId: deviceId(),
      platform: 'TELEGRAM',
      model: 'Telegram Mini App',
      publicKey: await publicKeyPem(),
    },
  });
}
