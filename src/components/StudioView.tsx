import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Square,
  Upload,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  AI_VOICES,
  BACKGROUND_MODES,
  DUB_LANGUAGES,
  EMOTIONS,
  SOURCE_LANGUAGES,
  VOICE_TONES,
  getLanguageByCode,
} from "../data/catalog";
import type { TranslationStrings } from "../i18n/translations";
import type {
  BackgroundMode,
  DetectedSpeaker,
  DubProject,
  EmotionType,
  PipelineStage,
  UiLanguage,
  VoiceGender,
  VoiceOption,
  VoiceTone,
} from "../types/dubbing";
import { formatFileSize, formatTimecode } from "../utils/storage";
import { WaveformScrubber } from "./WaveformScrubber";

interface StudioViewProps {
  project: DubProject | null;
  stage: PipelineStage;
  progressPercent: number;
  statusMessage: string | null;
  errorMessage: string | null;
  uiLang: UiLanguage;
  t: TranslationStrings;
  onGoHomeUpload: () => void;
  onUpdateProject: (patch: Partial<DubProject>) => void;
  onUpdateSpeaker: (speakerId: string, patch: Partial<DetectedSpeaker>) => void;
  onUpdateSegment: (
    segmentId: string,
    patch: { translatedText?: string; speakerId?: string; emotion?: EmotionType }
  ) => void;
  onRunAutoDub: () => void;
  onRunTranscribe: () => void;
  onRunTranslate: () => void;
  onRunDubSync: () => void;
  onExportSrt: () => void;
  onPreviewLine: (segmentId: string) => void;
  previewingLineId: string | null;
  loadingLineId: string | null;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: VoiceOption["id"], langCode: string) => void;
}

type SubtitleMode = "off" | "dubbed" | "original";

