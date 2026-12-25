import React from "react";
import { Download, Film, Plus, Trash2 } from "lucide-react";
import { getLanguageByCode, getVoiceById } from "../data/catalog";
import type { TranslationStrings } from "../i18n/translations";
import type { DubProject, UiLanguage } from "../types/dubbing";
import { formatFileSize, formatTimecode } from "../utils/storage";

interface ProjectsViewProps {
  projects: DubProject[];
  uiLang: UiLanguage;
  t: TranslationStrings;
  onOpenProject: (project: DubProject) => void;
  onDeleteProject: (projectId: string) => void;
  onNewProject: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  uiLang,
  t,
  onOpenProject,
  onDeleteProject,
  onNewProject,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{t.projectsPageTitle}</h1>
          <p className="text-sm text-[#9CA3B8]">{t.projectsPageSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={onNewProject}
          className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.newDubProject}</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-3xl bg-[#11131D] border border-white/[0.08] p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#171A28] flex items-center justify-center text-[#7C5CFF]">
            <Film className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-white">{t.noProjectsTitle}</h2>
          <p className="text-sm text-[#9CA3B8] max-w-md mx-auto">{t.noProjectsDesc}</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-[#11131D] border border-white/[0.08] divide-y divide-white/[0.07] overflow-hidden">
          {projects.map((proj) => {
            const lang = getLanguageByCode(proj.targetLanguageCode);
            const voice = getVoiceById(proj.voiceId);
            const exportFileName = `zinexo-dub-${proj.targetLanguageCode}-${proj.projectId}.mp4`;
            const downloadHref = proj.downloadUrl
              ? `${proj.downloadUrl}&name=${encodeURIComponent(exportFileName)}`
              : undefined;

            return (
              <div
                key={proj.projectId}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="flex-1 text-start min-w-0 space-y-1 cursor-pointer"
                >
                  <p className="text-sm sm:text-base font-semibold text-white truncate">
                    {proj.fileName}
                  </p>
                  <p className="text-xs text-[#8A92AA] flex items-center flex-wrap gap-2 tabular-nums">
                    <span>{uiLang === "fa" ? lang.nameFa : lang.nameEn}</span>
                    <span aria-hidden="true">·</span>
                    <span>{uiLang === "fa" ? voice.nameFa : voice.nameEn}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimecode(proj.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatFileSize(proj.dubbedFileSize || proj.fileSize)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={proj.dubbedVideoUrl ? "text-[#9B82FF]" : "text-[#8A92AA]"}>
                      {proj.dubbedVideoUrl ? t.dubbedReady : t.draftStatus}
                    </span>
                  </p>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#191D2E] hover:bg-[#232840] text-xs font-semibold text-white cursor-pointer"
                  >
                    {t.openProject}
                  </button>

                  {downloadHref && (
                    <a
                      href={downloadHref}
                      download={exportFileName}
                      aria-label={`${t.exportMp4} ${proj.fileName}`}
                      className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-[#7C5CFF]/20 border border-[#7C5CFF]/40 hover:bg-[#7C5CFF]/30 text-xs font-semibold text-[#E1DAFF] inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span className="hidden sm:inline">MP4</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteProject(proj.projectId)}
                    aria-label={`${t.deleteProject} ${proj.fileName}`}
                    className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0D14] border border-white/[0.08] hover:border-red-500/40 text-[#8A92AA] hover:text-red-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
