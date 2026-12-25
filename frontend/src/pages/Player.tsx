import { useAuth } from '../auth/AuthContext';
import { GuestPrompt } from '../auth/LoginGate';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Cover, State } from '../components/BookCard';
import { api } from '../lib/api';
import { getProgress, loadChapter, requestDelivery, saveProgress } from '../lib/content';
import type { Delivery } from '../lib/content';
import { authorsLine, duration, tx } from '../lib/format';
import type { Book } from '../lib/types';

const SPEEDS = [1, 1.25, 1.5, 2];

function PlayerInner() {
  const { id = '' } = useParams();
  const audio = useRef<HTMLAudioElement>(null);
  const resumeAt = useRef(0);
  const autoplay = useRef(false);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [index, setIndex] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [fraction, setFraction] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<unknown>(null);

  const book = useQuery({ queryKey: ['book', id], queryFn: () => api<Book>(`/books/${id}`) });

  // The chapter list and the last listening position.
  useEffect(() => {
    let cancelled = false;
    Promise.all([requestDelivery(id, 'AUDIO'), getProgress(id, 'AUDIO')])
      .then(([d, progress]) => {
        if (cancelled) return;
        if (!d.chapters.length) throw new Error('This book has no audio yet.');
        const start = Math.min(progress?.chapterIndex ?? 0, d.chapters.length - 1);
        resumeAt.current = progress && (progress.chapterIndex ?? 0) === start ? progress.position : 0;
        setIndex(start);
        setDelivery(d);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Download and decrypt the current chapter.
  useEffect(() => {
    const chapter = delivery?.chapters[index];
    if (!chapter) return;
    const abort = new AbortController();
    let url: string | null = null;
    setSrc(null);
    setFraction(0);
    loadChapter(chapter, setFraction, abort.signal)
      .then((blob) => {
        if (abort.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch((err) => !abort.signal.aborted && setError(err));
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [delivery, index]);

  const report = useCallback(() => {
    const el = audio.current;
    const count = delivery?.chapters.length ?? 0;
    if (!el || !count || !Number.isFinite(el.duration) || el.duration <= 0) return;
    void saveProgress(id, {
      format: 'AUDIO',
      position: el.currentTime,
      percent: ((index + el.currentTime / el.duration) / count) * 100,
      chapterIndex: index,
    });
  }, [delivery, id, index]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (audio.current && !audio.current.paused) report();
    }, 15000);
    return () => {
      window.clearInterval(timer);
      report();
    };
  }, [report]);

  if (error) return <State error={error} />;
  if (!delivery) return <State loading />;

  const chapters = delivery.chapters;
  const name = (i: number) => tx(chapters[i].title) || `Chapter ${i + 1}`;
  const go = (i: number) => {
    if (i < 0 || i >= chapters.length || i === index) return;
    resumeAt.current = 0;
    autoplay.current = true;
    setIndex(i);
  };

  return (
    <>
      {book.data && (
        <div className="book-head">
          <Cover book={book.data} />
          <div>
            <h1>{tx(book.data.title)}</h1>
            <p className="muted">{authorsLine(book.data)}</p>
            <p className="muted">
              {name(index)} · {index + 1} of {chapters.length}
            </p>
          </div>
        </div>
      )}

      {src ? (
        <audio
          ref={audio}
          className="player-audio"
          src={src}
          controls
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            el.playbackRate = speed;
            if (resumeAt.current > 0 && resumeAt.current < el.duration - 2) el.currentTime = resumeAt.current;
            resumeAt.current = 0;
            if (autoplay.current) void el.play().catch(() => undefined);
          }}
          onPause={report}
          onEnded={() => {
            report();
            go(index + 1);
          }}
        />
      ) : (
        <p className="notice" role="status">
          Loading {name(index)}… {fraction > 0 ? `${Math.round(fraction * 100)}%` : ''}
        </p>
      )}

      <div className="player-controls">
        <button className="btn btn-ghost" disabled={index === 0} onClick={() => go(index - 1)}>
          Previous
        </button>
        <button
          className="btn btn-ghost"
          disabled={index === chapters.length - 1}
          onClick={() => go(index + 1)}
        >
          Next
        </button>
      </div>
      <div className="chips">
        {SPEEDS.map((s) => (
          <button
            key={s}
            className={`chip ${s === speed ? 'chip-on' : ''}`}
            onClick={() => {
              setSpeed(s);
              if (audio.current) audio.current.playbackRate = s;
            }}
          >
            {s}×
          </button>
        ))}
      </div>

      <section>
        <h2>Chapters</h2>
        <ul className="chapter-list">
          {chapters.map((c, i) => (
            <li key={c.order}>
              <button
                className={`chapter ${i === index ? 'chapter-on' : ''}`}
                aria-current={i === index}
                onClick={() => go(i)}
              >
                <span>{name(i)}</span>
                <span className="muted">{c.durationSeconds ? duration(c.durationSeconds) : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Guests see the same log-in prompt the mobile app shows. */
export function Player() {
  const { status } = useAuth();
  return status === 'guest' ? <GuestPrompt /> : <PlayerInner />;
}
