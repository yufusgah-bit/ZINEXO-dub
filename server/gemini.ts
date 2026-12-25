import { GoogleGenAI } from "@google/genai";
import type { SilenceInterval } from "./media.ts";

const USER_AGENT_HEADERS = { "User-Agent": "aistudio-build" };

// Shared Gemini client for multimodal analysis, diarization, emotion & translation
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: USER_AGENT_HEADERS,
  },
});

// Dedicated v1beta Gemini client required for gemini-3.5-transcribe and gemini-3.8-flash-lite-tts
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: USER_AGENT_HEADERS,
  },
});

export type EmotionType = "neutral" | "happy" | "sad" | "angry" | "excited" | "calm";
export type VoiceGender = "female" | "male";
export type VoiceId = "Kore" | "Zephyr" | "Charon" | "Puck" | "Fenrir";

export interface DetectedSpeaker {
  id: string;
  label: string;
  gender: VoiceGender;
  assignedVoiceId: VoiceId;
}

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface TranscriptSegment {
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

export interface TranscriptionResult {
  sourceLanguageCode: string;
  sourceLanguageName: string;
  fullTranscript: string;
  speakers: DetectedSpeaker[];
  segments: TranscriptSegment[];
}

const TONE_DESCRIPTIONS: Record<string, string> = {
  natural: "Natural, warm, authentic conversational dubbing voice with clear studio diction",
  cinematic: "Cinematic, expressive film dubbing actor with dramatic clarity and rich pacing",
  broadcast: "Clear, authoritative broadcast presenter and documentary narrator",
  energetic: "Upbeat, engaging creator voice with lively rhythm and crisp articulation",
  calm: "Calm, measured, soothing voiceover tone with smooth pacing",
};

const EMOTION_DIRECTIONS: Record<EmotionType, string> = {
  neutral: "Balanced, clear, grounded emotional tone",
  happy: "Warm, smiling, joyful, uplifting happy tone",
  sad: "Soft, melancholic, empathetic, subdued sad tone",
  angry: "Firm, intense, frustrated, sharper emphatic angry tone",
  excited: "Bright, enthusiastic, energetic, thrilled excited tone",
  calm: "Relaxed, gentle, steady, reassuring calm tone",
};

const FEMALE_VOICES: VoiceId[] = ["Kore", "Zephyr"];
const MALE_VOICES: VoiceId[] = ["Charon", "Puck", "Fenrir"];

function pickDistinctVoice(
  gender: VoiceGender,
  usedVoices: Set<VoiceId>,
  fallbackVoice?: VoiceId
): VoiceId {
  const pool = gender === "female" ? FEMALE_VOICES : MALE_VOICES;
  const free = pool.find((v) => !usedVoices.has(v));
  if (free) {
    usedVoices.add(free);
    return free;
  }
  if (fallbackVoice && pool.includes(fallbackVoice)) return fallbackVoice;
  return pool[0];
}

function approximateWordTimings(text: string, startSec: number, endSec: number): WordTiming[] {
  const tokens = text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.4, endSec - startSec);
  const weights = tokens.map((t) => Math.max(1, t.replace(/[.,!?،؛؟]/g, "").length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = startSec;

  return tokens.map((word, idx) => {
    const portion = (weights[idx] / totalWeight) * totalDur;
    const wStart = Number(cursor.toFixed(2));
    const wEnd = Number(
      (idx === tokens.length - 1 ? endSec : Math.min(endSec, cursor + portion)).toFixed(2)
    );
    cursor += portion;
    return { word, startSec: wStart, endSec: Math.max(wStart + 0.05, wEnd) };
  });
}

export function estimateSpokenSeconds(text: string, langCode: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  // Characters/sec heuristics calibrated for natural dubbing cadence across scripts
  const charsPerSec = langCode.startsWith("fa") || langCode.startsWith("ar")
    ? 12.2
    : langCode.startsWith("ja") || langCode.startsWith("ko")
    ? 6.2
    : 14.0;
  const punctuationPauses = (clean.match(/[.!?،؛؟,]/g) || []).length * 0.14;
  return Number(Math.max(0.6, clean.length / charsPerSec + punctuationPauses).toFixed(2));
}

export function classifyDurationFit(
  estimatedSec: number,
  slotDurationSec: number
): "optimal" | "tight" | "long" {
  const safeSlot = Math.max(0.6, slotDurationSec);
  const ratio = estimatedSec / safeSlot;
  if (ratio <= 1.06) return "optimal";
  if (ratio <= 1.28) return "tight";
  return "long";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable =
        message.includes("429") ||
        message.includes("503") ||
        message.includes("500") ||
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("UNAVAILABLE") ||
        message.includes("fetch failed");
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await sleep(700 * Math.pow(2, attempt - 1));
    }
  }
  throw lastErr;
}

