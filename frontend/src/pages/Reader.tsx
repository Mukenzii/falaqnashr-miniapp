import { useAuth } from '../auth/AuthContext';
import { GuestPrompt } from '../auth/LoginGate';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { State } from '../components/BookCard';
import { getProgress, loadChapter, openEpub, requestDelivery, saveProgress } from '../lib/content';
import type { EpubBook } from '../lib/content';

type Loaded = { kind: 'epub'; book: EpubBook } | { kind: 'pdf'; data: ArrayBuffer };
const FONT_KEY = 'falaq.reader.font';

function ReaderInner() {
  const { id = '' } = useParams();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [fraction, setFraction] = useState(0);
  const [percent, setPercent] = useState(0);
  const [font, setFont] = useState(() => Number(localStorage.getItem(FONT_KEY)) || 18);
  const startPercent = useRef(0);
  const restored = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    let book: EpubBook | null = null;
    (async () => {
      const [delivery, progress] = await Promise.all([
        requestDelivery(id, 'EBOOK'),
        getProgress(id, 'EBOOK'),
      ]);
      startPercent.current = Number(progress?.percent) || 0;
      const chapter = delivery.chapters[0];
      if (!chapter) throw new Error('This book has no e-book file yet.');
      const blob = await loadChapter(chapter, setFraction, abort.signal);
      if (abort.signal.aborted) return;
      if (chapter.mime === 'application/pdf') {
        setLoaded({ kind: 'pdf', data: await blob.arrayBuffer() });
      } else {
        book = await openEpub(blob);
        setLoaded({ kind: 'epub', book });
      }
    })().catch((err) => {
      if (!abort.signal.aborted) setError(err);
    });
    return () => {
      abort.abort();
      book?.dispose();
    };
  }, [id]);

  // Restore the last position once the content has a height, then track scrolling.
  useEffect(() => {
    if (!loaded) return;
    let timer = 0;
    const max = () => document.documentElement.scrollHeight - window.innerHeight;
    const restore = window.setTimeout(
      () => {
        if (startPercent.current > 0 && max() > 0) window.scrollTo(0, (max() * startPercent.current) / 100);
        restored.current = true;
      },
      loaded.kind === 'pdf' ? 600 : 50,
    );
    const onScroll = () => {
      if (!restored.current) return;
      const p = max() > 0 ? Math.min(100, (window.scrollY / max()) * 100) : 100;
      setPercent(p);
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => void saveProgress(id, { format: 'EBOOK', position: p * 100, percent: p }),
        1500,
      );
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(restore);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [loaded, id]);

  const resize = (delta: number) => {
    const next = Math.min(28, Math.max(14, font + delta));
    setFont(next);
    localStorage.setItem(FONT_KEY, String(next));
  };

  if (error) return <State error={error} />;
  if (!loaded) {
    return (
      <p className="state" role="status">
        Opening the book… {fraction > 0 ? `${Math.round(fraction * 100)}%` : ''}
      </p>
    );
  }

  return (
    <>
      <div className="reader-bar">
        <span className="muted">{Math.round(percent)}% read</span>
        {loaded.kind === 'epub' && (
          <span className="reader-font">
            <button className="chip" onClick={() => resize(-2)} aria-label="Smaller text">
              A−
            </button>
            <button className="chip" onClick={() => resize(2)} aria-label="Larger text">
              A+
            </button>
          </span>
        )}
      </div>
      {loaded.kind === 'epub' ? (
        <article className="reader" style={{ fontSize: font }}>
          {loaded.book.sections.map((html, i) => (
            // The HTML is rebuilt from an allow-list of tags in `openEpub`.
            <section key={i} dangerouslySetInnerHTML={{ __html: html }} />
          ))}
        </article>
      ) : (
        <PdfPages data={loaded.data} />
      )}
    </>
  );
}

/** Renders PDF pages to canvases, each one only when it scrolls near the screen. */
function PdfPages({ data }: { data: ArrayBuffer }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<unknown>(null);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    let cancelled = false;
    let observer: IntersectionObserver | null = null;
    let destroy: (() => void) | null = null;

    (async () => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).href;
      const task = pdfjs.getDocument({ data: data.slice(0) });
      destroy = () => void task.destroy();
      const pdf = await task.promise;
      if (cancelled) return;

      const first = await pdf.getPage(1);
      const base = first.getViewport({ scale: 1 });
      const ratio = base.height / base.width;
      const rendered = new Set<number>();

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const n = Number((entry.target as HTMLElement).dataset.page);
            if (!entry.isIntersecting || rendered.has(n)) continue;
            rendered.add(n);
            void (async () => {
              const page = await pdf.getPage(n);
              const width = root.clientWidth;
              const dpr = Math.min(window.devicePixelRatio || 1, 2);
              const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * dpr });
              const canvas = document.createElement('canvas');
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              await page.render({ canvas, viewport }).promise;
              if (!cancelled) entry.target.replaceChildren(canvas);
            })().catch(() => rendered.delete(n));
          }
        },
        { rootMargin: '800px 0px' },
      );
      for (let n = 1; n <= pdf.numPages; n++) {
        const slot = document.createElement('div');
        slot.className = 'pdf-page';
        slot.dataset.page = String(n);
        slot.style.aspectRatio = `1 / ${ratio}`;
        root.append(slot);
        observer.observe(slot);
      }
    })().catch((err) => {
      if (!cancelled) setFailed(err);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      destroy?.();
      root.replaceChildren();
    };
  }, [data]);

  if (failed) return <State error={failed} />;
  return <div className="pdf" ref={host} />;
}

/** Guests see the same log-in prompt the mobile app shows. */
export function Reader() {
  const { status } = useAuth();
  return status === 'guest' ? <GuestPrompt /> : <ReaderInner />;
}
