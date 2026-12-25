export type UiLanguage = "en" | "fa";
export type VoiceGender = "female" | "male";
export type VoiceTone = "natural" | "cinematic" | "broadcast" | "energetic" | "calm";
export type EmotionType = "neutral" | "happy" | "sad" | "angry" | "excited" | "calm";
export type BackgroundMode = "ducking" | "stereo_mid_side" | "mute";
export type AppTab = "home" | "studio" | "voices" | "projects";
export type PipelineStage =
  | "idle"
  | "uploading"
  | "uploaded"
  | "transcribing"
  | "transcribed"
  | "translating"
  | "translated"
  | "dubbing"
  | "ready";

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface DetectedSpeaker {
  id: string;
  label: string;
  gender: VoiceGender;
  assignedVoiceId: VoiceOption["id"];
}

export interface DubSegment {
  id: string;
  startSec: number;
  endSec: number;
  speakerId: string;
  emotion: EmotionType;
  originalText: string;
  translatedText?: string;
  estimatedDurationSec?: number;
  durationFit?: "optimal" | "tight" | "long";
  words?: WordTiming[];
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

export interface SegmentTimingResult {
  id: string;
  actualStartSec: number;
  actualEndSec: number;
  appliedTempo: number;
  wasShifted: boolean;
  wasTrimmedRisk: boolean;
}

export interface SpeakerStem {
  speakerId: string;
  url: string;
}

export interface TargetLanguageOption {
  code: string;
  nameEn: string;
  nameFa: string;
  nativeName: string;
  rtl: boolean;
}

export interface VoiceOption {
  id: "Kore" | "Zephyr" | "Charon" | "Puck" | "Fenrir";
  gender: VoiceGender;
  nameEn: string;
  nameFa: string;
  roleEn: string;
  roleFa: string;
  bestForEn: string;
  bestForFa: string;
}

export interface DubProject {
  projectId: string;
  fileName: string;
  videoUrl: string;
  originalAudioUrl?: string;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
  hasAudio: boolean;
  audioChannels?: number;
  audioSampleRate?: number;
  sourceLufs?: number | null;
  sourcePeakDb?: number | null;
  fileSize: number;
  waveform: number[];
  sourceLanguageHint: string;
  sourceLanguageCode?: string;
  sourceLanguageName?: string;
  fullTranscript?: string;
  speakers: DetectedSpeaker[];
  segments: DubSegment[];
  targetLanguageCode: string;
  voiceId: VoiceOption["id"];
  voiceGender: VoiceGender;
  toneStyle: VoiceTone;
  voiceSpeed: number;
  backgroundMode: BackgroundMode;
  originalVolume: number;
  dubbedVolume: number;
  dubbedVideoUrl?: string;
  downloadUrl?: string;
  dubbedAudioUrl?: string;
  backgroundAudioUrl?: string;
  subtitlesUrl?: string;
  speakerStems?: SpeakerStem[];
  dubbedWaveform?: number[];
  dubbedFileSize?: number;
  qualityReport?: AudioQualityReport;
  timings?: SegmentTimingResult[];
  updatedAt: number;
}
