import React, { useState } from "react";
import { Check, Loader2, Play, Square } from "lucide-react";
import { AI_VOICES, DUB_LANGUAGES } from "../data/catalog";
import type { TranslationStrings } from "../i18n/translations";
import type { UiLanguage, VoiceGender, VoiceOption } from "../types/dubbing";

interface VoicesViewProps {
  uiLang: UiLanguage;
  t: TranslationStrings;
  selectedVoiceId: VoiceOption["id"];
  auditionLangCode: string;
  onAuditionLangChange: (code: string) => void;
  onSelectVoice: (voice: VoiceOption) => void;
  previewingVoiceId: string | null;
  loadingPreviewVoiceId: string | null;
  onPreviewVoice: (voiceId: VoiceOption["id"], langCode: string) => void;
}

export const VoicesView: React.FC<VoicesViewProps> = ({
  uiLang,
  t,
  selectedVoiceId,
  auditionLangCode,
  onAuditionLangChange,
  onSelectVoice,
  previewingVoiceId,
  loadingPreviewVoiceId,
  onPreviewVoice,
}) => {
  const [filterGender, setFilterGender] = useState<"all" | VoiceGender>("all");

  const visibleVoices =
    filterGender === "all"
      ? AI_VOICES
      : AI_VOICES.filter((v) => v.gender === filterGender);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{t.voicesPageTitle}</h1>
          <p className="text-sm text-[#9CA3B8] leading-relaxed">{t.voicesPageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive Gender Filter Tabs */}
          <div className="flex items-center p-1 rounded-xl bg-[#11131D] border border-white/[0.08]">
            {(["all", "female", "male"] as const).map((g) => {
              const active = filterGender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setFilterGender(g)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-[#7C5CFF] text-white"
                      : "text-[#9CA3B8] hover:text-white"
                  }`}
                >
                  {g === "all" ? t.allVoices : g === "female" ? t.female : t.male}
                </button>
              );
            })}
          </div>

          {/* Preview Language Selector */}
          <select
            aria-label={t.auditionLanguage}
            value={auditionLangCode}
            onChange={(e) => onAuditionLangChange(e.target.value)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#11131D] border border-white/[0.1] text-xs font-medium text-white cursor-pointer"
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

      {/* Voice Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleVoices.map((voice) => {
          const isSelected = selectedVoiceId === voice.id;
          const isPlaying = previewingVoiceId === voice.id;
          const isLoading = loadingPreviewVoiceId === voice.id;

          return (
            <div
              key={voice.id}
              className={`rounded-2xl bg-[#11131D] border p-5 flex flex-col justify-between gap-5 transition-colors ${
                isSelected ? "border-[#7C5CFF]/70" : "border-white/[0.08]"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-white">
                    {uiLang === "fa" ? voice.nameFa : voice.nameEn}
                  </h2>
                  <span className="text-xs text-[#8A92AA]">
                    {voice.gender === "female" ? t.female : t.male}
                  </span>
                </div>
                <p className="text-sm text-[#C8CFE4]">
                  {uiLang === "fa" ? voice.roleFa : voice.roleEn}
                </p>
                <p className="text-xs text-[#8A92AA] leading-relaxed">
                  {uiLang === "fa" ? voice.bestForFa : voice.bestForEn}
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-3 border-t border-white/[0.07]">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onPreviewVoice(voice.id, auditionLangCode)}
                  className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isPlaying
                      ? "bg-[#3B82F6]/20 border-[#3B82F6] text-white"
                      : "bg-[#0B0D14] border-white/[0.1] text-[#D6DCF0] hover:border-[#3B82F6]/60"
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>
                    {isLoading
                      ? t.loadingPreview
                      : isPlaying
                      ? t.playingPreview
                      : t.previewVoice}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectVoice(voice)}
                  className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#7C5CFF] text-white"
                      : "bg-[#191D2E] text-[#D6DCF0] hover:bg-[#232840]"
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{isSelected ? t.selectedVoice : t.selectVoice}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
