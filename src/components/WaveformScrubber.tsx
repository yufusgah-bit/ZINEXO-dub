import React from "react";
import type { DubSegment } from "../types/dubbing";

interface WaveformScrubberProps {
  bars: number[];
  durationSec: number;
  currentTimeSec: number;
  segments: DubSegment[];
  mode: "dubbed" | "original";
  onSeek: (timeSec: number) => void;
}

export const WaveformScrubber: React.FC<WaveformScrubberProps> = ({
  bars,
  durationSec,
  currentTimeSec,
  segments,
  mode,
  onSeek,
}) => {
  const safeBars = bars.length > 0 ? bars : Array.from({ length: 56 }, () => 0.2);
  const progress = durationSec > 0 ? Math.max(0, Math.min(1, currentTimeSec / durationSec)) : 0;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (durationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const isRtl = document.documentElement.dir === "rtl";
    const ratio = isRtl
      ? (rect.right - e.clientX) / rect.width
      : (e.clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, ratio));
    onSeek(clamped * durationSec);
  };

  return (
    <div className="select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Audio timeline scrubber"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationSec)}
        aria-valuenow={Math.round(currentTimeSec)}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") onSeek(Math.min(durationSec, currentTimeSec + 1));
          if (e.key === "ArrowLeft") onSeek(Math.max(0, currentTimeSec - 1));
        }}
        className="relative h-14 px-2 rounded-2xl bg-[#0C0E16] border border-white/[0.07] flex items-center gap-[3px] cursor-pointer overflow-hidden"
      >
        {/* Subtle segment boundary indicators */}
        {durationSec > 0 &&
          segments.map((seg) => {
            const leftPct = (seg.startSec / durationSec) * 100;
            return (
              <span
                key={seg.id}
                aria-hidden="true"
                style={{ insetInlineStart: `${leftPct}%` }}
                className="absolute top-1.5 bottom-1.5 w-px bg-white/[0.1] pointer-events-none"
              />
            );
          })}

        {safeBars.map((amp, idx) => {
          const barPos = (idx + 0.5) / safeBars.length;
          const isPlayed = barPos <= progress;
          const heightPct = Math.max(16, Math.round(amp * 82));
          const activeColor = mode === "dubbed" ? "bg-[#7C5CFF]" : "bg-[#3B82F6]";
          const idleColor = mode === "dubbed" ? "bg-[#7C5CFF]/25" : "bg-[#3B82F6]/25";

          return (
            <div key={idx} className="flex-1 h-full flex items-center justify-center">
              <span
                style={{ height: `${heightPct}%` }}
                className={`w-full max-w-[4px] rounded-full transition-colors duration-100 ${
                  isPlayed ? activeColor : idleColor
                }`}
              />
            </div>
          );
        })}

        {/* Playhead line */}
        <span
          aria-hidden="true"
          style={{ insetInlineStart: `${progress * 100}%` }}
          className="absolute top-1 bottom-1 w-[2px] bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.75)] pointer-events-none"
        />
      </div>
    </div>
  );
};
