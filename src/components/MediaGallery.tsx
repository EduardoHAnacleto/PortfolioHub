"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import type { ProjectMedia } from "@/data/projects";
import { PlayIcon } from "@/components/icons";

export default function MediaGallery({ media }: { media: ProjectMedia[] }) {
  const [index, setIndex] = useState(0);

  const go = useCallback(
    (delta: number) => setIndex((i) => (i + delta + media.length) % media.length),
    [media.length],
  );

  if (media.length === 0) return null;

  const active = media[index];
  const multiple = media.length > 1;

  return (
    <div
      // Arrows are scoped to the gallery: a window-level listener would steal
      // them from anyone scrolling the page with the keyboard.
      tabIndex={multiple ? 0 : -1}
      onKeyDown={(e) => {
        if (!multiple) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          go(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          go(-1);
        }
      }}
      role={multiple ? "group" : undefined}
      aria-label={multiple ? "Project media, use arrow keys to browse" : undefined}
      className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {/* Stage — fixed ratio so switching media never shifts the page */}
      <div className="relative aspect-video bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex items-center justify-center">
        {active.type === "video" ? (
          <video
            key={active.src}
            src={active.src}
            poster={active.poster}
            controls
            playsInline
            preload="metadata"
            aria-label={active.alt}
            className="max-h-full max-w-full"
          />
        ) : (
          <Image
            key={active.src}
            src={active.src}
            alt={active.alt}
            width={active.width}
            height={active.height}
            // Animated GIFs must never be re-encoded or they lose their frames.
            unoptimized={active.type === "gif"}
            priority={index === 0}
            className="max-h-full max-w-full w-auto h-auto object-contain"
          />
        )}

        {active.type !== "image" && (
          <span className="absolute top-3 left-3 font-mono text-[10px] tracking-widest uppercase text-zinc-300 bg-zinc-950/80 backdrop-blur-sm border border-zinc-700 px-2 py-1 rounded">
            {active.type}
          </span>
        )}

        {multiple && (
          <>
            <GalleryArrow side="left" onClick={() => go(-1)} />
            <GalleryArrow side="right" onClick={() => go(1)} />
            <span className="absolute bottom-3 right-3 font-mono text-[10px] text-zinc-400 bg-zinc-950/80 backdrop-blur-sm border border-zinc-800 px-2 py-1 rounded">
              {index + 1} / {media.length}
            </span>
          </>
        )}
      </div>

      {active.caption && (
        <p className="text-zinc-500 text-xs mt-3 text-center">{active.caption}</p>
      )}

      {multiple && (
        <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
          {media.map((item, i) => (
            <button
              key={item.src}
              onClick={() => setIndex(i)}
              aria-label={`Show ${item.alt}`}
              aria-current={i === index}
              className={`relative shrink-0 w-24 aspect-video rounded-lg overflow-hidden border transition-colors ${
                i === index
                  ? "border-accent"
                  : "border-zinc-800 hover:border-zinc-600 opacity-60 hover:opacity-100"
              }`}
            >
              {item.type === "video" ? (
                item.poster ? (
                  <Image src={item.poster} alt="" fill sizes="96px" className="object-cover" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center bg-zinc-800 text-zinc-500 text-sm">
                    <PlayIcon />
                  </span>
                )
              ) : (
                <Image
                  src={item.src}
                  alt=""
                  fill
                  sizes="96px"
                  unoptimized={item.type === "gif"}
                  className="object-cover"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function GalleryArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={side === "left" ? "Previous media" : "Next media"}
      className={`absolute top-1/2 -translate-y-1/2 ${
        side === "left" ? "left-3" : "right-3"
      } w-9 h-9 flex items-center justify-center rounded-full bg-zinc-950/70 backdrop-blur-sm border border-zinc-700 text-zinc-300 hover:text-zinc-100 hover:border-zinc-500 transition-colors`}
    >
      {side === "left" ? "←" : "→"}
    </button>
  );
}
