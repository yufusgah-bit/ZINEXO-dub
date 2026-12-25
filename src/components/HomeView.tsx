import React, { useRef, useState } from "react";
import {
  ChevronRight,
  Film,
  Loader2,
  Play,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import {
  AI_VOICES,
  DUB_LANGUAGES,
  SOURCE_LANGUAGES,
  VOICE_TONES,
  getLanguageByCode,
} from "../data/catalog";
import type { TranslationStrings } from "../i18n/translations";
import type {
  DubProject,
  UiLanguage,
  VoiceGender,
  VoiceOption,
  VoiceTone,
} from "../types/dubbing";
import { formatFileSize, formatTimecode } from "../utils/storage";

interface HomeViewProps {
  uiLang: UiLanguage;
  t: TranslationStrings;
  sourceLangCode: string;
  onSourceLangChange: (code: string) => void;
  targetLangCode: string;
  onTargetLangChange: (code: string) => void;
  voiceGender: VoiceGender;
  onVoiceGenderChange: (gender: VoiceGender) => void;
  selectedVoiceId: VoiceOption["id"];
  onSelectVoice: (voiceId: VoiceOption["id"]) => void;
  toneStyle: VoiceTone;
  onToneChange: (tone: VoiceTone) => void;
  isUploading: boolean;
  isLoadingSample: boolean;
  uploadError: string | null;
  onUploadFile: (file: File) => void;
  onLoadSample: () => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: VoiceOption["id"], langCode: string) => void;
  recentProjects: DubProject[];
  onOpenProject: (project: DubProject) => void;
}

const STUDIO_BACKDROP = "/src/assets/images/hero_dubbing_studio_1798228157551.jpg";
const SAMPLE_THUMB = "/src/assets/images/sample_creator_frame_1798228158961.jpg";

