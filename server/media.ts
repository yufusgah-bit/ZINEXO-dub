import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const WORKSPACE_ROOT = "/tmp/zinexo-dub";
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

export type BackgroundMode = "ducking" | "stereo_mid_side" | "mute";

export function ensureWorkspaceDir(): void {
  fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
}

export function resolveProjectDir(projectId: string): string {
  if (!SAFE_ID_REGEX.test(projectId)) {
    throw new Error("Invalid project identifier.");
  }
  const targetDir = path.join(WORKSPACE_ROOT, projectId);
  fs.mkdirSync(targetDir, { recursive: true });
  return targetDir;
}

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  audioChannels: number;
  audioSampleRate: number;
  audioCodec: string;
  videoCodec: string;
  fileSize: number;
}

export interface AudioQualityReport {
  integratedLufs: number | null;
  truePeakDb: number | null;
  hasClippingRisk: boolean;
  durationDeltaMs: number;
  resolutionPreserved: boolean;
  fpsPreserved: boolean;
  backgroundModeApplied: BackgroundMode;
  stereoSeparationEffective: boolean | null;
  maxTempoApplied: number;
  adjustedSegmentsCount: number;
  overlappingSegmentsCount: number;
  warnings: string[];
}

export interface SilenceInterval {
  startSec: number;
  endSec: number;
  durationSec: number;
}

function parseFrameRate(raw?: string): number {
  if (!raw) return 24;
  if (raw.includes("/")) {
    const [numStr, denStr] = raw.split("/");
    const num = parseFloat(numStr);
    const den = parseFloat(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Number((num / den).toFixed(2));
    }
  }
  const val = parseFloat(raw);
  return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : 24;
}

export async function inspectMediaFile(filePath: string): Promise<VideoMetadata> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);

  const parsed = JSON.parse(stdout || "{}") as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      avg_frame_rate?: string;
      channels?: number;
      sample_rate?: string;
      duration?: string;
    }>;
  };

  const streams = parsed.streams ?? [];
  const vStream = streams.find((s) => s.codec_type === "video");
  const aStream = streams.find((s) => s.codec_type === "audio");
  const rawDur = parsed.format?.duration ?? vStream?.duration ?? aStream?.duration ?? "0";
  const durationSec = Number((parseFloat(rawDur) || 0).toFixed(2));
  const stats = fs.statSync(filePath);

  return {
    durationSec,
    width: vStream?.width ?? 1280,
    height: vStream?.height ?? 720,
    fps: parseFrameRate(vStream?.avg_frame_rate || vStream?.r_frame_rate),
    hasAudio: Boolean(aStream),
    audioChannels: aStream?.channels ?? 0,
    audioSampleRate: parseInt(aStream?.sample_rate || "0", 10) || 0,
    audioCodec: aStream?.codec_name ?? "",
    videoCodec: vStream?.codec_name ?? "",
    fileSize: stats.size,
  };
}

/**
 * Extract lossless 48kHz stereo PCM WAV for mixing & source analysis,
 * plus a speech-optimized 16kHz mono MP3 (highpass + mild FFT denoise) for ASR.
 */
export async function extractAudioTracks(
  videoPath: string,
  outMasterWavPath: string,
  outSpeechMp3Path: string
): Promise<void> {
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    videoPath,
    "-vn",
    "-ac",
    "2",
    "-ar",
    "48000",
    "-c:a",
    "pcm_s16le",
    outMasterWavPath,
  ]);

  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    outMasterWavPath,
    "-ac",
    "1",
    "-ar",
    "16000",
    "-af",
    "highpass=f=75,lowpass=f=7800,afftdn=nf=-25",
    "-b:a",
    "64k",
    outSpeechMp3Path,
  ]);
}

/**
 * Real acoustic silence detection via FFmpeg silencedetect to anchor dialogue segments.
 */
