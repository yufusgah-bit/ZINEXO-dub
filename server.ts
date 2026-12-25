import "dotenv/config";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import {
  formatApiError,
  synthesizeSpeechWav,
  transcribeAndDiarize,
  translateDubSegmentsPro,
  type DetectedSpeaker,
  type EmotionType,
  type TranscriptSegment,
  type VoiceGender,
  type VoiceId,
} from "./server/gemini.ts";
import {
  assembleSampleClip,
  computeAudioWaveform,
  detectSpeechSilences,
  ensureWorkspaceDir,
  extractAudioTracks,
  inspectMediaFile,
  measureAudioLoudness,
  renderDubbedMp4Pro,
  resolveProjectDir,
  trimSilenceEdges,
  WORKSPACE_ROOT,
  type BackgroundMode,
} from "./server/media.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
ensureWorkspaceDir();

const SAMPLE_CLIP_CACHE = path.join(WORKSPACE_ROOT, "sample_creator_clip_v2.mp4");
const VOICE_PREVIEW_DIR = path.join(WORKSPACE_ROOT, "voice_previews");
fs.mkdirSync(VOICE_PREVIEW_DIR, { recursive: true });

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]{1,120}$/;

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const tmpDir = path.join(WORKSPACE_ROOT, "_uploads");
    fs.mkdirSync(tmpDir, { recursive: true });
    cb(null, tmpDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || ".mp4").toLowerCase() || ".mp4";
    const safeExt = /^\.[a-z0-9]{2,5}$/.test(ext) ? ext : ".mp4";
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("video/") || file.mimetype === "application/octet-stream") {
      cb(null, true);
    } else {
      cb(new Error("Please select a valid video file (MP4, MOV, WebM, MKV)."));
    }
  },
});

function findOriginalVideoFile(projectDir: string): string | null {
  if (!fs.existsSync(projectDir)) return null;
  const files = fs.readdirSync(projectDir);
  const found = files.find((f) => f.startsWith("original."));
  return found ? path.join(projectDir, found) : null;
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe % 1) * 1000) % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function buildSrtContent(segments: TranscriptSegment[], useOriginal = false): string {
  return segments
    .map((seg, idx) => {
      const text = (useOriginal ? seg.originalText : seg.translatedText || seg.originalText).trim();
      return `${idx + 1}\n${formatSrtTime(seg.startSec)} --> ${formatSrtTime(seg.endSec)}\n${text}\n`;
    })
    .join("\n");
}

const VOICE_PREVIEW_TEXTS: Record<string, string> = {
  "fa-IR": "سلام، این یک نمونه صدای هوش مصنوعی در استودیوی زینکسو داب برای دوبله طبیعی ویدیوهای شماست.",
  "fa-AF": "سلام، این یک نمونه صدای هوش مصنوعی در زینکسو داب است، برای دوبله بسیار خوب و طبیعی ویدیوهای شما.",
  "en-US": "Hello, this is a studio AI voice preview in ZINEXO DUB, ready to dub your videos naturally.",
  "ar-SA": "مرحباً، هذه عينة صوتية بالذكاء الاصطناعي في تطبيق زينكسو داب لدبلجة الفيديوهات باحترافية.",
  "tr-TR": "Merhaba, bu ZINEXO DUB stüdyosundan doğal yapay zeka dublaj sesi önizlemesidir.",
  "fr-FR": "Bonjour, ceci est un aperçu de voix naturelle dans ZINEXO DUB pour le doublage vidéo.",
  "es-ES": "Hola, esta es una muestra de voz natural en ZINEXO DUB para doblar tus videos.",
  "de-DE": "Hallo, dies ist eine natürliche Stimmvorschau in ZINEXO DUB für deine Videos.",
  "ja-JP": "こんにちは、ZINEXO DUBの自然なAI吹き替えボイスのプレビューです。",
  "ko-KR": "안녕하세요, ZINEXO DUB의 자연스러운 AI 더빙 음성 미리듣기입니다.",
  "ru-RU": "Привет, это образец естественного голоса ИИ в студии ZINEXO DUB для озвучки видео.",
  "hi-IN": "नमस्ते, यह ज़िनेक्सो डब स्टूडियो में आपकी वीडियो डबिंग के लिए प्राकृतिक एआई आवाज़ का नमूना है।",
};