export const HomeView: React.FC<HomeViewProps> = ({
  uiLang,
  t,
  sourceLangCode,
  onSourceLangChange,
  targetLangCode,
  onTargetLangChange,
  voiceGender,
  onVoiceGenderChange,
  selectedVoiceId,
  onSelectVoice,
  toneStyle,
  onToneChange,
  isUploading,
  isLoadingSample,
  uploadError,
  onUploadFile,
  onLoadSample,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
  recentProjects,
  onOpenProject,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [sampleImgFailed, setSampleImgFailed] = useState(false);

  const filteredVoices = AI_VOICES.filter((v) => v.gender === voiceGender);

  const handleFilePicked = (file?: File | null) => {
    if (!file) return;
    onUploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFilePicked(file);
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Main 2-Column Hero + Quick Dubbing Setup */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Hero Heading + Android Phone Video Upload Stage */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl bg-[#11131D] border border-white/[0.08] overflow-hidden relative">
          {/* Atmospheric studio visual with measured dark contrast scrim */}
          <div className="relative p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
            {!heroImgFailed && (
              <img
                src={STUDIO_BACKDROP}
                alt="Dark voiceover dubbing studio console"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none select-none"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#090A0F]/80 via-[#11131D]/88 to-[#11131D] pointer-events-none"
            />

            <div className="relative z-10 space-y-3 max-w-xl">
              <h1 className="text-[1.85rem] sm:text-[2.45rem] font-bold leading-[1.18] tracking-tight text-white">
                {t.heroTitle}
              </h1>
              <p className="text-[15px] leading-relaxed text-[#B2B9CE]">
                {t.heroSubtitle}
              </p>
            </div>

            {/* Interactive Phone Video Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative z-10 rounded-2xl border border-dashed p-5 sm:p-6 transition-colors ${
                isDragging
                  ? "border-[#7C5CFF] bg-[#7C5CFF]/10"
                  : "border-white/[0.16] bg-[#0B0D14]/80 backdrop-blur-sm"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  handleFilePicked(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="hidden"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/30 flex items-center justify-center shrink-0 text-[#9B82FF]">
                    {isUploading ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : (
                      <Upload className="w-6 h-6" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-white">
                      {isUploading ? t.uploadingVideo : t.uploadTitle}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#9CA3B8] leading-relaxed">
                      {t.uploadSubtitle}
                    </p>
                  </div>
                </div>

                {/* Primary Single Dominant CTA */}
                <button
                  type="button"
                  disabled={isUploading || isLoadingSample}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] hover:brightness-110 text-white text-sm font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-[0_8px_24px_rgba(124,92,255,0.28)]"
                >
                  <Film className="w-4 h-4" />
                  <span>{t.selectFromPhone}</span>
                </button>
              </div>

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#8A92AA] tabular-nums">{t.supportedFormats}</p>

                {/* Real Spoken Sample Video Launcher */}
                <button
                  type="button"
                  disabled={isUploading || isLoadingSample}
                  onClick={onLoadSample}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161926] hover:bg-[#1D2133] border border-white/[0.1] text-xs font-medium text-[#D6DCF0] flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {!sampleImgFailed && (
                    <img
                      src={SAMPLE_THUMB}
                      alt="Sample studio clip preview"
                      referrerPolicy="no-referrer"
                      onError={() => setSampleImgFailed(true)}
                      className="w-7 h-5 rounded object-cover shrink-0"
                    />
                  )}
                  {isLoadingSample ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3B82F6]" />
                      <span>{t.loadingSample}</span>
                    </>
                  ) : (
                    <span>{t.trySampleVideo}</span>
                  )}
                </button>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="mt-4 px-3.5 py-2.5 rounded-xl bg-red-500/12 border border-red-500/30 text-xs text-red-200"
                >
                  {uploadError}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Dubbing Preferences (Language, Gender, Voice Actor, Style) */}
        <div className="lg:col-span-5 rounded-3xl bg-[#11131D] border border-white/[0.08] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">{t.quickSettingsTitle}</h2>
              <span className="text-xs text-[#8A92AA]">
                {uiLang === "fa"
                  ? getLanguageByCode(targetLangCode).nameFa
                  : getLanguageByCode(targetLangCode).nameEn}
              </span>
            </div>

            {/* Source Language Selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="home-source-lang"
                className="block text-xs font-medium text-[#9CA3B8]"
              >
                {t.sourceLanguageLabel}
              </label>
              <select
                id="home-source-lang"
                value={sourceLangCode}
                onChange={(e) => onSourceLangChange(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.1] text-sm text-[#F1F3FA] focus:border-[#7C5CFF] cursor-pointer"
              >
                {SOURCE_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-[#11131D]">
                    {uiLang === "fa" ? lang.nameFa : lang.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {/* Target Language Quick Segmented Bar + Full Language Select */}
            <div className="space-y-2.5">
              <label
                htmlFor="home-target-lang"
                className="block text-xs font-medium text-[#9CA3B8]"
              >
                {t.targetLanguageLabel}
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.06]">
                {DUB_LANGUAGES.slice(0, 4).map((lang) => {
                  const active = targetLangCode === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => onTargetLangChange(lang.code)}
                      className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? "bg-[#7C5CFF] text-white shadow-sm"
                          : "text-[#9CA3B8] hover:text-white"
                      }`}
                    >
                      {lang.nativeName}
                    </button>
                  );
                })}
              </div>
              <select
                id="home-target-lang"
                value={targetLangCode}
                onChange={(e) => onTargetLangChange(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.1] text-sm text-[#F1F3FA] focus:border-[#7C5CFF] cursor-pointer"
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

            {/* Voice Gender Toggle: Female / Male */}
            <div className="space-y-2.5 pt-1 border-t border-white/[0.06]">
              <span className="block text-xs font-medium text-[#9CA3B8]">
                {t.voiceGenderLabel}
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.06]">
                {(["female", "male"] as VoiceGender[]).map((gender) => {
                  const active = voiceGender === gender;
                  return (
                    <button
                      key={gender}
                      type="button"
                      onClick={() => onVoiceGenderChange(gender)}
                      className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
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

              {/* Voice Actor Rows with Real Audio Preview */}
              <div className="divide-y divide-white/[0.06]">
                {filteredVoices.map((voice) => {
                  const isSelected = selectedVoiceId === voice.id;
                  const isPlaying = previewingVoiceId === voice.id;
                  const isLoading = loadingPreviewVoiceId === voice.id;

                  return (
                    <div
                      key={voice.id}
                      className={`py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? "text-white" : "text-[#B2B9CE]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectVoice(voice.id)}
                        className="flex-1 min-h-[44px] flex items-center gap-3 text-start cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "border-[#7C5CFF] bg-[#7C5CFF]"
                              : "border-[#5D657C]"
                          }`}
                        >
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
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
                        disabled={isLoading}
                        onClick={() => onPreviewVoice(voice.id, targetLangCode)}
                        aria-label={`${t.previewVoice} ${voice.nameEn}`}
                        className={`min-h-[40px] min-w-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                          isPlaying
                            ? "bg-[#7C5CFF]/20 border-[#7C5CFF] text-white"
                            : "bg-[#161926] border-white/[0.08] text-[#B2B9CE] hover:text-white hover:border-[#3B82F6]/60"
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isPlaying ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span className="hidden sm:inline">
                          {isPlaying ? t.playingPreview : t.previewVoice}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Delivery Style Selector */}
            <div className="space-y-2 pt-1 border-t border-white/[0.06]">
              <span className="block text-xs font-medium text-[#9CA3B8]">
                {t.voiceToneLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_TONES.map((tone) => {
                  const active = toneStyle === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onToneChange(tone.id)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
          </div>
        </div>
      </section>

      {/* Clean 4-Step Workflow Strip (Editorial numbering, zero pill clutter) */}
      <section aria-labelledby="workflow-heading" className="space-y-4">
        <h2 id="workflow-heading" className="text-base sm:text-lg font-semibold text-white">
          {t.workflowTitle}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: t.step1Title, desc: t.step1Desc },
            { title: t.step2Title, desc: t.step2Desc },
            { title: t.step3Title, desc: t.step3Desc },
            { title: t.step4Title, desc: t.step4Desc },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl bg-[#11131D] border border-white/[0.07] p-5 space-y-2"
            >
              <h3 className="text-sm font-semibold text-white">{item.title}</h3>
              <p className="text-xs sm:text-[13px] leading-relaxed text-[#9CA3B8]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Projects Strip (Mobile interactive tap rows) */}
      {recentProjects.length > 0 && (
        <section aria-labelledby="recent-heading" className="space-y-3">
          <h2 id="recent-heading" className="text-base sm:text-lg font-semibold text-white">
            {t.recentProjects}
          </h2>
          <div className="rounded-2xl bg-[#11131D] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
            {recentProjects.slice(0, 4).map((proj) => {
              const lang = getLanguageByCode(proj.targetLanguageCode);
              return (
                <button
                  key={proj.projectId}
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="w-full min-h-[64px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors text-start cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#171B2C] border border-white/[0.07] flex items-center justify-center shrink-0 text-[#7C5CFF]">
                      <Volume2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {proj.fileName}
                      </p>
                      <p className="text-xs text-[#8A92AA] flex items-center gap-2 flex-wrap tabular-nums">
                        <span>{uiLang === "fa" ? lang.nameFa : lang.nameEn}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimecode(proj.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(proj.dubbedFileSize || proj.fileSize)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={proj.dubbedVideoUrl ? "text-[#9B82FF]" : "text-[#8A92AA]"}>
                          {proj.dubbedVideoUrl ? t.dubbedReady : t.draftStatus}
                        </span>
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#6C748C] shrink-0 rtl:rotate-180" />
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
