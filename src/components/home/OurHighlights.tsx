"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Film,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import type { HighlightVideo } from "@/lib/highlights-store";

interface OurHighlightsProps {
  initialVideos: HighlightVideo[];
}

export const OurHighlights: React.FC<OurHighlightsProps> = ({ initialVideos }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({});
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [showPauseId, setShowPauseId] = useState<number | null>(null);
  const [mutedMap, setMutedMap] = useState<Record<number, boolean>>({});
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const flashPauseButton = (id: number) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    setShowPauseId(id);
    hideTimerRef.current = setTimeout(() => {
      setShowPauseId((curr) => (curr === id ? null : curr));
    }, 1000);
  };

  const scrollByCards = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  const togglePlay = (id: number) => {
    const target = videoRefs.current[id];
    if (!target) return;

    if (playingId === id && !target.paused) {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      target.pause();
      setPlayingId(null);
      setShowPauseId(null);
      return;
    }

    // Pause any other currently playing video
    Object.entries(videoRefs.current).forEach(([key, vid]) => {
      if (vid && Number(key) !== id && !vid.paused) {
        vid.pause();
      }
    });

    const isMuted = mutedMap[id] ?? false;
    target.muted = isMuted;
    target
      .play()
      .then(() => {
        setPlayingId(id);
        flashPauseButton(id);
      })
      .catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted playback
        target.muted = true;
        setMutedMap((prev) => ({ ...prev, [id]: true }));
        target
          .play()
          .then(() => {
            setPlayingId(id);
            flashPauseButton(id);
          })
          .catch(() => {});
      });
  };

  const toggleMute = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    const target = videoRefs.current[id];
    const nextMuted = !(mutedMap[id] ?? false);
    setMutedMap((prev) => ({ ...prev, [id]: nextMuted }));
    if (target) {
      target.muted = nextMuted;
    }
  };

  return (
    <section className="py-10 sm:py-14 bg-[#E8F4FD] border-t border-[#CFE7FA] relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <span className="w-7 h-7 rounded-lg bg-[#0F2942] text-white flex items-center justify-center shadow-xs">
                <Film className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                Video Showcase
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F2942] tracking-tight">
              Our Highlights
            </h2>
            <p className="text-sm text-[#4A647D] mt-1">
              Tap any portrait reel to watch our handmade bouquets, magic boxes &amp; gifts in action
            </p>
          </div>

          {/* Desktop Scroll Arrows */}
          {initialVideos.length > 1 && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                aria-label="Scroll highlights left"
                className="w-10 h-10 rounded-full bg-white border border-[#CFE7FA] text-[#0F2942] hover:bg-[#0F2942] hover:text-white hover:border-[#0F2942] flex items-center justify-center transition-colors shadow-2xs"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                aria-label="Scroll highlights right"
                className="w-10 h-10 rounded-full bg-white border border-[#CFE7FA] text-[#0F2942] hover:bg-[#0F2942] hover:text-white hover:border-[#0F2942] flex items-center justify-center transition-colors shadow-2xs"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* Horizontally Scrollable Portrait Video Cards */}
        {initialVideos.length === 0 ? (
          <div className="rounded-3xl bg-white/80 border border-dashed border-[#93C5FD] p-8 sm:p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto mb-3">
              <Film className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#0F2942]">
              Highlight Videos Coming Soon
            </h3>
            <p className="text-sm text-[#4A647D] mt-1 max-w-md mx-auto">
              Upload portrait highlight videos from the Admin Panel under{" "}
              <span className="font-semibold text-[#0F2942]">Our Highlights</span> to showcase them here.
            </p>
          </div>
        ) : (
          <div
            ref={scrollRef}
            className="flex gap-4 sm:gap-5 overflow-x-auto pt-3 pb-5 px-2 snap-x snap-mandatory scroll-smooth no-scrollbar"
          >
            {initialVideos.map((video) => {
              const isPlaying = playingId === video.id;
              const hasActiveVideo = playingId !== null;
              const isDimmed = hasActiveVideo && !isPlaying;
              const isMuted = mutedMap[video.id] ?? false;

              return (
                <div
                  key={video.id}
                  onClick={() => togglePlay(video.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      togglePlay(video.id);
                    }
                  }}
                  aria-label={isPlaying ? `Pause ${video.title}` : `Play ${video.title}`}
                  className={`group relative w-[210px] sm:w-[240px] lg:w-[260px] shrink-0 snap-start aspect-[9/16] rounded-2xl sm:rounded-3xl overflow-hidden bg-[#0F2942] cursor-pointer transition-all duration-300 ease-out ${
                    isPlaying
                      ? "z-20 scale-[1.04] ring-4 ring-[#0284C7] shadow-2xl"
                      : isDimmed
                        ? "z-0 scale-[0.97] blur-[2px] opacity-65 ring-1 ring-[#CFE7FA] shadow-sm hover:opacity-90 hover:blur-[1px]"
                        : "z-10 shadow-md ring-1 ring-[#CFE7FA] hover:ring-2 hover:ring-[#38BDF8]"
                  }`}
                >
                  <video
                    ref={(el) => {
                      videoRefs.current[video.id] = el;
                    }}
                    src={video.videoUrl}
                    poster={video.thumbnailUrl}
                    playsInline
                    loop
                    preload="metadata"
                    onEnded={() => {
                      if (playingId === video.id) setPlayingId(null);
                    }}
                    className="w-full h-full object-cover"
                  />

                  {/* Subtle top/bottom gradient */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F33]/90 via-transparent to-[#0B1F33]/25 pointer-events-none" />

                  {/* Top Controls: Playing Badge + Mute/Unmute */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10">
                    {isPlaying ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0284C7] text-white text-[11px] font-bold shadow-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        Playing
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-xs text-white text-[11px] font-semibold">
                        Reel
                      </span>
                    )}

                    {isPlaying && (
                      <button
                        type="button"
                        onClick={(e) => toggleMute(e, video.id)}
                        aria-label={isMuted ? "Unmute video" : "Mute video"}
                        className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
                      >
                        {isMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Center Play / Pause Button (Pause fades out 1s after play starts) */}
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 pointer-events-none ${
                      isPlaying
                        ? showPauseId === video.id
                          ? "opacity-100"
                          : "opacity-0"
                        : "opacity-100"
                    }`}
                  >
                    <div className="w-14 h-14 rounded-full bg-white/90 text-[#0F2942] shadow-lg flex items-center justify-center backdrop-blur-xs transition-transform duration-200 group-hover:scale-110">
                      {isPlaying ? (
                        <Pause className="w-6 h-6 fill-current" />
                      ) : (
                        <Play className="w-6 h-6 fill-current ml-0.5" />
                      )}
                    </div>
                  </div>

                  {/* Bottom Title, Caption & Optional Product Link */}
                  <div className="absolute bottom-0 inset-x-0 p-3.5 sm:p-4 z-10 text-left">
                    <h3 className="text-sm sm:text-base font-bold text-white leading-snug line-clamp-2 drop-shadow-xs">
                      {video.title}
                    </h3>
                    {video.caption && (
                      <p className="text-xs text-[#DBEAFE] mt-0.5 line-clamp-1">
                        {video.caption}
                      </p>
                    )}
                    {video.productSlug && (
                      <Link
                        href={`/product/${encodeURIComponent(video.productSlug)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white text-[#0F2942] text-[11px] font-bold shadow-xs transition-colors"
                      >
                        <span>View Product</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