function isValidBackgroundMode(val: unknown): val is BackgroundMode {
  return val === "ducking" || val === "stereo_mid_side" || val === "mute";
}

function sendSseEvent(res: express.Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // 1. Upload video from phone or desktop + lossless audio extraction + loudness check
  app.post("/api/projects/upload", upload.single("video"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No video file was uploaded." });
      }

      const projectId = `proj_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const projectDir = resolveProjectDir(projectId);
      const ext = path.extname(req.file.filename) || ".mp4";
      const originalFileName = `original${ext}`;
      const videoPath = path.join(projectDir, originalFileName);
      fs.renameSync(req.file.path, videoPath);

      const meta = await inspectMediaFile(videoPath);
      if (meta.durationSec <= 0) {
        return res.status(400).json({
          error: "Could not read video duration. Please choose another video file.",
        });
      }

      const masterWavPath = path.join(projectDir, "original_audio.wav");
      const speechMp3Path = path.join(projectDir, "source_audio.mp3");
      let waveform: number[] = Array.from({ length: 56 }, () => 0.14);
      let sourceLoudness = { integratedLufs: null as number | null, truePeakDb: null as number | null };

      if (meta.hasAudio) {
        await extractAudioTracks(videoPath, masterWavPath, speechMp3Path);
        waveform = await computeAudioWaveform(masterWavPath, 56);
        sourceLoudness = await measureAudioLoudness(masterWavPath);
      }

      return res.json({
        projectId,
        fileName: req.file.originalname || `video${ext}`,
        videoUrl: `/api/media/${projectId}/${originalFileName}`,
        originalAudioUrl: meta.hasAudio ? `/api/media/${projectId}/original_audio.wav` : undefined,
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
        fps: meta.fps,
        hasAudio: meta.hasAudio,
        audioChannels: meta.audioChannels,
        audioSampleRate: meta.audioSampleRate,
        fileSize: meta.fileSize,
        sourceLufs: sourceLoudness.integratedLufs,
        sourcePeakDb: sourceLoudness.truePeakDb,
        waveform,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Load real spoken-audio stereo sample MP4 clip (with subtle background music bed)
  app.post("/api/projects/sample", async (_req, res) => {
    try {
      if (!fs.existsSync(SAMPLE_CLIP_CACHE)) {
        const posterCandidates = [
          path.resolve(__dirname, "src/assets/images/sample_creator_frame_1798228158961.jpg"),
          path.resolve(__dirname, "dist/src/assets/images/sample_creator_frame_1798228158961.jpg"),
        ];
        const posterPath = posterCandidates.find((p) => fs.existsSync(p));
        if (!posterPath) {
          return res.status(500).json({ error: "Sample studio frame asset not found." });
        }

        const sampleScript =
          "Welcome to our creative studio! Every story deserves to be heard in every language, with natural emotion and crisp timing. Let's dub this clip and bring it to audiences worldwide.";
        const wavBuffer = await synthesizeSpeechWav(
          sampleScript,
          "en-US",
          "Puck",
          "cinematic",
          "excited"
        );
        const tempWav = path.join(WORKSPACE_ROOT, "sample_narration_v2.wav");
        fs.writeFileSync(tempWav, wavBuffer);

        await assembleSampleClip(posterPath, tempWav, SAMPLE_CLIP_CACHE);
      }

      const projectId = `proj_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const projectDir = resolveProjectDir(projectId);
      const videoPath = path.join(projectDir, "original.mp4");
      fs.copyFileSync(SAMPLE_CLIP_CACHE, videoPath);

      const meta = await inspectMediaFile(videoPath);
      const masterWavPath = path.join(projectDir, "original_audio.wav");
      const speechMp3Path = path.join(projectDir, "source_audio.mp3");
      await extractAudioTracks(videoPath, masterWavPath, speechMp3Path);
      const waveform = await computeAudioWaveform(masterWavPath, 56);
      const sourceLoudness = await measureAudioLoudness(masterWavPath);

      return res.json({
        projectId,
        fileName: "creator_studio_sample.mp4",
        videoUrl: `/api/media/${projectId}/original.mp4`,
        originalAudioUrl: `/api/media/${projectId}/original_audio.wav`,
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
        fps: meta.fps,
        hasAudio: meta.hasAudio,
        audioChannels: meta.audioChannels,
        audioSampleRate: meta.audioSampleRate,
        fileSize: meta.fileSize,
        sourceLufs: sourceLoudness.integratedLufs,
        sourcePeakDb: sourceLoudness.truePeakDb,
        waveform,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Speech Recognition + Speaker Diarization + Gender & Emotion Detection
  app.post("/api/projects/:projectId/transcribe", async (req, res) => {
    try {
      const projectDir = resolveProjectDir(req.params.projectId);
      const videoPath = findOriginalVideoFile(projectDir);
      if (!videoPath) {
        return res.status(404).json({
          error: "Video project not found on server. Please re-upload your video.",
        });
      }

      const {
        sourceLanguageHint = "auto",
        preferredVoiceGender = "female",
        preferredVoiceId,
      } = (req.body || {}) as {
        sourceLanguageHint?: string;
        preferredVoiceGender?: VoiceGender;
        preferredVoiceId?: VoiceId;
      };

      const meta = await inspectMediaFile(videoPath);
      if (!meta.hasAudio) {
        return res.status(400).json({
          error: "This video does not contain an audio track to transcribe.",
        });
      }

      const masterWavPath = path.join(projectDir, "original_audio.wav");
      const speechMp3Path = path.join(projectDir, "source_audio.mp3");
      if (!fs.existsSync(speechMp3Path) || !fs.existsSync(masterWavPath)) {
        await extractAudioTracks(videoPath, masterWavPath, speechMp3Path);
      }

      const silences = await detectSpeechSilences(speechMp3Path);
      const audioBase64 = fs.readFileSync(speechMp3Path).toString("base64");

      const result = await transcribeAndDiarize({
        audioBase64,
        mimeType: "audio/mp3",
        durationSec: meta.durationSec,
        silences,
        sourceLanguageHint,
        preferredVoiceGender,
        preferredVoiceId,
      });

      return res.json({
        ...result,
        silencesDetected: silences.length,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Intelligent context-aware & duration-adapted translation
  app.post("/api/projects/:projectId/translate", async (req, res) => {
    try {
      resolveProjectDir(req.params.projectId);
      const {
        segments,
        sourceLanguageName = "English",
        targetLanguageName = "Persian",
        targetLanguageCode = "fa-IR",
        toneStyle = "natural",
      } = req.body as {
        segments?: TranscriptSegment[];
        sourceLanguageName?: string;
        targetLanguageName?: string;
        targetLanguageCode?: string;
        toneStyle?: string;
      };

      if (!Array.isArray(segments) || segments.length === 0) {
        return res.status(400).json({
          error: "No transcript segments provided for translation.",
        });
      }

      const translated = await translateDubSegmentsPro({
        segments,
        sourceLanguageName,
        targetLanguageName,
        targetLanguageCode,
        toneStyle,
      });

      return res.json({ segments: translated });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Preview / regenerate a single dialogue line with its assigned speaker voice + emotion
  app.post("/api/projects/:projectId/segments/:segmentId/preview", async (req, res) => {
    try {
      const projectId = req.params.projectId;
      const segmentId = req.params.segmentId.replace(/[^a-zA-Z0-9_-]/g, "");
      if (!segmentId) {
        return res.status(400).json({ error: "Invalid segment id." });
      }
      const projectDir = resolveProjectDir(projectId);
      const {
        text,
        targetLanguageCode = "fa-IR",
        voice = "Kore",
        toneStyle = "natural",
        emotion = "neutral",
      } = req.body as {
        text?: string;
        targetLanguageCode?: string;
        voice?: string;
        toneStyle?: string;
        emotion?: EmotionType;
      };

      if (!text || !text.trim()) {
        return res.status(400).json({ error: "Segment text is empty." });
      }

      const rawWavBuf = await synthesizeSpeechWav(
        text.trim(),
        targetLanguageCode,
        voice,
        toneStyle,
        emotion
      );

      const synthDir = path.join(projectDir, "synth");
      fs.mkdirSync(synthDir, { recursive: true });
      const rawPath = path.join(synthDir, `${segmentId}_raw.wav`);
      const trimmedName = `${segmentId}_${Date.now()}.wav`;
      const trimmedPath = path.join(synthDir, trimmedName);

      fs.writeFileSync(rawPath, rawWavBuf);
      await trimSilenceEdges(rawPath, trimmedPath);
      fs.rmSync(rawPath, { force: true });

      const meta = await inspectMediaFile(trimmedPath);
      const audioBase64 = fs.readFileSync(trimmedPath).toString("base64");

      return res.json({
        audioDataUrl: `data:audio/wav;base64,${audioBase64}`,
        durationSec: meta.durationSec,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Multi-speaker TTS generation + Sync + Background Separation + Loudness QC + MP4 export
  // Supports live Server-Sent Events progress when ?stream=1 is passed.
  app.post("/api/projects/:projectId/dub", async (req, res) => {
    const wantStream = req.query.stream === "1" || req.headers.accept === "text/event-stream";

    if (wantStream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();
    }

    const emitProgress = (pct: number, step: string) => {
      if (wantStream) {
        sendSseEvent(res, "progress", { percent: pct, message: step });
      }
    };

    const fail = (status: number, message: string) => {
      if (wantStream) {
        sendSseEvent(res, "error", { error: message });
        return res.end();
      }
      return res.status(status).json({ error: message });
    };

    try {
      const projectId = req.params.projectId;
      const projectDir = resolveProjectDir(projectId);
      const videoPath = findOriginalVideoFile(projectDir);
      if (!videoPath) {
        return fail(404, "Video project not found on server. Please re-upload your video.");
      }

      const {
        segments,
        speakers = [],
        targetLanguageCode = "fa-IR",
        voice = "Kore",
        toneStyle = "natural",
        voiceSpeed = 1.0,
        originalVolume = 0.22,
        dubbedVolume = 1.0,
        backgroundMode = "ducking",
      } = req.body as {
        segments?: TranscriptSegment[];
        speakers?: DetectedSpeaker[];
        targetLanguageCode?: string;
        voice?: VoiceId;
        toneStyle?: string;
        voiceSpeed?: number;
        originalVolume?: number;
        dubbedVolume?: number;
        backgroundMode?: BackgroundMode;
      };

      if (!Array.isArray(segments) || segments.length === 0) {
        return fail(400, "No translated segments available for dubbing.");
      }

      const activeSegments = segments.filter(
        (s) => (s.translatedText || s.originalText || "").trim().length > 0
      );
      if (activeSegments.length === 0) {
        return fail(400, "Translated dialogue is empty.");
      }

      emitProgress(6, "Analyzing source video & audio streams...");

      const sourceMeta = await inspectMediaFile(videoPath);
      const masterWavPath = path.join(projectDir, "original_audio.wav");
      const speechMp3Path = path.join(projectDir, "source_audio.mp3");
      if (sourceMeta.hasAudio && !fs.existsSync(masterWavPath)) {
        await extractAudioTracks(videoPath, masterWavPath, speechMp3Path);
      }

      const speakerVoiceMap = new Map<string, VoiceId>();
      for (const spk of speakers) {
        if (spk.id && spk.assignedVoiceId) {
          speakerVoiceMap.set(spk.id, spk.assignedVoiceId);
        }
      }

      const synthDir = path.join(projectDir, "synth");
      fs.mkdirSync(synthDir, { recursive: true });

      const clips: Array<{
        id: string;
        speakerId: string;
        startSec: number;
        endSec: number;
        wavPath: string;
      }> = [];

      // Synthesize every line using its speaker's assigned male/female voice + line emotion
      for (let i = 0; i < activeSegments.length; i++) {
        const seg = activeSegments[i];
        const spokenText = (seg.translatedText || seg.originalText).trim();
        const segVoice = speakerVoiceMap.get(seg.speakerId) || voice;
        const segEmotion: EmotionType = seg.emotion || "neutral";

        const pct = Math.round(12 + (i / activeSegments.length) * 60);
        emitProgress(
          pct,
          `Synthesizing voice ${i + 1}/${activeSegments.length} (${segVoice} · ${segEmotion})...`
        );

        const rawWavBuf = await synthesizeSpeechWav(
          spokenText,
          targetLanguageCode,
          segVoice,
          toneStyle,
          segEmotion
        );
        const rawPath = path.join(synthDir, `seg_${i}_raw.wav`);
        const trimmedPath = path.join(synthDir, `seg_${i}_trimmed.wav`);
        fs.writeFileSync(rawPath, rawWavBuf);
        await trimSilenceEdges(rawPath, trimmedPath);
        fs.rmSync(rawPath, { force: true });

        clips.push({
          id: seg.id,
          speakerId: seg.speakerId || "spk_1",
          startSec: seg.startSec,
          endSec: seg.endSec,
          wavPath: trimmedPath,
        });
      }

      const stamp = Date.now();
      const dubAudioName = `dubbed_audio_${stamp}.wav`;
      const bgAudioName = `background_stem_${stamp}.wav`;
      const dubVideoName = `zinexo_dub_${stamp}.mp4`;
      const outputDubAudioPath = path.join(projectDir, dubAudioName);
      const outputBgAudioPath = path.join(projectDir, bgAudioName);
      const outputMp4Path = path.join(projectDir, dubVideoName);

      // Save latest translated SRT subtitles for download
      const srtName = `subtitles_${targetLanguageCode}.srt`;
      fs.writeFileSync(
        path.join(projectDir, srtName),
        "\uFEFF" + buildSrtContent(activeSegments, false),
        "utf-8"
      );

      const safeBgMode: BackgroundMode = isValidBackgroundMode(backgroundMode)
        ? backgroundMode
        : "ducking";

      const renderResult = await renderDubbedMp4Pro({
        projectDir,
        videoPath,
        masterAudioWavPath: sourceMeta.hasAudio && fs.existsSync(masterWavPath) ? masterWavPath : null,
        sourceMeta,
        clips,
        voiceSpeed: Number(voiceSpeed) || 1.0,
        originalVolume: Number(originalVolume),
        dubbedVolume: Number(dubbedVolume),
        backgroundMode: safeBgMode,
        outputDubAudioPath,
        outputBgAudioPath,
        outputMp4Path,
        onProgress: (pct, step) => emitProgress(pct, step),
      });

      const dubbedWaveform = await computeAudioWaveform(outputDubAudioPath, 56);

      const payload = {
        dubbedVideoUrl: `/api/media/${projectId}/${dubVideoName}`,
        downloadUrl: `/api/media/${projectId}/${dubVideoName}?download=1`,
        dubbedAudioUrl: `/api/media/${projectId}/${dubAudioName}`,
        backgroundAudioUrl: fs.existsSync(outputBgAudioPath)
          ? `/api/media/${projectId}/${bgAudioName}`
          : undefined,
        subtitlesUrl: `/api/media/${projectId}/${srtName}?download=1`,
        speakerStems: renderResult.speakerStemFiles.map((s) => ({
          speakerId: s.speakerId,
          url: `/api/media/${projectId}/${s.fileName}?download=1`,
        })),
        dubbedWaveform,
        durationSec: renderResult.mediaMeta.durationSec,
        fileSize: renderResult.mediaMeta.fileSize,
        width: renderResult.mediaMeta.width,
        height: renderResult.mediaMeta.height,
        fps: renderResult.mediaMeta.fps,
        qualityReport: renderResult.qualityReport,
        timings: renderResult.timings,
      };

      emitProgress(100, "Final MP4 ready.");

      if (wantStream) {
        sendSseEvent(res, "done", payload);
        return res.end();
      }
      return res.json(payload);
    } catch (err) {
      const formatted = formatApiError(err);
      return fail(formatted.status, formatted.message);
    }
  });

  // 7. Audition / preview Male & Female AI voices with optional emotion
  app.post("/api/voices/preview", async (req, res) => {
    try {
      const {
        voice = "Kore",
        languageCode = "fa-IR",
        toneStyle = "natural",
        emotion = "neutral",
      } = req.body as {
        voice?: string;
        languageCode?: string;
        toneStyle?: string;
        emotion?: EmotionType;
      };

      const safeKey = `${voice}_${languageCode}_${toneStyle}_${emotion}`.replace(
        /[^a-zA-Z0-9_-]/g,
        ""
      );
      const cachedWav = path.join(VOICE_PREVIEW_DIR, `${safeKey}.wav`);

      if (!fs.existsSync(cachedWav)) {
        const sampleText = VOICE_PREVIEW_TEXTS[languageCode] || VOICE_PREVIEW_TEXTS["en-US"];
        const wavBuf = await synthesizeSpeechWav(
          sampleText,
          languageCode,
          voice,
          toneStyle,
          emotion
        );
        fs.writeFileSync(cachedWav, wavBuf);
      }

      const audioBase64 = fs.readFileSync(cachedWav).toString("base64");
      return res.json({
        audioDataUrl: `data:audio/wav;base64,${audioBase64}`,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 8. Export translated SRT subtitle file directly from provided segments
  app.post("/api/projects/:projectId/export-srt", (req, res) => {
    try {
      resolveProjectDir(req.params.projectId);
      const { segments = [], useOriginal = false } = req.body as {
        segments?: TranscriptSegment[];
        useOriginal?: boolean;
      };
      if (!Array.isArray(segments) || segments.length === 0) {
        return res.status(400).json({ error: "No segments available to export." });
      }
      const srt = "\uFEFF" + buildSrtContent(segments, useOriginal);
      res.setHeader("Content-Type", "application/x-subrip; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="zinexo_subtitles.srt"`);
      return res.send(srt);
    } catch {
      return res.status(400).json({ error: "Unable to export subtitles." });
    }
  });

  // 9. Stream video/audio/SRT media with HTTP Range support + optional download header
  app.get("/api/media/:projectId/:filename", (req, res) => {
    try {
      const { projectId, filename } = req.params;
      if (!SAFE_FILENAME_RE.test(filename)) {
        return res.status(400).json({ error: "Invalid media filename." });
      }

      const projectDir = resolveProjectDir(projectId);
      const filePath = path.join(projectDir, filename);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: "Media file not found." });
      }

      const stat = fs.statSync(filePath);
      const ext = path.extname(filename).toLowerCase();
      const mimeMap: Record<string, string> = {
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
        ".mkv": "video/x-matroska",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".srt": "application/x-subrip; charset=utf-8",
      };
      const contentType = mimeMap[ext] || "application/octet-stream";

      if (req.query.download === "1") {
        const cleanName =
          typeof req.query.name === "string"
            ? req.query.name.replace(/[^a-zA-Z0-9._-]/g, "_")
            : filename;
        res.setHeader("Content-Disposition", `attachment; filename="${cleanName}"`);
        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Length", stat.size);
        return fs.createReadStream(filePath).pipe(res);
      }

      const range = req.headers.range;
      if (range) {
        const match = range.match(/bytes=(\d+)-(\d*)/);
        if (!match) {
          return res.status(416).end();
        }
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
        if (start >= stat.size || start > end) {
          return res.status(416).end();
        }
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
          "Content-Type": contentType,
        });
        return fs.createReadStream(filePath, { start, end }).pipe(res);
      }

      res.writeHead(200, {
        "Content-Length": stat.size,
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
      });
      return fs.createReadStream(filePath).pipe(res);
    } catch {
      return res.status(400).json({ error: "Unable to stream requested media." });
    }
  });

  // Vite middleware for dev, static dist for production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ZINEXO DUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