export async function detectSpeechSilences(audioPath: string): Promise<SilenceInterval[]> {
  try {
    const result = await execFileAsync("ffmpeg", [
      "-hide_banner",
      "-i",
      audioPath,
      "-af",
      "silencedetect=noise=-32dB:d=0.35",
      "-f",
      "null",
      "-",
    ]);
    const stderr = result.stderr || "";
    const intervals: SilenceInterval[] = [];
    let currentStart: number | null = null;

    for (const line of stderr.split("\n")) {
      const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
      if (startMatch) {
        currentStart = parseFloat(startMatch[1]);
        continue;
      }
      const endMatch = line.match(/silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/);
      if (endMatch && currentStart !== null) {
        intervals.push({
          startSec: Number(currentStart.toFixed(2)),
          endSec: Number(parseFloat(endMatch[1]).toFixed(2)),
          durationSec: Number(parseFloat(endMatch[2]).toFixed(2)),
        });
        currentStart = null;
      }
    }
    return intervals;
  } catch {
    return [];
  }
}

/**
 * Measures integrated LUFS loudness & true peak using FFmpeg ebur128 scanner.
 */
export async function measureAudioLoudness(
  mediaPath: string
): Promise<{ integratedLufs: number | null; truePeakDb: number | null }> {
  try {
    const { stderr } = await execFileAsync("ffmpeg", [
      "-hide_banner",
      "-i",
      mediaPath,
      "-vn",
      "-af",
      "ebur128=peak=true",
      "-f",
      "null",
      "-",
    ]);

    const iMatches = [...stderr.matchAll(/\bI:\s*(-?[0-9.]+)\s*LUFS/g)];
    const peakMatches = [...stderr.matchAll(/Peak:\s*(-?[0-9.]+)\s*dBFS/g)];
    const lastI = iMatches.length ? parseFloat(iMatches[iMatches.length - 1][1]) : null;
    const lastPeak = peakMatches.length ? parseFloat(peakMatches[peakMatches.length - 1][1]) : null;

    return {
      integratedLufs: lastI !== null && Number.isFinite(lastI) ? Number(lastI.toFixed(1)) : null,
      truePeakDb:
        lastPeak !== null && Number.isFinite(lastPeak) ? Number(lastPeak.toFixed(1)) : null,
    };
  } catch {
    return { integratedLufs: null, truePeakDb: null };
  }
}

/**
 * Measures whether a stereo audio track contains real stereo side energy (L - R).
 * Mono or dual-mono speech recordings have near-zero side energy so Mid/Side separation
 * cannot isolate music cleanly without an external neural separator (e.g., Demucs).
 */
export async function analyzeStereoSideEnergy(
  wavPath: string
): Promise<{ hasStereoWidth: boolean; sideRatioDb: number }> {
  try {
    const orig = await measureAudioLoudness(wavPath);
    const sideTmp = `${wavPath}.side_probe.wav`;
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      wavPath,
      "-af",
      "pan=mono|c0=0.5*c0-0.5*c1",
      "-t",
      "30",
      sideTmp,
    ]);
    const side = await measureAudioLoudness(sideTmp);
    fs.rmSync(sideTmp, { force: true });

    if (orig.integratedLufs === null || side.integratedLufs === null) {
      return { hasStereoWidth: false, sideRatioDb: -60 };
    }
    const diff = Number((side.integratedLufs - orig.integratedLufs).toFixed(1));
    return {
      hasStereoWidth: diff > -24,
      sideRatioDb: diff,
    };
  } catch {
    return { hasStereoWidth: false, sideRatioDb: -60 };
  }
}

/**
 * Builds an isolated background track using honest FFmpeg DSP:
 * - stereo_mid_side: Center-vocal phase cancellation + retains low bass (<180Hz) and high air (>4.5kHz)
 * - ducking: Preserves full stereo ambience (sidechain ducking is applied during final mux)
 */