export const StudioView: React.FC<StudioViewProps> = ({
  project,
  stage,
  progressPercent,
  statusMessage,
  errorMessage,
  uiLang,
  t,
  onGoHomeUpload,
  onUpdateProject,
  onUpdateSpeaker,
  onUpdateSegment,
  onRunAutoDub,
  onRunTranscribe,
  onRunTranslate,
  onRunDubSync,
  onExportSrt,
  onPreviewLine,
  previewingLineId,
  loadingLineId,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const [audioMode, setAudioMode] = useState<"dubbed" | "original">("original");
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>("dubbed");
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingBgStem, setPlayingBgStem] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const pendingSeekRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);

  useEffect(() => {
    if (project?.dubbedVideoUrl) {
      setAudioMode("dubbed");
    } else {
      setAudioMode("original");
    }
  }, [project?.dubbedVideoUrl, project?.projectId]);

  useEffect(() => {
    return () => {
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current = null;
      }
    };
  }, []);

  const activeVideoSrc = useMemo(() => {
    if (!project) return "";
    if (audioMode === "dubbed" && project.dubbedVideoUrl) {
      return project.dubbedVideoUrl;
    }
    return project.videoUrl;
  }, [project, audioMode]);

  const activeWaveform = useMemo(() => {
    if (!project) return [];
    if (audioMode === "dubbed" && project.dubbedWaveform?.length) {
      return project.dubbedWaveform;
    }
    return project.waveform;
  }, [project, audioMode]);

  const targetLang = getLanguageByCode(project?.targetLanguageCode || "fa-IR");

  const activeCaption = useMemo(() => {
    if (!project || subtitleMode === "off" || project.segments.length === 0) return null;
    const hit = project.segments.find(
      (s) => currentTime >= s.startSec - 0.1 && currentTime <= s.endSec + 0.15
    );
    if (!hit) return null;
    if (subtitleMode === "dubbed") {
      return {
        text: hit.translatedText || hit.originalText,
        rtl: targetLang.rtl,
      };
    }
    const srcRtl =
      project.sourceLanguageCode?.startsWith("fa") ||
      project.sourceLanguageCode?.startsWith("ar");
    return {
      text: hit.originalText,
      rtl: Boolean(srcRtl),
    };
  }, [project, subtitleMode, currentTime, targetLang.rtl]);

  const switchAudioTrack = (nextMode: "dubbed" | "original") => {
    if (nextMode === audioMode) return;
    if (nextMode === "dubbed" && !project?.dubbedVideoUrl) return;
    const vid = videoRef.current;
    if (vid) {
      pendingSeekRef.current = {
        time: vid.currentTime,
        shouldPlay: !vid.paused,
      };
    }
    setAudioMode(nextMode);
  };

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid || !pendingSeekRef.current) return;
    const { time, shouldPlay } = pendingSeekRef.current;
    pendingSeekRef.current = null;
    vid.currentTime = Math.min(vid.duration || time, Math.max(0, time));
    if (shouldPlay) {
      vid.play().catch(() => {});
    }
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const seekTo = (sec: number) => {
    const vid = videoRef.current;
    if (!vid || !project) return;
    const target = Math.max(0, Math.min(project.durationSec, sec));
    vid.currentTime = target;
    setCurrentTime(target);
  };

  const toggleBackgroundStemPreview = () => {
    if (!project?.backgroundAudioUrl) return;
    if (playingBgStem && bgAudioRef.current) {
      bgAudioRef.current.pause();
      setPlayingBgStem(false);
      return;
    }
    if (bgAudioRef.current) bgAudioRef.current.pause();
    const audio = new Audio(project.backgroundAudioUrl);
    bgAudioRef.current = audio;
    audio.onended = () => setPlayingBgStem(false);
    audio.onerror = () => setPlayingBgStem(false);
    setPlayingBgStem(true);
    audio.play().catch(() => setPlayingBgStem(false));
  };

  if (!project) {
    return (
      <div className="rounded-3xl bg-[#11131D] border border-white/[0.08] p-8 sm:p-12 text-center max-w-xl mx-auto mt-6 space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/30 flex items-center justify-center text-[#9B82FF]">
          <Upload className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-white">{t.studioEmptyTitle}</h1>
          <p className="text-sm text-[#9CA3B8] leading-relaxed">{t.studioEmptyDesc}</p>
        </div>
        <button
          type="button"
          onClick={onGoHomeUpload}
          className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 transition-all cursor-pointer"
        >
          <span>{t.selectFromPhone}</span>
        </button>
      </div>
    );
  }

  const isBusy =
    stage === "transcribing" || stage === "translating" || stage === "dubbing";

  const filteredVoices = AI_VOICES.filter((v) => v.gender === project.voiceGender);
  const speakers = project.speakers || [];
  const timingsMap = new Map((project.timings || []).map((tm) => [tm.id, tm]));

  const exportFileName = `zinexo-dub-${project.targetLanguageCode}-${project.projectId}.mp4`;
  const downloadHref = project.downloadUrl
    ? `${project.downloadUrl}&name=${encodeURIComponent(exportFileName)}`
    : undefined;

  const hasTranscript = project.segments.length > 0;
  const hasTranslation =
    hasTranscript && project.segments.some((s) => Boolean(s.translatedText?.trim()));
  const qc = project.qualityReport;

  return (
    <div className="space-y-6">
      {/* Compact Studio Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white truncate">
            {project.fileName}
          </h1>
          <p className="text-xs text-[#8A92AA] flex items-center flex-wrap gap-2 tabular-nums mt-0.5">
            <span>{formatTimecode(project.durationSec)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {project.width}×{project.height}
              {project.fps ? ` @ ${project.fps}fps` : ""}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatFileSize(project.dubbedFileSize || project.fileSize)}</span>
            {project.audioChannels ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{project.audioChannels >= 2 ? "Stereo" : "Mono"}</span>
              </>
            ) : null}
            {project.sourceLanguageName && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t.detectedSource}: {project.sourceLanguageName}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onGoHomeUpload}
          className="min-h-[42px] px-4 rounded-xl bg-[#131624] border border-white/[0.1] hover:border-[#7C5CFF]/60 text-xs font-semibold text-[#D6DCF0] whitespace-nowrap self-start sm:self-auto cursor-pointer disabled:opacity-50"
        >
          {t.chooseAnotherVideo}
        </button>
      </div>

      {/* Main 2-Column Responsive Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Video Monitor + Waveform + Export + QC Report + Speakers & Script */}
        <div className="lg:col-span-7 space-y-5">
          {/* Video Monitor Frame */}
          <div className="rounded-3xl bg-[#0B0D14] border border-white/[0.08] overflow-hidden">
            <div className="relative bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                key={activeVideoSrc}
                src={activeVideoSrc}
                playsInline
                preload="metadata"
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onClick={togglePlay}
                className="w-full h-full object-contain cursor-pointer"
              />

              {activeCaption && (
                <div
                  dir={activeCaption.rtl ? "rtl" : "ltr"}
                  className="absolute bottom-4 inset-x-4 flex justify-center pointer-events-none"
                >
                  <p className="max-w-[92%] px-4 py-2 rounded-xl bg-black/78 backdrop-blur-sm text-white text-sm sm:text-[15px] font-medium leading-relaxed text-center shadow-lg">
                    {activeCaption.text}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4 bg-[#11131D]">
              <WaveformScrubber
                bars={activeWaveform}
                durationSec={project.durationSec}
                currentTimeSec={currentTime}
                segments={project.segments}
                mode={audioMode}
                onSeek={seekTo}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => seekTo(currentTime - 5)}
                    aria-label="Rewind 5 seconds"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#171A28] hover:bg-[#1E2235] text-[#D6DCF0] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    className="min-h-[44px] min-w-[48px] px-4 rounded-xl bg-[#7C5CFF] hover:bg-[#8B6FFF] text-white flex items-center justify-center cursor-pointer transition-colors"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => seekTo(currentTime + 5)}
                    aria-label="Forward 5 seconds"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#171A28] hover:bg-[#1E2235] text-[#D6DCF0] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <span className="ms-2 text-xs font-mono-tabular text-[#B2B9CE]">
                    {formatTimecode(currentTime)} / {formatTimecode(project.durationSec)}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center p-1 rounded-xl bg-[#0B0D14] border border-white/[0.07]">
                    <button
                      type="button"
                      disabled={!project.dubbedVideoUrl}
                      onClick={() => switchAudioTrack("dubbed")}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        audioMode === "dubbed"
                          ? "bg-[#7C5CFF] text-white"
                          : "text-[#9CA3B8] hover:text-white"
                      }`}
                    >
                      {t.audioTrackDubbed}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAudioTrack("original")}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        audioMode === "original"
                          ? "bg-[#3B82F6] text-white"
                          : "text-[#9CA3B8] hover:text-white"
                      }`}
                    >
                      {t.audioTrackOriginal}
                    </button>
                  </div>

                  {project.backgroundAudioUrl && (
                    <button
                      type="button"
                      onClick={toggleBackgroundStemPreview}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                        playingBgStem
                          ? "bg-[#3B82F6]/20 border-[#3B82F6] text-white"
                          : "bg-[#0B0D14] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                      }`}
                    >
                      {playingBgStem ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>{t.audioTrackBgStem}</span>
                    </button>
                  )}

                  {hasTranscript && (
                    <select
                      aria-label="Subtitle display mode"
                      value={subtitleMode}
                      onChange={(e) => setSubtitleMode(e.target.value as SubtitleMode)}
                      className="min-h-[40px] px-2.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] text-xs font-medium text-[#D6DCF0] cursor-pointer"
                    >
                      <option value="dubbed" className="bg-[#11131D]">
                        {t.subtitlesDubbed}
                      </option>
                      <option value="original" className="bg-[#11131D]">
                        {t.subtitlesOriginal}
                      </option>
                      <option value="off" className="bg-[#11131D]">
                        {t.subtitlesOff}
                      </option>
                    </select>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Export MP4 & SRT Strip */}
          {project.dubbedVideoUrl && downloadHref && (
            <div className="rounded-2xl bg-[#11131D] border border-[#7C5CFF]/35 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#7C5CFF]" />
                    <span>{t.exportReadyTitle}</span>
                  </h2>
                  <p className="text-xs text-[#9CA3B8] leading-relaxed">
                    {t.exportReadyDesc}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onExportSrt}
                    className="min-h-[46px] px-4 rounded-xl bg-[#171A28] hover:bg-[#22273C] border border-white/[0.1] text-xs font-semibold text-[#E2E7FA] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{t.exportSrt}</span>
                  </button>
                  <a
                    href={downloadHref}
                    download={exportFileName}
                    className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-[0.98]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.exportMp4}</span>
                  </a>
                </div>
              </div>

              {/* Per-speaker stems download */}
              {project.speakerStems && project.speakerStems.length > 0 && (
                <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#8A92AA] me-1">{t.speakerStemsTitle}:</span>
                  {project.speakerStems.map((stem) => {
                    const spk = speakers.find((s) => s.id === stem.speakerId);
                    return (
                      <a
                        key={stem.speakerId}
                        href={stem.url}
                        download={`stem_${stem.speakerId}.wav`}
                        className="min-h-[34px] px-3 rounded-lg bg-[#0B0D14] border border-white/[0.08] hover:border-[#7C5CFF]/50 text-xs text-[#D6DCF0] inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3 h-3" />
                        <span>{spk?.label || stem.speakerId} WAV</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Real FFmpeg Audio Quality & Sync Report */}
          {qc && (
            <div className="rounded-2xl bg-[#11131D] border border-white/[0.08] p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">{t.qcTitle}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                <div>
                  <span className="block text-[#8A92AA]">{t.qcLoudness}</span>
                  <span className="font-mono-tabular text-white font-medium">
                    {qc.integratedLufs !== null ? `${qc.integratedLufs} LUFS` : "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-[#8A92AA]">{t.qcPeak}</span>
                  <span
                    className={`font-mono-tabular font-medium ${
                      qc.hasClippingRisk ? "text-amber-300" : "text-white"
                    }`}
                  >
                    {qc.truePeakDb !== null ? `${qc.truePeakDb} dBFS` : "—"}
                  </span>
                </div>
                <div>
                  <span className="block text-[#8A92AA]">{t.qcSyncDelta}</span>
                  <span className="font-mono-tabular text-white font-medium">
                    {qc.durationDeltaMs} ms
                  </span>
                </div>
                <div>
                  <span className="block text-[#8A92AA]">{t.qcVideoMatch}</span>
                  <span className="text-white font-medium">
                    {qc.resolutionPreserved && qc.fpsPreserved
                      ? t.qcPreserved
                      : t.qcChanged}
                  </span>
                </div>
                <div>
                  <span className="block text-[#8A92AA]">{t.qcOverlaps}</span>
                  <span className="font-mono-tabular text-white font-medium">
                    {qc.overlappingSegmentsCount}
                  </span>
                </div>
                <div>
                  <span className="block text-[#8A92AA]">{t.qcMaxSpeed}</span>
                  <span className="font-mono-tabular text-white font-medium">
                    {qc.maxTempoApplied.toFixed(2)}×
                  </span>
                </div>
              </div>

              {qc.warnings.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                  {qc.warnings.map((w, i) => (
                    <p
                      key={i}
                      className="text-xs text-amber-200/90 flex items-start gap-2 leading-relaxed"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Detected Speakers Roster (Reassign Male/Female Voice per Speaker) */}
          {speakers.length > 0 && (
            <div className="rounded-3xl bg-[#11131D] border border-white/[0.08] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#7C5CFF]" />
                <h2 className="text-sm font-semibold text-white">
                  {t.detectedSpeakersTitle} ({speakers.length})
                </h2>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {speakers.map((spk) => (
                  <div
                    key={spk.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-sm font-semibold text-white truncate">
                        {spk.label}
                      </span>
                      <span className="text-xs text-[#8A92AA]">
                        {spk.gender === "female" ? t.female : t.male}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`${spk.label} gender`}
                        value={spk.gender}
                        onChange={(e) => {
                          const g = e.target.value as VoiceGender;
                          const nextVoice = AI_VOICES.find((v) => v.gender === g)?.id || spk.assignedVoiceId;
                          onUpdateSpeaker(spk.id, { gender: g, assignedVoiceId: nextVoice });
                        }}
                        className="min-h-[38px] px-2.5 rounded-lg bg-[#0B0D14] border border-white/[0.1] text-xs text-white cursor-pointer"
                      >
                        <option value="female" className="bg-[#11131D]">
                          {t.female}
                        </option>
                        <option value="male" className="bg-[#11131D]">
                          {t.male}
                        </option>
                      </select>

                      <select
                        aria-label={`${spk.label} voice`}
                        value={spk.assignedVoiceId}
                        onChange={(e) =>
                          onUpdateSpeaker(spk.id, {
                            assignedVoiceId: e.target.value as VoiceOption["id"],
                          })
                        }
                        className="min-h-[38px] px-2.5 rounded-lg bg-[#0B0D14] border border-white/[0.1] text-xs text-white cursor-pointer"
                      >
                        {AI_VOICES.map((v) => (
                          <option key={v.id} value={v.id} className="bg-[#11131D]">
                            {uiLang === "fa" ? v.nameFa : v.nameEn} (
                            {v.gender === "female" ? t.female : t.male})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Editable Dialogue Script with Emotion, Speaker Assignment & Line Preview */}
          {hasTranscript && (
            <div className="rounded-3xl bg-[#11131D] border border-white/[0.08] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">
                  {t.transcriptAndTranslation}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onRunTranslate}
                    className="min-h-[38px] px-3 rounded-xl bg-[#171A28] hover:bg-[#20253A] border border-white/[0.08] text-xs font-medium text-[#D6DCF0] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t.retranslateAll}</span>
                  </button>
                  {hasTranslation && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={onRunDubSync}
                      className="min-h-[38px] px-3 rounded-xl bg-[#7C5CFF]/20 hover:bg-[#7C5CFF]/30 border border-[#7C5CFF]/40 text-xs font-semibold text-[#D6CCFF] cursor-pointer disabled:opacity-50"
                    >
                      {t.resyncDub}
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-white/[0.07]">
                {project.segments.map((seg, idx) => {
                  const isActiveNow =
                    currentTime >= seg.startSec - 0.1 && currentTime <= seg.endSec + 0.15;
                  const timingInfo = timingsMap.get(seg.id);
                  const isLinePlaying = previewingLineId === seg.id;
                  const isLineLoading = loadingLineId === seg.id;

                  return (
                    <div key={seg.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => seekTo(seg.startSec)}
                          className={`text-xs font-mono-tabular transition-colors cursor-pointer ${
                            isActiveNow
                              ? "text-[#9B82FF] font-semibold"
                              : "text-[#8A92AA] hover:text-white"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}. {formatTimecode(seg.startSec)} –{" "}
                          {formatTimecode(seg.endSec)}
                          {timingInfo && timingInfo.appliedTempo > 1.02
                            ? ` · ${timingInfo.appliedTempo.toFixed(2)}×`
                            : ""}
                        </button>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {seg.durationFit && (
                            <span
                              className={`text-[11px] font-medium ${
                                seg.durationFit === "long"
                                  ? "text-amber-300"
                                  : seg.durationFit === "tight"
                                  ? "text-blue-300"
                                  : "text-[#8A92AA]"
                              }`}
                            >
                              {seg.durationFit === "long"
                                ? t.fitLong
                                : seg.durationFit === "tight"
                                ? t.fitTight
                                : t.fitOptimal}
                            </span>
                          )}

                          {speakers.length > 0 && (
                            <select
                              aria-label={`${t.speakerLabel} ${idx + 1}`}
                              value={seg.speakerId}
                              onChange={(e) =>
                                onUpdateSegment(seg.id, { speakerId: e.target.value })
                              }
                              className="min-h-[32px] px-2 rounded-lg bg-[#0B0D14] border border-white/[0.08] text-[11px] text-[#D6DCF0] cursor-pointer"
                            >
                              {speakers.map((s) => (
                                <option key={s.id} value={s.id} className="bg-[#11131D]">
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          )}

                          <select
                            aria-label={`${t.emotionLabel} ${idx + 1}`}
                            value={seg.emotion || "neutral"}
                            onChange={(e) =>
                              onUpdateSegment(seg.id, {
                                emotion: e.target.value as EmotionType,
                              })
                            }
                            className="min-h-[32px] px-2 rounded-lg bg-[#0B0D14] border border-white/[0.08] text-[11px] text-[#D6DCF0] cursor-pointer"
                          >
                            {EMOTIONS.map((em) => (
                              <option key={em.id} value={em.id} className="bg-[#11131D]">
                                {uiLang === "fa" ? em.labelFa : em.labelEn}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={isLineLoading || !(seg.translatedText || seg.originalText).trim()}
                            onClick={() => onPreviewLine(seg.id)}
                            aria-label={`${t.previewLine} ${idx + 1}`}
                            className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                              isLinePlaying
                                ? "bg-[#7C5CFF]/25 border-[#7C5CFF] text-white"
                                : "bg-[#161926] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                            }`}
                          >
                            {isLineLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isLinePlaying ? (
                              <Square className="w-2.5 h-2.5 fill-current" />
                            ) : (
                              <Play className="w-2.5 h-2.5 fill-current" />
                            )}
                            <span>{t.previewLine}</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-xs sm:text-[13px] text-[#9CA3B8] leading-relaxed">
                        {seg.originalText}
                      </p>

                      <textarea
                        dir={targetLang.rtl ? "rtl" : "ltr"}
                        rows={2}
                        value={seg.translatedText ?? ""}
                        onChange={(e) =>
                          onUpdateSegment(seg.id, { translatedText: e.target.value })
                        }
                        placeholder={t.translatedLine}
                        aria-label={`${t.translatedLine} ${idx + 1}`}
                        className="w-full rounded-xl bg-[#0B0D14] border border-white/[0.1] focus:border-[#7C5CFF] px-3.5 py-2.5 text-sm text-white leading-relaxed resize-y"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Auto Dubbing Pipeline, Progress Bar, Languages, Voices, Speed & Background Separation */}
        <div className="lg:col-span-5 rounded-3xl bg-[#11131D] border border-white/[0.08] p-5 sm:p-6 space-y-6">
          <div className="space-y-3">
            <button
              type="button"
              disabled={isBusy || !project.hasAudio}
              onClick={onRunAutoDub}
              className="w-full min-h-[52px] px-5 rounded-2xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-[0_10px_28px_rgba(124,92,255,0.3)]"
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>
                {isBusy
                  ? `${progressPercent}%`
                  : project.dubbedVideoUrl
                  ? t.resyncDub
                  : t.runFullAutoDub}
              </span>
            </button>

            {/* Live Pipeline Progress Bar */}
            {(isBusy || progressPercent > 0) && !errorMessage && (
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
                    className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] transition-all duration-300"
                  />
                </div>
                {statusMessage && (
                  <p className="text-xs text-[#A5B4FC] leading-relaxed">{statusMessage}</p>
                )}
              </div>
            )}

            {/* Step-by-step buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isBusy || !project.hasAudio}
                onClick={onRunTranscribe}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                  hasTranscript
                    ? "bg-[#171B2E] border-[#3B82F6]/45 text-[#C7DCFF]"
                    : "bg-[#0B0D14] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                }`}
              >
                1. {t.stepTranscribe}
              </button>
              <button
                type="button"
                disabled={isBusy || !hasTranscript}
                onClick={onRunTranslate}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                  hasTranslation
                    ? "bg-[#171B2E] border-[#7C5CFF]/45 text-[#D6CCFF]"
                    : "bg-[#0B0D14] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                }`}
              >
                2. {t.stepTranslate}
              </button>
              <button
                type="button"
                disabled={isBusy || !hasTranslation}
                onClick={onRunDubSync}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                  project.dubbedVideoUrl
                    ? "bg-[#171B2E] border-[#7C5CFF]/60 text-white"
                    : "bg-[#0B0D14] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                }`}
              >
                3. {t.stepSynthesize}
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="px-3.5 py-3 rounded-xl bg-red-500/12 border border-red-500/30 text-xs text-red-200 leading-relaxed flex flex-col gap-2.5"
              >
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={onRunAutoDub}
                  className="self-start min-h-[34px] px-3 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 font-semibold cursor-pointer"
                >
                  {t.retryAction}
                </button>
              </div>
            )}

            {!project.hasAudio && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-200"
              >
                {t.noAudioTrackError}
              </div>
            )}
          </div>

          {/* Original & Target Language Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.07]">
            <div className="space-y-1.5">
              <label
                htmlFor="studio-source-lang"
                className="block text-xs font-medium text-[#9CA3B8]"
              >
                {t.sourceLanguageLabel}
              </label>
              <select
                id="studio-source-lang"
                disabled={isBusy}
                value={project.sourceLanguageHint || "auto"}
                onChange={(e) => onUpdateProject({ sourceLanguageHint: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D14] border border-white/[0.1] text-xs text-white cursor-pointer disabled:opacity-50"
              >
                {SOURCE_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-[#11131D]">
                    {uiLang === "fa" ? lang.nameFa : lang.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="studio-target-lang"
                className="block text-xs font-medium text-[#9CA3B8]"
              >
                {t.targetLanguageLabel}
              </label>
              <select
                id="studio-target-lang"
                disabled={isBusy}
                value={project.targetLanguageCode}
                onChange={(e) => onUpdateProject({ targetLanguageCode: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D14] border border-white/[0.1] text-xs text-white cursor-pointer disabled:opacity-50"
              >
                {DUB_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-[#11131D]">
                    {uiLang === "fa"
                      ? `${lang.nameFa} (${lang.nativeName})`
                      : `${lang.nameEn} — ${lang.nativeName}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Default Voice Gender + Actor + Tone */}
          <div className="space-y-3 pt-4 border-t border-white/[0.07]">
            <span className="block text-xs font-medium text-[#9CA3B8]">
              {t.voiceGenderLabel}
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.06]">
              {(["female", "male"] as VoiceGender[]).map((gender) => {
                const active = project.voiceGender === gender;
                return (
                  <button
                    key={gender}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      const firstVoice = AI_VOICES.find((v) => v.gender === gender);
                      onUpdateProject({
                        voiceGender: gender,
                        voiceId: firstVoice ? firstVoice.id : project.voiceId,
                      });
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#3B82F6] text-white"
                        : "text-[#9CA3B8] hover:text-white"
                    }`}
                  >
                    {gender === "female" ? t.female : t.male}
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-white/[0.06]">
              {filteredVoices.map((voice) => {
                const selected = project.voiceId === voice.id;
                const playing = previewingVoiceId === voice.id;
                const loading = loadingPreviewVoiceId === voice.id;
                return (
                  <div
                    key={voice.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUpdateProject({ voiceId: voice.id })}
                      className="flex-1 min-h-[42px] flex items-center gap-3 text-start cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selected
                            ? "border-[#7C5CFF] bg-[#7C5CFF]"
                            : "border-[#5D657C]"
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white truncate">
                          {uiLang === "fa" ? voice.nameFa : voice.nameEn}
                        </span>
                        <span className="block text-xs text-[#8A92AA] truncate">
                          {uiLang === "fa" ? voice.roleFa : voice.roleEn}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onPreviewVoice(voice.id, project.targetLanguageCode)}
                      aria-label={`${t.previewVoice} ${voice.nameEn}`}
                      className={`min-h-[38px] min-w-[38px] px-2.5 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer ${
                        playing
                          ? "bg-[#7C5CFF]/20 border-[#7C5CFF] text-white"
                          : "bg-[#161926] border-white/[0.08] text-[#B2B9CE] hover:text-white"
                      }`}
                    >
                      {loading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : playing ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {VOICE_TONES.map((tone) => {
                const active = project.toneStyle === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onUpdateProject({ toneStyle: tone.id as VoiceTone })}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-[#1F2438] text-white border border-[#7C5CFF]/70"
                        : "bg-[#0B0D14] text-[#9CA3B8] border border-white/[0.06] hover:text-white"
                    }`}
                  >
                    {uiLang === "fa" ? tone.labelFa : tone.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sync Speed, Volume & Background Audio Source Separation Mode */}
          <div className="space-y-4 pt-4 border-t border-white/[0.07]">
            <h3 className="text-xs font-semibold text-[#D6DCF0]">{t.audioMixTitle}</h3>

            <div className="space-y-1.5">
              <label
                htmlFor="bg-mode-select"
                className="block text-xs text-[#9CA3B8]"
              >
                {t.backgroundModeLabel}
              </label>
              <select
                id="bg-mode-select"
                disabled={isBusy}
                value={project.backgroundMode || "ducking"}
                onChange={(e) =>
                  onUpdateProject({ backgroundMode: e.target.value as BackgroundMode })
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D14] border border-white/[0.1] text-xs text-white cursor-pointer"
              >
                {BACKGROUND_MODES.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#11131D]">
                    {uiLang === "fa" ? m.labelFa : m.labelEn}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#8A92AA] leading-relaxed">
                {(() => {
                  const found =
                    BACKGROUND_MODES.find((m) => m.id === (project.backgroundMode || "ducking")) ||
                    BACKGROUND_MODES[0];
                  return uiLang === "fa" ? found.descFa : found.descEn;
                })()}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="voice-speed" className="text-[#9CA3B8]">
                  {t.voiceSpeedLabel}
                </label>
                <span className="font-mono-tabular text-white">
                  {(project.voiceSpeed || 1.0).toFixed(2)}×
                </span>
              </div>
              <input
                id="voice-speed"
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={project.voiceSpeed || 1.0}
                onChange={(e) =>
                  onUpdateProject({ voiceSpeed: parseFloat(e.target.value) })
                }
                className="w-full zinexo-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="dub-vol" className="text-[#9CA3B8]">
                  {t.dubbedVoiceVolume}
                </label>
                <span className="font-mono-tabular text-white">
                  {Math.round(project.dubbedVolume * 100)}%
                </span>
              </div>
              <input
                id="dub-vol"
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={project.dubbedVolume}
                onChange={(e) =>
                  onUpdateProject({ dubbedVolume: parseFloat(e.target.value) })
                }
                className="w-full zinexo-slider"
              />
            </div>

            {project.backgroundMode !== "mute" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="orig-vol" className="text-[#9CA3B8]">
                    {t.originalAmbientVolume}
                  </label>
                  <span className="font-mono-tabular text-white">
                    {Math.round(project.originalVolume * 100)}%
                  </span>
                </div>
                <input
                  id="orig-vol"
                  type="range"
                  min={0}
                  max={0.65}
                  step={0.05}
                  value={project.originalVolume}
                  onChange={(e) =>
                    onUpdateProject({ originalVolume: parseFloat(e.target.value) })
                  }
                  className="w-full zinexo-slider"
                />
              </div>
            )}

            <p className="pt-2 border-t border-white/[0.06] text-[11px] text-[#7F88A3] leading-relaxed">
              {t.qcSeparationNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
