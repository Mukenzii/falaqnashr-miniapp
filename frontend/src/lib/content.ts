import { unzipSync } from 'fflate';
import { api, ApiError } from './api';
import { deviceId, deviceKeyPair, registerDevice } from './device';
import type { BookFormat, Localized } from './types';

export interface DeliveryChapter {
  order: number;
  title: Localized;
  url: string;
  wrappedKey: string;
  iv: string;
  mime: string | null;
  durationSeconds: number | null;
}
export interface Delivery {
  algo: string;
  chapters: DeliveryChapter[];
  expiresAt: string;
  urlExpiresIn: number;
}
export interface Progress {
  format: BookFormat;
  position: number;
  percent: number;
  chapterIndex: number | null;
}

/**
 * Content files live in private storage that browsers cannot fetch from
 * directly, so downloads go through a same-origin proxy path: `/r2/<host>/<path>`.
 * Set `VITE_CONTENT_PROXY=` (empty) once the storage bucket allows this origin.
 */
const PROXY = (import.meta.env.VITE_CONTENT_PROXY ?? '/r2').replace(/\/$/, '');

function downloadUrl(signedUrl: string): string {
  if (!PROXY) return signedUrl;
  const u = new URL(signedUrl);
  return `${PROXY}/${u.host}${u.pathname}${u.search}`;
}

let registering: Promise<void> | null = null;
/** One registration at a time; "already exists" means another call got there first. */
function ensureRegistered(): Promise<void> {
  registering ??= registerDevice()
    .catch((err) => {
      if (!(err instanceof ApiError && err.status === 409)) throw err;
    })
    .finally(() => {
      registering = null;
    });
  return registering;
}

const inFlight = new Map<string, Promise<Delivery>>();

/**
 * Asks the server for the book's files, keys wrapped for this device. Calls for
 * the same book and format share one request: the server creates a licence on
 * the first one, and two at once collide.
 */
export function requestDelivery(bookId: string, format: BookFormat): Promise<Delivery> {
  const slot = `${bookId}:${format}`;
  let pending = inFlight.get(slot);
  if (!pending) {
    pending = fetchDelivery(bookId, format).finally(() => inFlight.delete(slot));
    inFlight.set(slot, pending);
  }
  return pending;
}

async function fetchDelivery(bookId: string, format: BookFormat): Promise<Delivery> {
  await deviceKeyPair(); // may switch to a new device id if the key was lost
  const ask = () =>
    api<Delivery>(`/books/${bookId}/content`, {
      method: 'POST',
      body: { deviceId: deviceId(), format },
    });
  try {
    return await ask();
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    // 409: another request was creating the same licence; it exists now.
    if (err.status === 409) return ask();
    // The device may not be registered yet (first open, cleared storage).
    if (err.status === 404 || err.status === 400 || err.status === 403) {
      await ensureRegistered();
      return ask();
    }
    throw err;
  }
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const fromHex = (s: string) => Uint8Array.from(s.match(/.{2}/g) ?? [], (h) => parseInt(h, 16));

/** Downloads one chapter and decrypts it in memory (AES-256-CTR). */
export async function loadChapter(
  chapter: DeliveryChapter,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { privateKey } = await deviceKeyPair();
  const dek = await crypto.subtle
    .decrypt({ name: 'RSA-OAEP' }, privateKey, fromBase64(chapter.wrappedKey))
    .catch(() => {
      throw new Error('This device could not unlock the book. Sign out and sign in again.');
    });
  const key = await crypto.subtle.importKey('raw', dek, 'AES-CTR', false, ['decrypt']);

  const res = await fetch(downloadUrl(chapter.url), { signal });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    if (total) onProgress?.(received / total);
  }
  const cipher = new Uint8Array(received);
  let offset = 0;
  for (const p of parts) {
    cipher.set(p, offset);
    offset += p.length;
  }
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-CTR', counter: fromHex(chapter.iv), length: 128 },
    key,
    cipher,
  );
  return new Blob([plain], { type: chapter.mime ?? 'application/octet-stream' });
}

export async function getProgress(bookId: string, format: BookFormat): Promise<Progress | null> {
  const list = await api<Progress[]>(`/books/${bookId}/progress`).catch(() => []);
  return (Array.isArray(list) ? list : []).find((p) => p.format === format) ?? null;
}

