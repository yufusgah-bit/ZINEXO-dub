import type {
  AudioQualityReport,
  BackgroundMode,
  DetectedSpeaker,
  DubSegment,
  EmotionType,
  SegmentTimingResult,
  SpeakerStem,
  VoiceGender,
  VoiceOption,
  VoiceTone,
} from "../types/dubbing";

export interface UploadResponse {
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
}

export interface TranscribeResponse {
  sourceLanguageCode: string;
  sourceLanguageName: string;
  fullTranscript: string;
  speakers: DetectedSpeaker[];
  segments: DubSegment[];
  silencesDetected?: number;
}

export interface TranslateResponse {
  segments: DubSegment[];
}

export interface DubResponse {
  dubbedVideoUrl: string;
  downloadUrl: string;
  dubbedAudioUrl: string;
  backgroundAudioUrl?: string;
  subtitlesUrl?: string;
  speakerStems?: SpeakerStem[];
  dubbedWaveform: number[];
  durationSec: number;
  fileSize: number;
  width: number;
  height: number;
  fps: number;
  qualityReport: AudioQualityReport;
  timings: SegmentTimingResult[];
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(res.ok ? "Invalid server response." : `Server error (${res.status}).`);
  }
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : `Request failed (${res.status}).`
    );
  }
  return data as T;
}

export async function uploadVideoFile(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("video", file);
  const res = await fetch("/api/projects/upload", {
    method: "POST",
    body: form,
  });
  return parseJsonOrThrow<UploadResponse>(res);
}

export async function loadSampleVideoProject(): Promise<UploadResponse> {
  const res = await fetch("/api/projects/sample", {
    method: "POST",
  });
  return parseJsonOrThrow<UploadResponse>(res);
}

export async function transcribeProject(params: {
  projectId: string;
  sourceLanguageHint?: string;
  preferredVoiceGender?: VoiceGender;
  preferredVoiceId?: VoiceOption["id"];
}): Promise<TranscribeResponse> {
  const res = await fetch(`/api/projects/${encodeURIComponent(params.projectId)}/transcribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sourceLanguageHint: params.sourceLanguageHint || "auto",
      preferredVoiceGender: params.preferredVoiceGender || "female",
      preferredVoiceId: params.preferredVoiceId,
    }),
  });
  return parseJsonOrThrow<TranscribeResponse>(res);
}

export async function translateProject(params: {
  projectId: string;
  segments: DubSegment[];
  sourceLanguageName: string;
  targetLanguageName: string;
  targetLanguageCode: string;
  toneStyle: VoiceTone;
}): Promise<TranslateResponse> {
  const res = await fetch(`/api/projects/${encodeURIComponent(params.projectId)}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      segments: params.segments,
      sourceLanguageName: params.sourceLanguageName,
      targetLanguageName: params.targetLanguageName,
      targetLanguageCode: params.targetLanguageCode,
      toneStyle: params.toneStyle,
    }),
  });
  return parseJsonOrThrow<TranslateResponse>(res);
}

export async function previewSegmentAudio(params: {
  projectId: string;
  segmentId: string;
  text: string;
  targetLanguageCode: string;
  voice: VoiceOption["id"];
  toneStyle: VoiceTone;
  emotion: EmotionType;
}): Promise<{ audioDataUrl: string; durationSec: number }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(params.projectId)}/segments/${encodeURIComponent(
      params.segmentId
    )}/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: params.text,
        targetLanguageCode: params.targetLanguageCode,
        voice: params.voice,
        toneStyle: params.toneStyle,
        emotion: params.emotion,
      }),
    }
  );
  return parseJsonOrThrow<{ audioDataUrl: string; durationSec: number }>(res);
}

export async function generateDubbedVideoStream(
  params: {
    projectId: string;
    segments: DubSegment[];
    speakers: DetectedSpeaker[];
    targetLanguageCode: string;
    voice: VoiceOption["id"];
    toneStyle: VoiceTone;
    voiceSpeed: number;
    originalVolume: number;
    dubbedVolume: number;
    backgroundMode: BackgroundMode;
  },
  onProgress: (percent: number, message: string) => void
): Promise<DubResponse> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(params.projectId)}/dub?stream=1`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        segments: params.segments,
        speakers: params.speakers,
        targetLanguageCode: params.targetLanguageCode,
        voice: params.voice,
        toneStyle: params.toneStyle,
        voiceSpeed: params.voiceSpeed,
        originalVolume: params.originalVolume,
        dubbedVolume: params.dubbedVolume,
        backgroundMode: params.backgroundMode,
      }),
    }
  );

  if (!res.ok) {
    return parseJsonOrThrow<DubResponse>(res);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("Streaming response unavailable.");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: DubResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";

    for (const chunk of chunks) {
      const lines = chunk.split("\n");
      let eventType = "message";
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine) as Record<string, unknown>;
      if (eventType === "progress") {
        onProgress(
          typeof parsed.percent === "number" ? parsed.percent : 0,
          typeof parsed.message === "string" ? parsed.message : ""
        );
      } else if (eventType === "error") {
        throw new Error(
          typeof parsed.error === "string" ? parsed.error : "Dubbing pipeline error."
        );
      } else if (eventType === "done") {
        finalResult = parsed as unknown as DubResponse;
      }
    }
  }

  if (!finalResult) {
    throw new Error("Dubbing stream ended unexpectedly. Please retry.");
  }
  return finalResult;
}

export async function exportSrtFile(
  projectId: string,
  segments: DubSegment[],
  fileName: string
): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/export-srt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ segments, useOriginal: false }),
  });
  if (!res.ok) {
    throw new Error("Failed to export subtitles.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchVoicePreview(params: {
  voice: VoiceOption["id"];
  languageCode: string;
  toneStyle: VoiceTone;
  emotion?: EmotionType;
}): Promise<{ audioDataUrl: string }> {
  const res = await fetch("/api/voices/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ audioDataUrl: string }>(res);
}
