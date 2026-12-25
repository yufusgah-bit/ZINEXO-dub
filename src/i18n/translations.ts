import type { UiLanguage } from "../types/dubbing";

export interface TranslationStrings {
  brand: string;
  navHome: string;
  navStudio: string;
  navVoices: string;
  navProjects: string;
  heroTitle: string;
  heroSubtitle: string;
  uploadTitle: string;
  uploadSubtitle: string;
  selectFromPhone: string;
  trySampleVideo: string;
  loadingSample: string;
  uploadingVideo: string;
  supportedFormats: string;
  quickSettingsTitle: string;
  sourceLanguageLabel: string;
  targetLanguageLabel: string;
  voiceGenderLabel: string;
  female: string;
  male: string;
  voiceProfileLabel: string;
  voiceToneLabel: string;
  startAutoDub: string;
  openStudio: string;
  workflowTitle: string;
  step1Title: string;
  step1Desc: string;
  step2Title: string;
  step2Desc: string;
  step3Title: string;
  step3Desc: string;
  step4Title: string;
  step4Desc: string;
  recentProjects: string;
  noProjectsTitle: string;
  noProjectsDesc: string;
  openProject: string;
  deleteProject: string;
  dubbedReady: string;
  draftStatus: string;
  studioEmptyTitle: string;
  studioEmptyDesc: string;
  chooseAnotherVideo: string;
  audioTrackDubbed: string;
  audioTrackOriginal: string;
  audioTrackBgStem: string;
  subtitlesOff: string;
  subtitlesDubbed: string;
  subtitlesOriginal: string;
  runFullAutoDub: string;
  stepTranscribe: string;
  stepTranslate: string;
  stepSynthesize: string;
  transcribingMsg: string;
  translatingMsg: string;
  dubbingMsg: string;
  syncCompleteMsg: string;
  retryAction: string;
  transcriptAndTranslation: string;
  detectedSource: string;
  detectedSpeakersTitle: string;
  speakerLabel: string;
  emotionLabel: string;
  originalLine: string;
  translatedLine: string;
  previewLine: string;
  fitOptimal: string;
  fitTight: string;
  fitLong: string;
  retranslateAll: string;
  resyncDub: string;
  audioMixTitle: string;
  dubbedVoiceVolume: string;
  voiceSpeedLabel: string;
  backgroundModeLabel: string;
  originalAmbientVolume: string;
  exportMp4: string;
  exportSrt: string;
  speakerStemsTitle: string;
  exportReadyTitle: string;
  exportReadyDesc: string;
  qcTitle: string;
  qcLoudness: string;
  qcPeak: string;
  qcSyncDelta: string;
  qcVideoMatch: string;
  qcPreserved: string;
  qcChanged: string;
  qcOverlaps: string;
  qcMaxSpeed: string;
  qcSeparationNote: string;
  previewVoice: string;
  playingPreview: string;
  loadingPreview: string;
  voicesPageTitle: string;
  voicesPageSubtitle: string;
  allVoices: string;
  selectedVoice: string;
  selectVoice: string;
  auditionLanguage: string;
  projectsPageTitle: string;
  projectsPageSubtitle: string;
  newDubProject: string;
  noAudioTrackError: string;
  durationLabel: string;
  resolutionLabel: string;
  sizeLabel: string;
}

