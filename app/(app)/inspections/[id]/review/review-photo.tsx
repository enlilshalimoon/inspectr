"use client";

import { useState } from "react";

// Stable src. The attempt query is added only after a failed load, so an
// Approve re-render keeps the same URL and the browser does not download the
// photo again. The retry control is an anchor: a disabled fieldset (locked
// report) disables buttons, and a locked report must still be able to retry.
export function reviewPhotoSrc(photoId: string, attempt = 0): string {
  return attempt > 0 ? `/api/photos/${photoId}?r=${attempt}` : `/api/photos/${photoId}`;
}

const box = "h-40 w-full sm:w-64 overflow-hidden rounded-lg border border-slate-200 bg-slate-100";

export function FindingPhoto({
  photoId,
  title,
  failed = false,
  src: srcOverride,
}: {
  photoId: string | null | undefined;
  title: string;
  failed?: boolean;
  // Set only by the synthetic review check. Production uses /api/photos.
  src?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [broken, setBroken] = useState(failed);
  if (!photoId && !srcOverride) return null;
  const base = srcOverride ?? reviewPhotoSrc(photoId as string);
  const src = attempt > 0 ? `${base}${base.includes("?") ? "&" : "?"}r=${attempt}` : base;

  if (broken) {
    return (
      <a
        href={src}
        className={`${box} flex items-center justify-center px-3 text-center text-sm text-slate-600 hover:bg-slate-200`}
        onClick={(event) => {
          event.preventDefault();
          setBroken(false);
          setAttempt((n) => n + 1);
        }}
      >
        Photo didn&apos;t load. Tap to retry.
      </a>
    );
  }

  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className={`${box} block`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`Photo for: ${title}`}
        width={256}
        height={160}
        loading="lazy"
        decoding="async"
        className="h-40 w-full object-cover"
        onError={() => setBroken(true)}
      />
    </a>
  );
}

export function StripPhoto({
  photoId,
  src: srcOverride,
}: {
  photoId: string | null | undefined;
  src?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [broken, setBroken] = useState(false);
  const tile =
    "aspect-square overflow-hidden rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-center text-[10px] leading-tight text-slate-500 p-1";
  if (!photoId && !srcOverride) return <div className={tile}>No preview</div>;
  const base = srcOverride ?? reviewPhotoSrc(photoId as string, attempt);
  const src = srcOverride && attempt > 0 ? `${srcOverride}${srcOverride.includes("?") ? "&" : "?"}r=${attempt}` : base;
  if (broken) {
    return (
      <a
        href={src}
        className={`${tile} hover:bg-slate-200`}
        onClick={(event) => {
          event.preventDefault();
          setBroken(false);
          setAttempt((n) => n + 1);
        }}
      >
        No preview
      </a>
    );
  }
  return (
    <div className="aspect-square overflow-hidden rounded-lg bg-slate-100 border border-slate-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={96}
        height={96}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
        onError={() => setBroken(true)}
      />
    </div>
  );
}
