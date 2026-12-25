import type {
  BackgroundMode,
  EmotionType,
  TargetLanguageOption,
  VoiceOption,
  VoiceTone,
} from "../types/dubbing";

export const DUB_LANGUAGES: TargetLanguageOption[] = [
  { code: "fa-IR", nameEn: "Persian", nameFa: "فارسی", nativeName: "فارسی", rtl: true },
  { code: "fa-AF", nameEn: "Dari", nameFa: "دری", nativeName: "دری", rtl: true },
  { code: "en-US", nameEn: "English", nameFa: "انگلیسی", nativeName: "English", rtl: false },
  { code: "ar-SA", nameEn: "Arabic", nameFa: "عربی", nativeName: "العربية", rtl: true },
  { code: "tr-TR", nameEn: "Turkish", nameFa: "ترکی استانبولی", nativeName: "Türkçe", rtl: false },
  { code: "fr-FR", nameEn: "French", nameFa: "فرانسوی", nativeName: "Français", rtl: false },
  { code: "es-ES", nameEn: "Spanish", nameFa: "اسپانیایی", nativeName: "Español", rtl: false },
  { code: "de-DE", nameEn: "German", nameFa: "آلمانی", nativeName: "Deutsch", rtl: false },
  { code: "ru-RU", nameEn: "Russian", nameFa: "روسی", nativeName: "Русский", rtl: false },
  { code: "ja-JP", nameEn: "Japanese", nameFa: "ژاپنی", nativeName: "日本語", rtl: false },
  { code: "ko-KR", nameEn: "Korean", nameFa: "کره‌ای", nativeName: "한국어", rtl: false },
  { code: "hi-IN", nameEn: "Hindi", nameFa: "هندی", nativeName: "हिन्दी", rtl: false },
];

export const SOURCE_LANGUAGES: Array<{ code: string; nameEn: string; nameFa: string }> = [
  { code: "auto", nameEn: "Auto-detect", nameFa: "تشخیص خودکار" },
  ...DUB_LANGUAGES.map((l) => ({ code: l.code, nameEn: l.nameEn, nameFa: l.nameFa })),
];

export const AI_VOICES: VoiceOption[] = [
  {
    id: "Kore",
    gender: "female",
    nameEn: "Kore",
    nameFa: "کورا (نوا)",
    roleEn: "Clear Studio Broadcast",
    roleFa: "شفاف و استودیویی",
    bestForEn: "Tutorials, reels, documentaries",
    bestForFa: "آموزش، ریلز و مستند",
  },
  {
    id: "Zephyr",
    gender: "female",
    nameEn: "Zephyr",
    nameFa: "زفیر (دریا)",
    roleEn: "Expressive Modern Creator",
    roleFa: "رسا و مدرن",
    bestForEn: "Vlogs, lifestyle, storytelling",
    bestForFa: "ولاگ، داستان‌گویی و شبکه‌های اجتماعی",
  },
  {
    id: "Charon",
    gender: "male",
    nameEn: "Charon",
    nameFa: "کارون (کیارش)",
    roleEn: "Deep Cinematic Baritone",
    roleFa: "عمیق و سینمایی",
    bestForEn: "Trailers, cinema, narration",
    bestForFa: "تریلر، فیلم و روایت مستند",
  },
  {
    id: "Puck",
    gender: "male",
    nameEn: "Puck",
    nameFa: "پاک (آرش)",
    roleEn: "Warm Conversational",
    roleFa: "گرم و صمیمی",
    bestForEn: "Interviews, podcasts, explainers",
    bestForFa: "مصاحبه، پادکست و معرفی محصول",
  },
  {
    id: "Fenrir",
    gender: "male",
    nameEn: "Fenrir",
    nameFa: "فنریر (سینا)",
    roleEn: "Energetic Narrator",
    roleFa: "پرانرژی و گوینده",
    bestForEn: "Tech reviews, sports, shorts",
    bestForFa: "بررسی فناوری، ورزشی و ویدیوی کوتاه",
  },
];

export const VOICE_TONES: Array<{ id: VoiceTone; labelEn: string; labelFa: string }> = [
  { id: "natural", labelEn: "Natural", labelFa: "طبیعی" },
  { id: "cinematic", labelEn: "Cinematic", labelFa: "سینمایی" },
  { id: "broadcast", labelEn: "Broadcast", labelFa: "خبری و مستند" },
  { id: "energetic", labelEn: "Energetic", labelFa: "پرانرژی" },
  { id: "calm", labelEn: "Calm", labelFa: "آرام" },
];

export const EMOTIONS: Array<{ id: EmotionType; labelEn: string; labelFa: string }> = [
  { id: "neutral", labelEn: "Neutral", labelFa: "عادی" },
  { id: "happy", labelEn: "Happy", labelFa: "شاد" },
  { id: "excited", labelEn: "Excited", labelFa: "هیجانی" },
  { id: "calm", labelEn: "Calm", labelFa: "آرام" },
  { id: "sad", labelEn: "Sad", labelFa: "غمگین" },
  { id: "angry", labelEn: "Angry", labelFa: "عصبانی" },
];

export const BACKGROUND_MODES: Array<{
  id: BackgroundMode;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
}> = [
  {
    id: "ducking",
    labelEn: "Smart Ducking",
    labelFa: "کاهش هوشمند (Ducking)",
    descEn: "Keeps original music/SFX and lowers it smoothly during dubbed speech.",
    descFa: "موسیقی و افکت‌های اصلی را حفظ کرده و هنگام صحبت دوبله به‌صورت نرم کم می‌کند.",
  },
  {
    id: "stereo_mid_side",
    labelEn: "Stereo Vocal Cut",
    labelFa: "حذف صدای مرکزی (استریو)",
    descEn: "FFmpeg Mid/Side filter attenuates centered vocals in stereo videos.",
    descFa: "فیلتر استریو Mid/Side صدای خواننده/گوینده مرکزی را کاهش می‌دهد و موسیقی استریو را نگه می‌دارد.",
  },
  {
    id: "mute",
    labelEn: "Dub Only (Mute)",
    labelFa: "فقط صدای دوبله",
    descEn: "Replaces the original audio completely with clean AI dubbing.",
    descFa: "صدای اصلی ویدیو را کاملاً حذف کرده و فقط دوبله هوشمند قرار می‌دهد.",
  },
];

export function getLanguageByCode(code: string): TargetLanguageOption {
  return DUB_LANGUAGES.find((l) => l.code === code) || DUB_LANGUAGES[0];
}

export function getVoiceById(id: string): VoiceOption {
  return AI_VOICES.find((v) => v.id === id) || AI_VOICES[0];
}