export function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message:
        "API key permission error. Please verify your API key in Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Free-tier rate limit reached on the AI service. Wait a few seconds and click Retry.",
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message:
        "GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.",
    };
  }
  return {
    status: 500,
    message: raw || "Unexpected AI processing error.",
  };
}

function normalizeEmotion(val?: string): EmotionType {
  const allowed = new Set<EmotionType>(["neutral", "happy", "sad", "angry", "excited", "calm"]);
  if (val && allowed.has(val as EmotionType)) return val as EmotionType;
  return "neutral";
}

function normalizeGender(val?: string): VoiceGender {
  return val === "male" ? "male" : "female";
}

/**
 * Step 2 & 3: Speech Recognition + Acoustic Pause Anchoring + Multimodal Speaker/Gender/Emotion Detection
 */
export async function transcribeAndDiarize(params: {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  silences: SilenceInterval[];
  sourceLanguageHint?: string;
  preferredVoiceGender?: VoiceGender;
  preferredVoiceId?: VoiceId;
}): Promise<TranscriptionResult> {
  const {
    audioBase64,
    mimeType,
    durationSec,
    silences,
    sourceLanguageHint = "auto",
    preferredVoiceGender = "female",
    preferredVoiceId,
  } = params;

  const hintText =
    sourceLanguageHint && sourceLanguageHint !== "auto"
      ? `The spoken language is likely ${sourceLanguageHint}. `
      : "";

  // 1) Verbatim Speech-to-Text via gemini-3.5-transcribe
  const transcribeInteraction = await withRetry(() =>
    audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: "text",
          text: `${hintText}Transcribe all spoken dialogue verbatim in its original script and language (do not transliterate Persian/Dari/Arabic into Latin). Preserve punctuation, natural sentences, names, and speaker turns. Do not translate.`,
        },
      ],
      store: false,
    })
  );

  const rawTranscript = (transcribeInteraction.output_text || "").trim();
  if (!rawTranscript) {
    throw new Error(
      "No clear speech was detected in this video. Please try a video with audible dialogue."
    );
  }

  // 2) Multimodal speaker diarization, gender detection, emotion classification & pause-aligned timing
  const safeDuration = Math.max(1, Number(durationSec.toFixed(2)));
  const maxSegments = Math.max(1, Math.min(18, Math.ceil(safeDuration / 3.0)));
  const silenceSummary =
    silences.length > 0
      ? silences
          .slice(0, 25)
          .map((s) => `[${s.startSec}s - ${s.endSec}s]`)
          .join(", ")
      : "none detected";

  const diarizationPrompt = `Listen carefully to the attached audio track AND use the reference verbatim transcript and acoustic pause markers below.
Video duration: ${safeDuration} seconds.
Acoustic silence intervals (from FFmpeg silencedetect): ${silenceSummary}.
Source language hint: ${sourceLanguageHint}.
Target segment count: 1 to ${maxSegments} natural spoken cues (1 sentence or short turn per cue; split immediately whenever the speaker changes).

Reference transcript:
${rawTranscript}

Tasks:
1. Identify the primary spoken language accurately (distinguish Dari fa-AF vs Iranian Persian fa-IR when audible).
2. Listen to pitch and vocal timbre to identify distinct speakers (spk_1, spk_2, etc.) and accurately label each speaker's gender as "male" or "female".
3. Align each dialogue cue's startSec and endSec smoothly with the actual audio speech boundaries and silence intervals without overlapping.
4. Classify each line's emotion from: "neutral", "happy", "sad", "angry", "excited", "calm".
Return strict JSON only.`;

  // Include raw audio when reasonably sized (< 12MB base64) so Gemini directly hears pitch/gender/emotion
  const includeAudioForDiarization = audioBase64.length < 12 * 1024 * 1024;
  const diarizationInput = includeAudioForDiarization
    ? [
        { type: "audio" as const, data: audioBase64, mime_type: mimeType },
        { type: "text" as const, text: diarizationPrompt },
      ]
    : diarizationPrompt;

  const analysisInteraction = await withRetry(() =>
    ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are an expert audio post-production supervisor specializing in speaker diarization, gender detection, emotion analysis, and frame-accurate dubbing cue timing. Return strict JSON matching the requested schema.",
      input: diarizationInput,
      generation_config: {
        thinking_level: "low",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            sourceLanguageCode: {
              type: "string",
              description: "BCP-47 code such as fa-IR, fa-AF, en-US, ar-SA, tr-TR, es-ES",
            },
            sourceLanguageName: {
              type: "string",
              description: "Language name e.g. Persian, Dari, English, Arabic",
            },
            speakers: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  label: { type: "string" },
                  gender: { type: "string", enum: ["male", "female"] },
                },
                required: ["id", "label", "gender"],
              },
            },
            segments: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  startSec: { type: "number" },
                  endSec: { type: "number" },
                  speakerId: { type: "string" },
                  emotion: {
                    type: "string",
                    enum: ["neutral", "happy", "sad", "angry", "excited", "calm"],
                  },
                  originalText: { type: "string" },
                },
                required: ["startSec", "endSec", "speakerId", "emotion", "originalText"],
              },
            },
          },
          required: ["sourceLanguageCode", "sourceLanguageName", "speakers", "segments"],
        },
      },
      store: false,
    })
  );

  const jsonText = (analysisInteraction.output_text || "{}").trim();
  const parsed = JSON.parse(jsonText) as {
    sourceLanguageCode?: string;
    sourceLanguageName?: string;
    speakers?: Array<{ id?: string; label?: string; gender?: string }>;
    segments?: Array<{
      startSec?: number;
      endSec?: number;
      speakerId?: string;
      emotion?: string;
      originalText?: string;
    }>;
  };

  // Normalize speakers and assign distinct male/female voices
  const usedVoices = new Set<VoiceId>();
  const rawSpeakers = Array.isArray(parsed.speakers) ? parsed.speakers : [];
  const speakers: DetectedSpeaker[] = [];

  if (rawSpeakers.length === 0) {
    const fallbackGender = normalizeGender(preferredVoiceGender);
    const chosenVoice = preferredVoiceId || pickDistinctVoice(fallbackGender, usedVoices);
    speakers.push({
      id: "spk_1",
      label: "Speaker 1",
      gender: fallbackGender,
      assignedVoiceId: chosenVoice,
    });
  } else {
    rawSpeakers.forEach((s, idx) => {
      const id = (s.id || `spk_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "") || `spk_${idx + 1}`;
      const gender = normalizeGender(s.gender);
      const assignedVoiceId =
        idx === 0 && preferredVoiceId && (gender === preferredVoiceGender || rawSpeakers.length === 1)
          ? (usedVoices.add(preferredVoiceId), preferredVoiceId)
          : pickDistinctVoice(gender, usedVoices, preferredVoiceId);

      speakers.push({
        id,
        label: (s.label || `Speaker ${idx + 1}`).trim(),
        gender,
        assignedVoiceId,
      });
    });
  }

  const validSpeakerIds = new Set(speakers.map((s) => s.id));
  const defaultSpeakerId = speakers[0].id;

  // Normalize segment timestamps so none overlap and all span within media duration
  const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
  const normalizedSegments: TranscriptSegment[] = [];

  if (rawSegments.length === 0) {
    normalizedSegments.push({
      id: "seg-1",
      startSec: 0,
      endSec: safeDuration,
      speakerId: defaultSpeakerId,
      emotion: "neutral",
      originalText: rawTranscript,
      words: approximateWordTimings(rawTranscript, 0, safeDuration),
    });
  } else {
    for (let i = 0; i < rawSegments.length; i++) {
      const seg = rawSegments[i];
      const text = (seg.originalText || "").trim();
      if (!text) continue;
      const prevEnd =
        normalizedSegments.length > 0
          ? normalizedSegments[normalizedSegments.length - 1].endSec
          : 0;
      const start = Math.max(prevEnd, Math.min(safeDuration - 0.35, Number(seg.startSec) || prevEnd));
      const rawEnd = Number(seg.endSec) || start + safeDuration / rawSegments.length;
      const end = Math.min(safeDuration, Math.max(start + 0.5, rawEnd));
      const speakerId =
        seg.speakerId && validSpeakerIds.has(seg.speakerId) ? seg.speakerId : defaultSpeakerId;

      normalizedSegments.push({
        id: `seg-${normalizedSegments.length + 1}`,
        startSec: Number(start.toFixed(2)),
        endSec: Number(end.toFixed(2)),
        speakerId,
        emotion: normalizeEmotion(seg.emotion),
        originalText: text,
        words: approximateWordTimings(text, Number(start.toFixed(2)), Number(end.toFixed(2))),
      });
    }
  }

  return {
    sourceLanguageCode: parsed.sourceLanguageCode || "en-US",
    sourceLanguageName: parsed.sourceLanguageName || "English",
    fullTranscript: rawTranscript,
    speakers,
    segments: normalizedSegments,
  };
}

/**
 * Step 4: Intelligent, context-aware, duration-adapted translation preserving names, tone, and emotion.
 */
export async function translateDubSegmentsPro(params: {
  segments: TranscriptSegment[];
  sourceLanguageName: string;
  targetLanguageName: string;
  targetLanguageCode: string;
  toneStyle: string;
}): Promise<TranscriptSegment[]> {
  const {
    segments,
    sourceLanguageName,
    targetLanguageName,
    targetLanguageCode,
    toneStyle,
  } = params;

  const toneDesc = TONE_DESCRIPTIONS[toneStyle] || TONE_DESCRIPTIONS.natural;

  const languageStyleRule =
    targetLanguageCode === "fa-AF"
      ? "For Dari (fa-AF), write natural, authentic spoken Afghan Persian (Dari) using familiar Kabul/Dari idioms and vocabulary (e.g. تشکر، بسیار خوب، ویدیو، چطور استین/هستید appropriate to tone), NOT formal bookish prose and NOT distinctly Iranian slang."
      : targetLanguageCode === "fa-IR"
      ? "For Persian (fa-IR), write fluent, modern, natural spoken Persian suitable for professional voiceover/dubbing (never literal or robotic phrasing)."
      : targetLanguageCode === "ar-SA"
      ? "For Arabic (ar-SA), write crisp, expressive Modern Standard broadcast Arabic suitable for studio dubbing."
      : `Write natural, idiomatic spoken ${targetLanguageName} that sounds like a native voice actor speaking to camera.`;

  const payload = segments.map((s) => ({
    id: s.id,
    speakerId: s.speakerId,
    emotion: s.emotion,
    slotDurationSec: Number(Math.max(0.6, s.endSec - s.startSec).toFixed(2)),
    targetMaxWords: Math.max(2, Math.round(Math.max(0.8, s.endSec - s.startSec) * 2.5)),
    originalText: s.originalText,
  }));

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: "gemini-helium",
      system_instruction: `You are an elite film dubbing adapter translating dialogue from ${sourceLanguageName} into ${targetLanguageName} (${targetLanguageCode}).
Strict dubbing rules:
1. Preserve exact meaning, speaker emotion, cultural nuance, proper names, and conversational expressions. NEVER produce literal or robotic word-for-word translation.
2. Adapt sentence length and syllable rhythm so the spoken ${targetLanguageName} line comfortably fits inside each cue's slotDurationSec (stay close to targetMaxWords when natural).
3. ${languageStyleRule}
4. Match the overall delivery style: ${toneDesc}.
5. Maintain consistency across consecutive cues and speakers.
6. Return every segment id with translatedText in strict JSON.`,
      input: JSON.stringify(payload),
      generation_config: {
        thinking_level: "low",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            translations: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  translatedText: { type: "string" },
                },
                required: ["id", "translatedText"],
              },
            },
          },
          required: ["translations"],
        },
      },
      store: false,
    })
  );

  const jsonText = (interaction.output_text || "{}").trim();
  const parsed = JSON.parse(jsonText) as {
    translations?: Array<{ id: string; translatedText: string }>;
  };

  const map = new Map<string, string>();
  for (const item of parsed.translations || []) {
    map.set(item.id, (item.translatedText || "").trim());
  }

  return segments.map((seg) => {
    const translatedText = map.get(seg.id) || seg.translatedText || seg.originalText;
    const slotDuration = Math.max(0.6, seg.endSec - seg.startSec);
    const estSec = estimateSpokenSeconds(translatedText, targetLanguageCode);
    return {
      ...seg,
      translatedText,
      estimatedDurationSec: estSec,
      durationFit: classifyDurationFit(estSec, slotDuration),
    };
  });
}

/**
 * Step 5: Emotional per-speaker TTS synthesis via gemini-3.8-flash-lite-tts (returns WAV 24kHz mono 16-bit).
 */
export async function synthesizeSpeechWav(
  text: string,
  targetLanguageCode: string,
  voice: string,
  toneStyle: string,
  emotion: EmotionType = "neutral"
): Promise<Buffer> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("Cannot synthesize empty speech text.");
  }

  const baseTone = TONE_DESCRIPTIONS[toneStyle] || TONE_DESCRIPTIONS.natural;
  const emotionDir = EMOTION_DIRECTIONS[emotion] || EMOTION_DIRECTIONS.neutral;
  const combinedStyle = `${baseTone}. Emotion: ${emotionDir}`;

  const validVoices = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);
  const safeVoice = validVoices.has(voice) ? voice : "Kore";

  // Map Dari fa-AF to fa-IR tag when sending explicit BCP-47 hint (with script-autodetect fallback)
  const apiLangCode =
    targetLanguageCode === "fa-AF" ? "fa-IR" : targetLanguageCode;

  const callTts = async (includeLanguage: boolean) => {
    const speechEntry: { voice: string; language?: string } = { voice: safeVoice };
    if (includeLanguage && apiLangCode) {
      speechEntry.language = apiLangCode;
    }

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: cleanText,
          annotations: [
            {
              type: "speech_metadata",
              style: combinedStyle,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [speechEntry],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("Voice synthesis returned no audio data.");
    }
    return Buffer.from(audio.data, "base64");
  };

  try {
    return await withRetry(() => callTts(true), 2);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("400") || msg.includes("INVALID_ARGUMENT") || msg.includes("language")) {
      return await withRetry(() => callTts(false), 2);
    }
    throw err;
  }
}