export const TRANSLATIONS: Record<UiLanguage, TranslationStrings> = {
  en: {
    brand: "ZINEXO DUB",
    navHome: "Home",
    navStudio: "Studio",
    navVoices: "Voices",
    navProjects: "Projects",
    heroTitle: "Dub any phone video into natural voices",
    heroSubtitle:
      "Select a video from your Android gallery, detect speakers and emotions automatically, translate naturally into Persian, Dari, English, Arabic or other languages, and export a synced MP4.",
    uploadTitle: "Select Video from Phone",
    uploadSubtitle: "Tap to pick from Gallery or drop an MP4, MOV, or WebM clip here",
    selectFromPhone: "Choose Video",
    trySampleVideo: "Try Sample Clip",
    loadingSample: "Preparing sample video...",
    uploadingVideo: "Extracting lossless audio & analyzing...",
    supportedFormats: "MP4 · MOV · WebM · Up to 150 MB",
    quickSettingsTitle: "Dubbing Setup",
    sourceLanguageLabel: "Original Language",
    targetLanguageLabel: "Dubbing Language",
    voiceGenderLabel: "Preferred AI Voice Gender",
    female: "Female",
    male: "Male",
    voiceProfileLabel: "Voice Actor",
    voiceToneLabel: "Delivery Style",
    startAutoDub: "Auto Dub Now",
    openStudio: "Open in Studio",
    workflowTitle: "How ZINEXO DUB works",
    step1Title: "01. Extract & Analyze",
    step1Desc: "Preserves original video quality while extracting 48kHz audio and silence markers.",
    step2Title: "02. Recognize & Diarize",
    step2Desc: "Transcribes Persian, Dari, English, Arabic and detects each speaker's gender and emotion.",
    step3Title: "03. Translate & Voice",
    step3Desc: "Adapts lines to fit timing and synthesizes separate emotional AI voices per speaker.",
    step4Title: "04. Sync, Mix & QC",
    step4Desc: "Prevents overlaps, ducks/attenuates background audio, normalizes loudness, and exports MP4.",
    recentProjects: "Recent Projects",
    noProjectsTitle: "No dubbing projects yet",
    noProjectsDesc: "Upload a clip from your phone or load the sample video to begin.",
    openProject: "Open",
    deleteProject: "Remove",
    dubbedReady: "MP4 Ready",
    draftStatus: "In Progress",
    studioEmptyTitle: "Load a video to open the Dubbing Studio",
    studioEmptyDesc: "Pick a video from your device or start with the sample studio clip.",
    chooseAnotherVideo: "New Video",
    audioTrackDubbed: "Dubbed",
    audioTrackOriginal: "Original",
    audioTrackBgStem: "BG Stem",
    subtitlesOff: "CC Off",
    subtitlesDubbed: "Dub CC",
    subtitlesOriginal: "Orig CC",
    runFullAutoDub: "Auto Dub Video",
    stepTranscribe: "Transcribe",
    stepTranslate: "Translate",
    stepSynthesize: "Dub & Sync",
    transcribingMsg: "Detecting speakers, gender, emotions, and speech timestamps...",
    translatingMsg: "Adapting dialogue naturally to match speaking durations...",
    dubbingMsg: "Synthesizing speaker voices, syncing timeline & rendering MP4...",
    syncCompleteMsg: "Synchronized MP4 passed audio checks and is ready to export.",
    retryAction: "Retry",
    transcriptAndTranslation: "Speakers & Dialogue Script",
    detectedSource: "Detected",
    detectedSpeakersTitle: "Detected Speakers",
    speakerLabel: "Speaker",
    emotionLabel: "Emotion",
    originalLine: "Original",
    translatedLine: "Dubbed Script",
    previewLine: "Hear Line",
    fitOptimal: "Timing OK",
    fitTight: "Tight fit",
    fitLong: "Shorten line",
    retranslateAll: "Retranslate",
    resyncDub: "Re-sync Audio",
    audioMixTitle: "Sync, Speed & Background Mix",
    dubbedVoiceVolume: "AI Voice Volume",
    voiceSpeedLabel: "Base Voice Speed",
    backgroundModeLabel: "Background Audio Mode",
    originalAmbientVolume: "Background Level",
    exportMp4: "Export MP4",
    exportSrt: "SRT Subtitles",
    speakerStemsTitle: "Speaker Audio Stems",
    exportReadyTitle: "Synchronized MP4 Ready",
    exportReadyDesc: "Compare dubbed vs original audio above, download SRT subtitles, or save MP4.",
    qcTitle: "Audio Quality & Sync Report",
    qcLoudness: "Loudness",
    qcPeak: "True Peak",
    qcSyncDelta: "Duration Delta",
    qcVideoMatch: "Resolution / FPS",
    qcPreserved: "Preserved",
    qcChanged: "Re-encoded",
    qcOverlaps: "Overlaps",
    qcMaxSpeed: "Max Auto Tempo",
    qcSeparationNote:
      "Note: Neural mono vocal separation (e.g. Demucs / UVR) is not installed on this server runtime. Stereo Mid/Side suppression and smart sidechain ducking are active locally via FFmpeg.",
    previewVoice: "Preview",
    playingPreview: "Playing",
    loadingPreview: "Loading...",
    voicesPageTitle: "AI Voice Roster",
    voicesPageSubtitle:
      "Audition natural male and female dubbing voices in Persian, Dari, English, Arabic, and global languages.",
    allVoices: "All",
    selectedVoice: "Selected",
    selectVoice: "Use Voice",
    auditionLanguage: "Preview Language",
    projectsPageTitle: "Your Dubbing Projects",
    projectsPageSubtitle: "Reopen any recent dubbing session to edit lines, switch speakers, or export MP4.",
    newDubProject: "New Project",
    noAudioTrackError: "No audio track found in this video.",
    durationLabel: "Duration",
    resolutionLabel: "Resolution",
    sizeLabel: "Size",
  },
  fa: {
    brand: "ZINEXO DUB",
    navHome: "خانه",
    navStudio: "استودیو",
    navVoices: "صداها",
    navProjects: "پروژه‌ها",
    heroTitle: "دوبله هوشمند ویدیوهای گوشی با صدای طبیعی",
    heroSubtitle:
      "ویدیوی خود را از گالری اندروید انتخاب کنید، گویندگان و احساسات دیالوگ‌ها را خودکار تشخیص دهید، به فارسی، دری، انگلیسی، عربی و سایر زبان‌ها ترجمه کنید و MP4 هماهنگ دریافت نمایید.",
    uploadTitle: "انتخاب ویدیو از گوشی",
    uploadSubtitle: "برای انتخاب از گالری لمس کنید یا فایل MP4، MOV یا WebM را اینجا بکشید",
    selectFromPhone: "انتخاب ویدیو",
    trySampleVideo: "تست با ویدیو نمونه",
    loadingSample: "در حال آماده‌سازی ویدیو نمونه...",
    uploadingVideo: "در حال استخراج صدای باکیفیت و تحلیل...",
    supportedFormats: "MP4 · MOV · WebM · حداکثر ۱۵۰ مگابایت",
    quickSettingsTitle: "تنظیمات دوبله",
    sourceLanguageLabel: "زبان اصلی ویدیو",
    targetLanguageLabel: "زبان مقصد دوبله",
    voiceGenderLabel: "جنسیت پیش‌فرض گوینده",
    female: "زنانه",
    male: "مردانه",
    voiceProfileLabel: "انتخاب صدا",
    voiceToneLabel: "لحن اجرا",
    startAutoDub: "شروع دوبله خودکار",
    openStudio: "ورود به استودیو",
    workflowTitle: "مراحل دوبله در زینکسو داب",
    step1Title: "۰۱. استخراج و تحلیل صدا",
    step1Desc: "حفظ کیفیت اصلی ویدیو همراه با استخراج صدای ۴۸ کیلوهرتز و تشخیص سکوت‌ها.",
    step2Title: "۰۲. تشخیص گفتار و گوینده",
    step2Desc: "استخراج متن فارسی، دری، انگلیسی، عربی و تشخیص جنسیت و احساس هر گوینده.",
    step3Title: "۰۳. ترجمه و صداگذاری",
    step3Desc: "ترجمه روان هماهنگ با زمان و تولید صدای احساسی جداگانه برای هر گوینده.",
    step4Title: "۰۴. سینک، میکس و کنترل کیفیت",
    step4Desc: "جلوگیری از هم‌پوشانی، مدیریت صدای پس‌زمینه، استانداردسازی صدا و خروجی MP4.",
    recentProjects: "پروژه‌های اخیر",
    noProjectsTitle: "هنوز پروژه‌ای ثبت نشده است",
    noProjectsDesc: "یک ویدیو از گوشی انتخاب کنید یا ویدیو نمونه را برای شروع بارگذاری نمایید.",
    openProject: "باز کردن",
    deleteProject: "حذف",
    dubbedReady: "آماده دانلود MP4",
    draftStatus: "در حال ویرایش",
    studioEmptyTitle: "برای باز شدن استودیو، یک ویدیو انتخاب کنید",
    studioEmptyDesc: "ویدیویی از گوشی بارگذاری کنید یا ویدیو نمونه را امتحان کنید.",
    chooseAnotherVideo: "ویدیو جدید",
    audioTrackDubbed: "دوبله",
    audioTrackOriginal: "اصلی",
    audioTrackBgStem: "پس‌زمینه",
    subtitlesOff: "بدون زیرنویس",
    subtitlesDubbed: "زیرنویس دوبله",
    subtitlesOriginal: "متن اصلی",
    runFullAutoDub: "دوبله خودکار کامل",
    stepTranscribe: "تشخیص گوینده",
    stepTranslate: "ترجمه دیالوگ",
    stepSynthesize: "ساخت صدا و سینک",
    transcribingMsg: "در حال تشخیص گویندگان، جنسیت، احساسات و زمان‌بندی دیالوگ‌ها...",
    translatingMsg: "در حال ترجمه روان و تنظیم طول دیالوگ با زمان ویدیو...",
    dubbingMsg: "در حال ساخت صدای گویندگان، سینک تایم‌لاین و رندر MP4...",
    syncCompleteMsg: "فایل MP4 همگام‌سازی و بررسی کیفیت شده آماده دانلود است.",
    retryAction: "تلاش مجدد",
    transcriptAndTranslation: "گویندگان و متن دیالوگ‌ها",
    detectedSource: "زبان تشخیص‌داده‌شده",
    detectedSpeakersTitle: "گویندگان شناسایی‌شده",
    speakerLabel: "گوینده",
    emotionLabel: "احساس",
    originalLine: "متن اصلی",
    translatedLine: "متن دوبله (قابل ویرایش)",
    previewLine: "پخش خط",
    fitOptimal: "زمان مناسب",
    fitTight: "کمی فشرده",
    fitLong: "کوتاه کنید",
    retranslateAll: "ترجمه مجدد",
    resyncDub: "به‌روزرسانی سینک صدا",
    audioMixTitle: "سینک، سرعت و صدای پس‌زمینه",
    dubbedVoiceVolume: "بلندی صدای دوبله",
    voiceSpeedLabel: "سرعت پایه گوینده",
    backgroundModeLabel: "پردازش صدای پس‌زمینه",
    originalAmbientVolume: "بلندی صدای پس‌زمینه",
    exportMp4: "دانلود MP4",
    exportSrt: "زیرنویس SRT",
    speakerStemsTitle: "فایل صوتی جداگانه گویندگان",
    exportReadyTitle: "فایل MP4 همگام‌سازی آماده است",
    exportReadyDesc: "صدای دوبله و اصلی را مقایسه کنید، زیرنویس SRT بگیرید یا ویدیو MP4 را ذخیره نمایید.",
    qcTitle: "گزارش کیفیت و همگام‌سازی صدا",
    qcLoudness: "بلندی استاندارد",
    qcPeak: "حداکثر پیک",
    qcSyncDelta: "اختلاف زمان",
    qcVideoMatch: "کیفیت و فریم‌ریت",
    qcPreserved: "حفظ‌شده",
    qcChanged: "بازکدگذاری",
    qcOverlaps: "هم‌پوشانی",
    qcMaxSpeed: "حداکثر سرعت خودکار",
    qcSeparationNote:
      "توجه: جداسازی عصبی صدای تک‌کاناله (مانند Demucs / UVR) در این سرور نصب نیست. فیلتر استریو Mid/Side و Ducking هوشمند با FFmpeg به‌صورت واقعی فعال است.",
    previewVoice: "پخش نمونه",
    playingPreview: "در حال پخش",
    loadingPreview: "در حال ساخت...",
    voicesPageTitle: "کتابخانه صداهای هوشمند",
    voicesPageSubtitle:
      "صدای مردانه و زنانه مناسب ویدیوی خود را به زبان فارسی، دری، انگلیسی، عربی و سایر زبان‌ها بشنوید و انتخاب کنید.",
    allVoices: "همه صداها",
    selectedVoice: "انتخاب شده",
    selectVoice: "انتخاب این صدا",
    auditionLanguage: "زبان پخش نمونه",
    projectsPageTitle: "پروژه‌های دوبله شما",
    projectsPageSubtitle: "هر پروژه را دوباره باز کنید، گویندگان را عوض کنید، متن را ویرایش کنید یا MP4 بگیرید.",
    newDubProject: "پروژه جدید",
    noAudioTrackError: "در این ویدیو هیچ صدای قابل پردازشی پیدا نشد.",
    durationLabel: "مدت زمان",
    resolutionLabel: "کیفیت",
    sizeLabel: "حجم",
  },
};
