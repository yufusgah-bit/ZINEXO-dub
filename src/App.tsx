import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "./components/AppShell";
import { HomeView } from "./components/HomeView";
import { ProjectsView } from "./components/ProjectsView";
import { StudioView } from "./components/StudioView";
import { VoicesView } from "./components/VoicesView";
import { AI_VOICES, getLanguageByCode } from "./data/catalog";
import { TRANSLATIONS } from "./i18n/translations";
import {
  exportSrtFile,
  fetchVoicePreview,
  generateDubbedVideoStream,
  loadSampleVideoProject,
  previewSegmentAudio,
  transcribeProject,
  translateProject,
  uploadVideoFile,
  type UploadResponse,
} from "./services/dubApi";
import type {
  AppTab,
  DetectedSpeaker,
  DubProject,
  EmotionType,
  PipelineStage,
  UiLanguage,
  VoiceGender,
  VoiceOption,
  VoiceTone,
} from "./types/dubbing";
import {
  loadSavedProjects,
  loadUiLanguage,
  saveProjects,
  saveUiLanguage,
} from "./utils/storage";

export function App() {
  const [uiLang, setUiLang] = useState<UiLanguage>(() => loadUiLanguage());
  const [activeTab, setActiveTab] = useState<AppTab>("home");

  // Default Home quick-setup preferences
  const [sourceLangCode, setSourceLangCode] = useState<string>("auto");
  const [targetLangCode, setTargetLangCode] = useState<string>("fa-IR");
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("female");
  const [selectedVoiceId, setSelectedVoiceId] = useState<VoiceOption["id"]>("Kore");
  const [toneStyle, setToneStyle] = useState<VoiceTone>("natural");

  // Projects & active Studio state
  const [projects, setProjects] = useState<DubProject[]>(() => loadSavedProjects());
  const [activeProject, setActiveProject] = useState<DubProject | null>(null);
  const [stage, setStage] = useState<PipelineStage>("idle");
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Upload & sample loading states
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Audio preview playback
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [loadingPreviewVoiceId, setLoadingPreviewVoiceId] = useState<string | null>(null);
  const [previewingLineId, setPreviewingLineId] = useState<string | null>(null);
  const [loadingLineId, setLoadingLineId] = useState<string | null>(null);

  const t = TRANSLATIONS[uiLang];

  useEffect(() => {
    document.documentElement.dir = uiLang === "fa" ? "rtl" : "ltr";
    document.documentElement.lang = uiLang;
    saveUiLanguage(uiLang);
  }, [uiLang]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    return () => {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
        audioPreviewRef.current = null;
      }
    };
  }, []);

  const stopAnyPreview = () => {
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
    }
    setPreviewingVoiceId(null);
    setPreviewingLineId(null);
  };

  const upsertProject = useCallback((updated: DubProject) => {
    setActiveProject(updated);
    setProjects((prev) => {
      const rest = prev.filter((p) => p.projectId !== updated.projectId);
      return [updated, ...rest].slice(0, 12);
    });
  }, []);

  const initializeUploadedProject = useCallback(
    (res: UploadResponse) => {
      const nextProject: DubProject = {
        projectId: res.projectId,
        fileName: res.fileName,
        videoUrl: res.videoUrl,
        originalAudioUrl: res.originalAudioUrl,
        durationSec: res.durationSec,
        width: res.width,
        height: res.height,
        fps: res.fps,
        hasAudio: res.hasAudio,
        audioChannels: res.audioChannels,
        audioSampleRate: res.audioSampleRate,
        sourceLufs: res.sourceLufs,
        sourcePeakDb: res.sourcePeakDb,
        fileSize: res.fileSize,
        waveform: res.waveform,
        sourceLanguageHint: sourceLangCode,
        speakers: [],
        segments: [],
        targetLanguageCode: targetLangCode,
        voiceId: selectedVoiceId,
        voiceGender,
        toneStyle,
        voiceSpeed: 1.0,
        backgroundMode: "ducking",
        originalVolume: 0.22,
        dubbedVolume: 1.0,
        updatedAt: Date.now(),
      };
      upsertProject(nextProject);
      setStage("uploaded");
      setProgressPercent(0);
      setStatusMessage(null);
      setErrorMessage(null);
      setActiveTab("studio");
    },
    [sourceLangCode, targetLangCode, selectedVoiceId, voiceGender, toneStyle, upsertProject]
  );

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const res = await uploadVideoFile(file);
      initializeUploadedProject(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = async () => {
    setUploadError(null);
    setIsLoadingSample(true);
    try {
      const res = await loadSampleVideoProject();
      initializeUploadedProject(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not load sample video.");
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleVoiceGenderChange = (gender: VoiceGender) => {
    setVoiceGender(gender);
    const first = AI_VOICES.find((v) => v.gender === gender);
    if (first) setSelectedVoiceId(first.id);
  };

  const handlePreviewVoice = async (voiceId: VoiceOption["id"], langCode: string) => {
    if (previewingVoiceId === voiceId) {
      stopAnyPreview();
      return;
    }
    stopAnyPreview();
    setLoadingPreviewVoiceId(voiceId);

    try {
      const { audioDataUrl } = await fetchVoicePreview({
        voice: voiceId,
        languageCode: langCode,
        toneStyle: activeProject?.toneStyle || toneStyle,
      });
      const audio = new Audio(audioDataUrl);
      audioPreviewRef.current = audio;
      audio.onended = () => setPreviewingVoiceId(null);
      audio.onerror = () => setPreviewingVoiceId(null);
      setPreviewingVoiceId(voiceId);
      await audio.play();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not preview voice.");
    } finally {
      setLoadingPreviewVoiceId(null);
    }
  };

  const handlePreviewLine = async (segmentId: string) => {
    if (!activeProject) return;
    if (previewingLineId === segmentId) {
      stopAnyPreview();
      return;
    }
    const seg = activeProject.segments.find((s) => s.id === segmentId);
    if (!seg) return;
    const text = (seg.translatedText || seg.originalText || "").trim();
    if (!text) return;

    stopAnyPreview();
    setLoadingLineId(segmentId);
    try {
      const speaker = (activeProject.speakers || []).find((s) => s.id === seg.speakerId);
      const voiceToUse = speaker?.assignedVoiceId || activeProject.voiceId;
      const { audioDataUrl } = await previewSegmentAudio({
        projectId: activeProject.projectId,
        segmentId: seg.id,
        text,
        targetLanguageCode: activeProject.targetLanguageCode,
        voice: voiceToUse,
        toneStyle: activeProject.toneStyle,
        emotion: seg.emotion || "neutral",
      });
      const audio = new Audio(audioDataUrl);
      audioPreviewRef.current = audio;
      audio.onended = () => setPreviewingLineId(null);
      audio.onerror = () => setPreviewingLineId(null);
      setPreviewingLineId(segmentId);
      await audio.play();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not preview line audio.");
    } finally {
      setLoadingLineId(null);
    }
  };

  const handleUpdateProject = (patch: Partial<DubProject>) => {
    if (!activeProject) return;
    upsertProject({
      ...activeProject,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const handleUpdateSpeaker = (speakerId: string, patch: Partial<DetectedSpeaker>) => {
    if (!activeProject) return;
    const nextSpeakers = (activeProject.speakers || []).map((s) =>
      s.id === speakerId ? { ...s, ...patch } : s
    );
    handleUpdateProject({ speakers: nextSpeakers });
  };

  const handleUpdateSegment = (
    segmentId: string,
    patch: { translatedText?: string; speakerId?: string; emotion?: EmotionType }
  ) => {
    if (!activeProject) return;
    const nextSegments = activeProject.segments.map((seg) =>
      seg.id === segmentId ? { ...seg, ...patch } : seg
    );
    handleUpdateProject({ segments: nextSegments });
  };

  // Step 1: Speech recognition + speaker/gender/emotion detection
  const runTranscribeStep = async (proj: DubProject): Promise<DubProject> => {
    setStage("transcribing");
    setErrorMessage(null);
    setProgressPercent(15);
    setStatusMessage(t.transcribingMsg);

    const res = await transcribeProject({
      projectId: proj.projectId,
      sourceLanguageHint: proj.sourceLanguageHint || "auto",
      preferredVoiceGender: proj.voiceGender,
      preferredVoiceId: proj.voiceId,
    });

    const updated: DubProject = {
      ...proj,
      sourceLanguageCode: res.sourceLanguageCode,
      sourceLanguageName: res.sourceLanguageName,
      fullTranscript: res.fullTranscript,
      speakers: res.speakers,
      segments: res.segments,
      updatedAt: Date.now(),
    };
    upsertProject(updated);
    setStage("transcribed");
    setProgressPercent(35);
    return updated;
  };

  // Step 2: Intelligent context & duration-adapted translation
  const runTranslateStep = async (proj: DubProject): Promise<DubProject> => {
    setStage("translating");
    setErrorMessage(null);
    setProgressPercent(45);
    setStatusMessage(t.translatingMsg);

    const langObj = getLanguageByCode(proj.targetLanguageCode);
    const res = await translateProject({
      projectId: proj.projectId,
      segments: proj.segments,
      sourceLanguageName: proj.sourceLanguageName || "English",
      targetLanguageName: langObj.nameEn,
      targetLanguageCode: langObj.code,
      toneStyle: proj.toneStyle,
    });

    const updated: DubProject = {
      ...proj,
      segments: res.segments,
      updatedAt: Date.now(),
    };
    upsertProject(updated);
    setStage("translated");
    setProgressPercent(60);
    return updated;
  };

  // Step 3: Per-speaker synthesis, sync, background separation, loudness QC & MP4 mux (SSE streamed)
  const runDubSyncStep = async (proj: DubProject): Promise<DubProject> => {
    setStage("dubbing");
    setErrorMessage(null);
    setProgressPercent(62);
    setStatusMessage(t.dubbingMsg);

    const res = await generateDubbedVideoStream(
      {
        projectId: proj.projectId,
        segments: proj.segments,
        speakers: proj.speakers || [],
        targetLanguageCode: proj.targetLanguageCode,
        voice: proj.voiceId,
        toneStyle: proj.toneStyle,
        voiceSpeed: proj.voiceSpeed || 1.0,
        originalVolume: proj.originalVolume,
        dubbedVolume: proj.dubbedVolume,
        backgroundMode: proj.backgroundMode || "ducking",
      },
      (pct, msg) => {
        // Scale server dubbing progress smoothly into 62..99%
        const scaled = Math.round(62 + (pct / 100) * 37);
        setProgressPercent(Math.min(99, scaled));
        if (msg) setStatusMessage(msg);
      }
    );

    const updated: DubProject = {
      ...proj,
      dubbedVideoUrl: res.dubbedVideoUrl,
      downloadUrl: res.downloadUrl,
      dubbedAudioUrl: res.dubbedAudioUrl,
      backgroundAudioUrl: res.backgroundAudioUrl,
      subtitlesUrl: res.subtitlesUrl,
      speakerStems: res.speakerStems,
      dubbedWaveform: res.dubbedWaveform,
      dubbedFileSize: res.fileSize,
      qualityReport: res.qualityReport,
      timings: res.timings,
      updatedAt: Date.now(),
    };
    upsertProject(updated);
    setStage("ready");
    setProgressPercent(100);
    setStatusMessage(t.syncCompleteMsg);
    return updated;
  };

  const handleRunAutoDub = async () => {
    if (!activeProject) return;
    try {
      let current = activeProject;
      if (current.segments.length === 0) {
        current = await runTranscribeStep(current);
      }
      const needsTranslation = current.segments.some((s) => !s.translatedText?.trim());
      if (needsTranslation) {
        current = await runTranslateStep(current);
      }
      await runDubSyncStep(current);
    } catch (err) {
      setStage(activeProject.dubbedVideoUrl ? "ready" : "uploaded");
      setErrorMessage(err instanceof Error ? err.message : "Dubbing pipeline error.");
    }
  };

  const handleRunTranscribeOnly = async () => {
    if (!activeProject) return;
    try {
      await runTranscribeStep(activeProject);
      setStatusMessage(null);
    } catch (err) {
      setStage("uploaded");
      setErrorMessage(err instanceof Error ? err.message : "Transcription failed.");
    }
  };

  const handleRunTranslateOnly = async () => {
    if (!activeProject) return;
    try {
      await runTranslateStep(activeProject);
      setStatusMessage(null);
    } catch (err) {
      setStage("transcribed");
      setErrorMessage(err instanceof Error ? err.message : "Translation failed.");
    }
  };

  const handleRunDubSyncOnly = async () => {
    if (!activeProject) return;
    try {
      await runDubSyncStep(activeProject);
    } catch (err) {
      setStage("translated");
      setErrorMessage(err instanceof Error ? err.message : "Audio synchronization failed.");
    }
  };

  const handleExportSrt = async () => {
    if (!activeProject || activeProject.segments.length === 0) return;
    try {
      const name = `zinexo-dub-${activeProject.targetLanguageCode}.srt`;
      await exportSrtFile(activeProject.projectId, activeProject.segments, name);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not export SRT.");
    }
  };

  const handleOpenProject = (proj: DubProject) => {
    // Backfill newer fields safely for projects saved in older localStorage format
    const normalized: DubProject = {
      ...proj,
      sourceLanguageHint: proj.sourceLanguageHint || "auto",
      speakers: Array.isArray(proj.speakers) ? proj.speakers : [],
      segments: (proj.segments || []).map((s) => ({
        ...s,
        speakerId: s.speakerId || "spk_1",
        emotion: s.emotion || "neutral",
      })),
      voiceSpeed: proj.voiceSpeed || 1.0,
      backgroundMode: proj.backgroundMode || "ducking",
    };
    setActiveProject(normalized);
    setStage(normalized.dubbedVideoUrl ? "ready" : "uploaded");
    setProgressPercent(normalized.dubbedVideoUrl ? 100 : 0);
    setStatusMessage(null);
    setErrorMessage(null);
    setActiveTab("studio");
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.projectId !== projectId));
    if (activeProject?.projectId === projectId) {
      setActiveProject(null);
      setStage("idle");
      setProgressPercent(0);
    }
  };

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      uiLang={uiLang}
      onToggleUiLang={() => setUiLang((prev) => (prev === "en" ? "fa" : "en"))}
      hasActiveProject={Boolean(activeProject)}
      t={t}
    >
      {activeTab === "home" && (
        <HomeView
          uiLang={uiLang}
          t={t}
          sourceLangCode={sourceLangCode}
          onSourceLangChange={setSourceLangCode}
          targetLangCode={targetLangCode}
          onTargetLangChange={setTargetLangCode}
          voiceGender={voiceGender}
          onVoiceGenderChange={handleVoiceGenderChange}
          selectedVoiceId={selectedVoiceId}
          onSelectVoice={setSelectedVoiceId}
          toneStyle={toneStyle}
          onToneChange={setToneStyle}
          isUploading={isUploading}
          isLoadingSample={isLoadingSample}
          uploadError={uploadError}
          onUploadFile={handleUploadFile}
          onLoadSample={handleLoadSample}
          previewingVoiceId={previewingVoiceId}
          loadingPreviewVoiceId={loadingPreviewVoiceId}
          onPreviewVoice={handlePreviewVoice}
          recentProjects={projects}
          onOpenProject={handleOpenProject}
        />
      )}

      {activeTab === "studio" && (
        <StudioView
          project={activeProject}
          stage={stage}
          progressPercent={progressPercent}
          statusMessage={statusMessage}
          errorMessage={errorMessage}
          uiLang={uiLang}
          t={t}
          onGoHomeUpload={() => setActiveTab("home")}
          onUpdateProject={handleUpdateProject}
          onUpdateSpeaker={handleUpdateSpeaker}
          onUpdateSegment={handleUpdateSegment}
          onRunAutoDub={handleRunAutoDub}
          onRunTranscribe={handleRunTranscribeOnly}
          onRunTranslate={handleRunTranslateOnly}
          onRunDubSync={handleRunDubSyncOnly}
          onExportSrt={handleExportSrt}
          onPreviewLine={handlePreviewLine}
          previewingLineId={previewingLineId}
          loadingLineId={loadingLineId}
          previewingVoiceId={previewingVoiceId}
          loadingPreviewVoiceId={loadingPreviewVoiceId}
          onPreviewVoice={handlePreviewVoice}
        />
      )}

      {activeTab === "voices" && (
        <VoicesView
          uiLang={uiLang}
          t={t}
          selectedVoiceId={activeProject?.voiceId || selectedVoiceId}
          auditionLangCode={activeProject?.targetLanguageCode || targetLangCode}
          onAuditionLangChange={(code) => {
            setTargetLangCode(code);
            if (activeProject) handleUpdateProject({ targetLanguageCode: code });
          }}
          onSelectVoice={(voice) => {
            setSelectedVoiceId(voice.id);
            setVoiceGender(voice.gender);
            if (activeProject) {
              handleUpdateProject({ voiceId: voice.id, voiceGender: voice.gender });
            }
          }}
          previewingVoiceId={previewingVoiceId}
          loadingPreviewVoiceId={loadingPreviewVoiceId}
          onPreviewVoice={handlePreviewVoice}
        />
      )}

      {activeTab === "projects" && (
        <ProjectsView
          projects={projects}
          uiLang={uiLang}
          t={t}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onNewProject={() => setActiveTab("home")}
        />
      )}
    </AppShell>
  );
}

export default App;