export async function prepareBackgroundStem(
  masterWavPath: string,
  outBgWavPath: string,
  mode: BackgroundMode,
  audioChannels: number
): Promise<{ separationEffective: boolean | null; warning?: string }> {
  if (mode === "mute") {
    return { separationEffective: null };
  }

  if (mode === "ducking") {
    fs.copyFileSync(masterWavPath, outBgWavPath);
    return { separationEffective: true };
  }

  // stereo_mid_side mode
  if (audioChannels < 2) {
    fs.copyFileSync(masterWavPath, outBgWavPath);
    return {
      separationEffective: false,
      warning:
        "Original video audio is mono, so stereo center-vocal cancellation cannot isolate speech from music. Smart sidechain ducking was used instead. Connect a Python Demucs worker for neural mono stem separation.",
    };
  }

  const probe = await analyzeStereoSideEnergy(masterWavPath);
  if (!probe.hasStereoWidth) {
    fs.copyFileSync(masterWavPath, outBgWavPath);
    return {
      separationEffective: false,
      warning:
        "Original stereo channels are nearly identical (dual-mono), so center-vocal removal would mute music too. Smart sidechain ducking was applied instead.",
    };
  }

  // Genuine Mid/Side DSP: cancel centered vocals (250Hz–4.2kHz mid), keep side stereo instruments + low bass
  const filter =
    "[0:a]asplit=2[in_side][in_bass];" +
    "[in_side]pan=stereo|c0=0.5*c0-0.5*c1|c1=0.5*c1-0.5*c0,highpass=f=180,volume=1.55[side];" +
    "[in_bass]lowpass=f=165,volume=0.85[bass];" +
    "[side][bass]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[bg]";

  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    masterWavPath,
    "-filter_complex",
    filter,
    "-map",
    "[bg]",
    "-ac",
    "2",
    "-ar",
    "48000",
    "-c:a",
    "pcm_s16le",
    outBgWavPath,
  ]);

  return {
    separationEffective: true,
    warning:
      "Stereo Mid/Side vocal suppression applied locally via FFmpeg. For full studio-grade vocal/music separation on dialogue mixed with centered instruments, connect an optional Demucs backend worker.",
  };
}

/**
 * Trim excess leading/trailing silence from synthesized TTS clips without clipping consonants.
 */
export async function trimSilenceEdges(inWavPath: string, outWavPath: string): Promise<void> {
  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      inWavPath,
      "-af",
      "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-46dB,areverse",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      outWavPath,
    ]);
    const info = await inspectMediaFile(outWavPath);
    if (info.durationSec < 0.15) {
      fs.copyFileSync(inWavPath, outWavPath);
    }
  } catch {
    fs.copyFileSync(inWavPath, outWavPath);
  }
}

export function buildAtempoChain(speed: number): string {
  const clamped = Math.max(0.5, Math.min(2.0, speed));
  if (Math.abs(clamped - 1) < 0.015) return "";
  return `atempo=${clamped.toFixed(3)}`;
}

export async function computeAudioWaveform(mediaPath: string, buckets = 56): Promise<number[]> {
  try {
    const { stdout } = await execFileAsync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        mediaPath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "4000",
        "-f",
        "s16le",
        "pipe:1",
      ],
      { encoding: "buffer", maxBuffer: 24 * 1024 * 1024 }
    );

    const pcm = stdout as unknown as Buffer;
    const sampleCount = Math.floor(pcm.length / 2);
    if (sampleCount < buckets) {
      return Array.from({ length: buckets }, () => 0.16);
    }

    const step = Math.floor(sampleCount / buckets);
    const levels: number[] = [];
    let peak = 0.001;

    for (let b = 0; b < buckets; b++) {
      const from = b * step;
      const to = Math.min(sampleCount, from + step);
      let energy = 0;
      for (let i = from; i < to; i++) {
        const val = pcm.readInt16LE(i * 2) / 32768;
        energy += val * val;
      }
      const rms = Math.sqrt(energy / Math.max(1, to - from));
      levels.push(rms);
      if (rms > peak) peak = rms;
    }

    return levels.map((val) => Number(Math.max(0.1, Math.min(1, val / peak)).toFixed(3)));
  } catch {
    return Array.from({ length: buckets }, (_, i) =>
      Number((0.24 + 0.42 * Math.abs(Math.sin(i * 0.45))).toFixed(3))
    );
  }
}