export function saveProgress(
  bookId: string,
  body: { format: BookFormat; position: number; percent: number; chapterIndex?: number },
): Promise<unknown> {
  return api(`/books/${bookId}/progress`, {
    method: 'PUT',
    body: {
      ...body,
      position: Math.max(0, Math.round(body.position)),
      percent: Math.min(100, Math.max(0, body.percent)),
      deviceId: deviceId(),
      clientUpdatedAt: new Date().toISOString(),
    },
  }).catch(() => undefined);
}

// ---------------------------------------------------------------- EPUB

export interface EpubBook {
  /** Sanitized HTML, one entry per spine document. */
  sections: string[];
  /** Releases the image object URLs. */
  dispose: () => void;
}

const ALLOWED = new Set(
  (
    'h1 h2 h3 h4 h5 h6 p br hr em i strong b u s sub sup small blockquote ul ol li img figure ' +
    'figcaption span div section article aside table thead tbody tr td th pre code a dl dt dd'
  ).split(' '),
);
const DROPPED = new Set(['script', 'style', 'link', 'iframe', 'object', 'embed', 'head', 'title', 'meta', 'svg']);

const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);
function resolvePath(base: string, href: string): string {
  const clean = href.split('#')[0];
  return decodeURIComponent(new URL(clean, `http://epub/${base}`).pathname.slice(1));
}

/** Unpacks an EPUB and returns its text as safe HTML (no scripts, styles or links). */
export async function openEpub(blob: Blob): Promise<EpubBook> {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const text = (path: string) => {
    const f = files[path];
    if (!f) throw new Error('The book file is damaged.');
    return new TextDecoder().decode(f);
  };
  const xml = (src: string, type: DOMParserSupportedType) => new DOMParser().parseFromString(src, type);

  const opfPath = xml(text('META-INF/container.xml'), 'application/xml')
    .querySelector('rootfile')
    ?.getAttribute('full-path');
  if (!opfPath) throw new Error('The book file is damaged.');
  const opf = xml(text(opfPath), 'application/xml');
  const manifest = new Map<string, { href: string; type: string }>();
  opf.querySelectorAll('manifest > item').forEach((item) => {
    manifest.set(item.getAttribute('id') ?? '', {
      href: resolvePath(dirOf(opfPath), item.getAttribute('href') ?? ''),
      type: item.getAttribute('media-type') ?? '',
    });
  });
  const typeByPath = new Map([...manifest.values()].map((m) => [m.href, m.type]));

  const urls: string[] = [];
  const imageUrl = (path: string): string | null => {
    const data = files[path];
    if (!data) return null;
    const url = URL.createObjectURL(new Blob([data], { type: typeByPath.get(path) ?? 'image/jpeg' }));
    urls.push(url);
    return url;
  };

  const copy = (node: Node, docPath: string, out: HTMLElement) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        out.append(child.textContent ?? '');
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as Element;
      const tag = el.localName.toLowerCase();
      if (DROPPED.has(tag)) return;
      if (!ALLOWED.has(tag)) {
        copy(el, docPath, out);
        return;
      }
      if (tag === 'img') {
        const src = el.getAttribute('src');
        const url = src ? imageUrl(resolvePath(dirOf(docPath), src)) : null;
        if (!url) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = el.getAttribute('alt') ?? '';
        img.loading = 'lazy';
        out.append(img);
        return;
      }
      // Links become plain text carriers: no navigation out of the reader.
      const safe = document.createElement(tag === 'a' ? 'span' : tag);
      copy(el, docPath, safe);
      out.append(safe);
    });
  };

  const sections: string[] = [];
  opf.querySelectorAll('spine > itemref').forEach((ref) => {
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    if (!item || !files[item.href]) return;
    let doc = xml(text(item.href), 'application/xhtml+xml');
    if (doc.querySelector('parsererror')) doc = xml(text(item.href), 'text/html');
    const body = doc.querySelector('body');
    if (!body) return;
    const holder = document.createElement('div');
    copy(body, item.href, holder);
    if (holder.textContent?.trim() || holder.querySelector('img')) sections.push(holder.innerHTML);
  });
  if (!sections.length) throw new Error('This book has no readable text.');

  return { sections, dispose: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}