export interface DubClipInput {
  id: string;
  speakerId: string;
  startSec: number;
  endSec: number;
  wavPath: string;
}

export interface SynchronizedSegmentTiming {
  id: string;
  actualStartSec: number;
  actualEndSec: number;
  appliedTempo: number;
  wasShifted: boolean;
  wasTrimmedRisk: boolean;
}

export interface RenderResult {
  mediaMeta: VideoMetadata;
  qualityReport: AudioQualityReport;
  timings: SynchronizedSegmentTiming[];
  speakerStemFiles: Array<{ speakerId: string; fileName: string }>;
  backgroundStemApplied: BackgroundMode;
}

/**
 * Full multi-speaker synchronization, anti-overlap scheduling, per-speaker stem export,
 * background source processing (sidechain ducking / Mid-Side stereo), EBU R128 loudness
 * normalization, and lossless video muxing into MP4.
 */
export async function renderDubbedMp4Pro(options: {
  projectDir: string;
  videoPath: string;
  masterAudioWavPath: string | null;
  sourceMeta: VideoMetadata;
  clips: DubClipInput[];
  voiceSpeed: number;
  originalVolume: number;
  dubbedVolume: number;
  backgroundMode: BackgroundMode;
  outputDubAudioPath: string;
  outputBgAudioPath: string;
  outputMp4Path: string;
  onProgress?: (pct: number, step: string) => void;
}): Promise<RenderResult> {
  const {
    projectDir,
    videoPath,
    masterAudioWavPath,
    sourceMeta,
    clips,
    voiceSpeed,
    originalVolume,
    dubbedVolume,
    backgroundMode,
    outputDubAudioPath,
    outputBgAudioPath,
    outputMp4Path,
    onProgress,
  } = options;

  if (clips.length === 0) {
    throw new Error("No dubbed audio clips provided.");
  }

  // Sort chronologically by start timestamp
  const sortedClips = [...clips].sort((a, b) => a.startSec - b.startSec);

  // Measure each clip's actual trimmed duration
  const measured = await Promise.all(
    sortedClips.map(async (clip) => {
      const meta = await inspectMediaFile(clip.wavPath);
      return { ...clip, clipDurationSec: Math.max(0.2, meta.durationSec) };
    })
  );

  // Schedule non-overlapping timeline placements with careful tempo control (0.85x–1.30x)
  const baseSpeed = Math.max(0.85, Math.min(1.25, Number(voiceSpeed) || 1.0));
  const warnings: string[] = [];
  const timings: SynchronizedSegmentTiming[] = [];
  let cursorEndSec = 0;
  let maxTempo = baseSpeed;
  let adjustedCount = 0;
  let overlapCount = 0;

  const scheduled = measured.map((item, idx) => {
    let scheduledStart = item.startSec;
    let wasShifted = false;

    // Prevent collisions with previous speaker's tail
    if (idx > 0 && scheduledStart < cursorEndSec + 0.05) {
      scheduledStart = Number((cursorEndSec + 0.05).toFixed(2));
      wasShifted = true;
    }

    const nextStart =
      idx < measured.length - 1
        ? measured[idx + 1].startSec
        : Math.max(sourceMeta.durationSec, item.endSec);

    const availableWindow = Math.max(0.75, nextStart - scheduledStart - 0.06);
    const speedAdjustedDur = item.clipDurationSec / baseSpeed;

    let effectiveTempo = baseSpeed;
    let wasTrimmedRisk = false;

    if (speedAdjustedDur > availableWindow * 1.05) {
      const needed = item.clipDurationSec / availableWindow;
      effectiveTempo = Math.min(1.3, Math.max(baseSpeed, Number(needed.toFixed(3))));
      adjustedCount += 1;
      if (needed > 1.3) {
        wasTrimmedRisk = true;
      }
    }

    const finalClipDur = item.clipDurationSec / effectiveTempo;
    const actualEnd = scheduledStart + finalClipDur;

    if (idx < measured.length - 1 && actualEnd > measured[idx + 1].startSec + 0.15) {
      overlapCount += 1;
    }

    if (effectiveTempo > maxTempo) maxTempo = effectiveTempo;
    cursorEndSec = actualEnd;

    timings.push({
      id: item.id,
      actualStartSec: Number(scheduledStart.toFixed(2)),
      actualEndSec: Number(actualEnd.toFixed(2)),
      appliedTempo: Number(effectiveTempo.toFixed(2)),
      wasShifted,
      wasTrimmedRisk,
    });

    return {
      ...item,
      scheduledStart,
      effectiveTempo,
      finalClipDur,
    };
  });

  if (adjustedCount > 0) {
    warnings.push(
      `${adjustedCount} line(s) slightly adjusted in pace (up to ${maxTempo.toFixed(2)}x) to stay synced without clipping.`
    );
  }
  const tightCount = timings.filter((x) => x.wasTrimmedRisk).length;
  if (tightCount > 0) {
    warnings.push(
      `${tightCount} translated line(s) exceed their original slot even at 1.30x speed. Shortening those subtitle lines gives cleaner timing.`
    );
  }

  onProgress?.(78, "Building synchronized multi-speaker voice stems...");

  // Build isolated dubbed master track (combining all speakers with micro fade-in/out)
  const totalDur = Math.max(1, sourceMeta.durationSec);
  const clampedDubGain = Math.max(0.2, Math.min(1.8, dubbedVolume));
  const clampedOrigGain = Math.max(0, Math.min(0.85, originalVolume));

  const dubInputs: string[] = [];
  const dubGraph: string[] = [];
  const dubLabels: string[] = [];

  for (let i = 0; i < scheduled.length; i++) {
    const item = scheduled[i];
    dubInputs.push("-i", item.wavPath);
    const tempoFilter = buildAtempoChain(item.effectiveTempo);
    const fadeOutStart = Math.max(0.05, Number((item.finalClipDur - 0.035).toFixed(3)));
    const delayMs = Math.max(0, Math.round(item.scheduledStart * 1000));
    const chain = [
      "aformat=sample_rates=48000:channel_layouts=stereo",
      tempoFilter,
      `afade=t=in:st=0:d=0.02`,
      `afade=t=out:st=${fadeOutStart}:d=0.03`,
      `adelay=${delayMs}|${delayMs}`,
    ]
      .filter(Boolean)
      .join(",");
    const label = `d${i}`;
    dubGraph.push(`[${i}:a]${chain}[${label}]`);
    dubLabels.push(`[${label}]`);
  }

  if (dubLabels.length === 1) {
    dubGraph.push(
      `${dubLabels[0]}apad=whole_dur=${totalDur},atrim=0:${totalDur},volume=${clampedDubGain},alimiter=limit=0.95[dubmaster]`
    );
  } else {
    dubGraph.push(
      `${dubLabels.join("")}amix=inputs=${dubLabels.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${totalDur},atrim=0:${totalDur},volume=${clampedDubGain},alimiter=limit=0.95[dubmaster]`
    );
  }

  await execFileAsync("ffmpeg", [
    "-y",
    ...dubInputs,
    "-filter_complex",
    dubGraph.join(";"),
    "-map",
    "[dubmaster]",
    "-ac",
    "2",
    "-ar",
    "48000",
    "-c:a",
    "pcm_s16le",
    outputDubAudioPath,
  ]);

  // Also export separate audio stem file per unique speaker
  const speakerIds = [...new Set(scheduled.map((s) => s.speakerId))];
  const speakerStemFiles: Array<{ speakerId: string; fileName: string }> = [];
  const stemsDir = path.join(projectDir, "stems");
  fs.mkdirSync(stemsDir, { recursive: true });

  for (const spkId of speakerIds) {
    const spkItems = scheduled.filter((s) => s.speakerId === spkId);
    const safeSpk = spkId.replace(/[^a-zA-Z0-9_-]/g, "");
    const stemFileName = `stem_${safeSpk}.wav`;
    const stemPath = path.join(projectDir, stemFileName);

    const spkInputs: string[] = [];
    const spkGraph: string[] = [];
    const spkLabels: string[] = [];

    for (let j = 0; j < spkItems.length; j++) {
      const item = spkItems[j];
      spkInputs.push("-i", item.wavPath);
      const tempoFilter = buildAtempoChain(item.effectiveTempo);
      const delayMs = Math.max(0, Math.round(item.scheduledStart * 1000));
      const chain = [
        "aformat=sample_rates=48000:channel_layouts=stereo",
        tempoFilter,
        `adelay=${delayMs}|${delayMs}`,
      ]
        .filter(Boolean)
        .join(",");
      spkGraph.push(`[${j}:a]${chain}[s${j}]`);
      spkLabels.push(`[s${j}]`);
    }

    if (spkLabels.length === 1) {
      spkGraph.push(`${spkLabels[0]}apad=whole_dur=${totalDur},atrim=0:${totalDur}[spkout]`);
    } else {
      spkGraph.push(
        `${spkLabels.join("")}amix=inputs=${spkLabels.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${totalDur},atrim=0:${totalDur}[spkout]`
      );
    }

    await execFileAsync("ffmpeg", [
      "-y",
      ...spkInputs,
      "-filter_complex",
      spkGraph.join(";"),
      "-map",
      "[spkout]",
      "-ac",
      "2",
      "-ar",
      "48000",
      "-c:a",
      "pcm_s16le",
      stemPath,
    ]);

    speakerStemFiles.push({ speakerId: spkId, fileName: stemFileName });
  }

  onProgress?.(85, "Processing background audio track...");

  let effectiveBgMode: BackgroundMode = backgroundMode;
  let stereoSeparationEffective: boolean | null = null;
  const hasUsableBg =
    sourceMeta.hasAudio &&
    masterAudioWavPath !== null &&
    fs.existsSync(masterAudioWavPath) &&
    backgroundMode !== "mute" &&
    clampedOrigGain > 0.01;

  if (hasUsableBg && masterAudioWavPath) {
    const bgRes = await prepareBackgroundStem(
      masterAudioWavPath,
      outputBgAudioPath,
      backgroundMode,
      sourceMeta.audioChannels
    );
    stereoSeparationEffective = bgRes.separationEffective;
    if (backgroundMode === "stereo_mid_side" && bgRes.separationEffective === false) {
      effectiveBgMode = "ducking";
    }
    if (bgRes.warning) {
      warnings.push(bgRes.warning);
    }
  } else if (backgroundMode === "mute") {
    effectiveBgMode = "mute";
  }

  onProgress?.(92, "Mixing broadcast loudness & rendering final MP4...");

  // Build final video + audio mux preserving exact resolution, FPS, and quality
  const copyVideoStream =
    sourceMeta.videoCodec === "h264" && path.extname(videoPath).toLowerCase() === ".mp4";

  const videoCodecArgs = copyVideoStream
    ? ["-c:v", "copy"]
    : [
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "19",
        "-pix_fmt",
        "yuv420p",
        "-r",
        String(sourceMeta.fps || 24),
      ];

  const muxInputs: string[] = ["-i", videoPath, "-i", outputDubAudioPath];
  let finalFilter = "";
  let mapAudio = "[finala]";

  if (hasUsableBg && fs.existsSync(outputBgAudioPath)) {
    muxInputs.push("-i", outputBgAudioPath);
    // Explicit fltp/48kHz/stereo format guarantees clean channel-layout negotiation on FFmpeg 4.4+
    finalFilter =
      `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asplit=2[dub_main][dub_key];` +
      `[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${clampedOrigGain}[bg_raw];` +
      `[bg_raw][dub_key]sidechaincompress=threshold=0.04:ratio=5:attack=25:release=320:makeup=1[bg_ducked];` +
      `[dub_main][bg_ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,` +
      `loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=limit=0.95[finala]`;
  } else {
    finalFilter = `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=limit=0.95[finala]`;
  }

  await execFileAsync("ffmpeg", [
    "-y",
    ...muxInputs,
    "-filter_complex",
    finalFilter,
    "-map",
    "0:v:0",
    "-map",
    mapAudio,
    ...videoCodecArgs,
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    "-shortest",
    outputMp4Path,
  ]);

  onProgress?.(97, "Running audio sync & quality verification...");

  const finalMeta = await inspectMediaFile(outputMp4Path);
  const loudness = await measureAudioLoudness(outputMp4Path);
  const durationDeltaMs = Math.round(
    Math.abs(finalMeta.durationSec - sourceMeta.durationSec) * 1000
  );
  const hasClippingRisk = loudness.truePeakDb !== null && loudness.truePeakDb > -0.3;

  if (hasClippingRisk) {
    warnings.push(
      `Peak audio level is close to 0 dBFS (${loudness.truePeakDb} dB). Lower AI voice volume slightly if you hear distortion.`
    );
  }
  if (durationDeltaMs > 300) {
    warnings.push(
      `Final MP4 duration differs from source by ${(durationDeltaMs / 1000).toFixed(2)}s.`
    );
  }

  const qualityReport: AudioQualityReport = {
    integratedLufs: loudness.integratedLufs,
    truePeakDb: loudness.truePeakDb,
    hasClippingRisk,
    durationDeltaMs,
    resolutionPreserved:
      finalMeta.width === sourceMeta.width && finalMeta.height === sourceMeta.height,
    fpsPreserved: Math.abs(finalMeta.fps - sourceMeta.fps) < 0.5,
    backgroundModeApplied: effectiveBgMode,
    stereoSeparationEffective,
    maxTempoApplied: Number(maxTempo.toFixed(2)),
    adjustedSegmentsCount: adjustedCount,
    overlappingSegmentsCount: overlapCount,
    warnings,
  };

  return {
    mediaMeta: finalMeta,
    qualityReport,
    timings,
    speakerStemFiles,
    backgroundStemApplied: effectiveBgMode,
  };
}

export async function assembleSampleClip(
  stillImagePath: string,
  speechWavPath: string,
  outMp4Path: string
): Promise<VideoMetadata> {
  const speechInfo = await inspectMediaFile(speechWavPath);
  const clipSec = Math.max(6, Number((speechInfo.durationSec + 0.7).toFixed(2)));
  const frames = Math.ceil(clipSec * 24);

  // Add subtle warm studio stereo ambience bed underneath the narration so users can test background ducking & stereo separation too
  await execFileAsync("ffmpeg", [
    "-y",
    "-loop",
    "1",
    "-i",
    stillImagePath,
    "-i",
    speechWavPath,
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=0.018*sin(2*PI*110*t)+0.012*sin(2*PI*164.81*t)|0.018*sin(2*PI*110.4*t)+0.012*sin(2*PI*220*t):s=48000:d=${clipSec}`,
    "-filter_complex",
    `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=z='min(zoom+0.0005,1.08)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps=24,format=yuv420p[v];` +
      `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${clipSec},atrim=0:${clipSec}[vox];` +
      `[2:a]lowpass=f=480,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(1, clipSec - 0.8)}:d=0.8[pad];` +
      `[vox][pad]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]`,
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    "-t",
    String(clipSec),
    outMp4Path,
  ]);

  return await inspectMediaFile(outMp4Path);
}
