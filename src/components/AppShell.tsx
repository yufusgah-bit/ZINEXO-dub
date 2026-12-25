import React from "react";
import { FolderKanban, Home, Languages, Mic2, SlidersHorizontal } from "lucide-react";
import type { TranslationStrings } from "../i18n/translations";
import type { AppTab, UiLanguage } from "../types/dubbing";

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  uiLang: UiLanguage;
  onToggleUiLang: () => void;
  hasActiveProject: boolean;
  t: TranslationStrings;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onTabChange,
  uiLang,
  onToggleUiLang,
  hasActiveProject,
  t,
  children,
}) => {
  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: "home", label: t.navHome, icon: <Home className="w-[21px] h-[21px]" /> },
    { id: "studio", label: t.navStudio, icon: <SlidersHorizontal className="w-[21px] h-[21px]" /> },
    { id: "voices", label: t.navVoices, icon: <Mic2 className="w-[21px] h-[21px]" /> },
    { id: "projects", label: t.navProjects, icon: <FolderKanban className="w-[21px] h-[21px]" /> },
  ];

  return (
    <div className="min-h-dvh bg-[#090A0F] text-[#F1F3FA] flex flex-col">
      {/* Top App Bar: Strict 3-zone contract, compact 54px height */}
      <header className="sticky top-0 z-40 h-[54px] bg-[#090A0F]/88 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange("home")}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 rounded-lg"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="2" y="9" width="2.8" height="6" rx="1.4" fill="#3B82F6" />
              <rect x="6.8" y="5" width="2.8" height="14" rx="1.4" fill="#6366F1" />
              <rect x="11.6" y="2.5" width="2.8" height="19" rx="1.4" fill="#7C5CFF" />
              <rect x="16.4" y="6.5" width="2.8" height="11" rx="1.4" fill="#6366F1" />
              <rect x="21" y="9.5" width="2" height="5" rx="1" fill="#3B82F6" />
            </svg>
            <span className="text-[16px] font-bold tracking-[0.04em] text-white">
              {t.brand}
            </span>
          </button>

          {/* Zone 2: Clean single-line desktop nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive ? "text-white" : "text-[#9CA3B8] hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === "studio" && hasActiveProject && !isActive && (
                    <span className="sr-only">Active project loaded</span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[15px] h-[2px] bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single compact UI language toggle (Persian / English) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onToggleUiLang}
              aria-label={uiLang === "en" ? "Switch interface to Persian" : "تغییر زبان برنامه به انگلیسی"}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#131624] border border-white/[0.1] hover:border-[#7C5CFF]/60 text-xs font-semibold text-[#F1F3FA] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <Languages className="w-4 h-4 text-[#7C5CFF]" />
              <span>{uiLang === "en" ? "فارسی" : "English"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 md:pb-12">
        {children}
      </main>

      {/* Android-first Bottom Navigation Bar (Mobile only, 60px height) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D0F18]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px] items-center max-w-lg mx-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? "text-[#9B82FF]" : "text-[#8A92AA] hover:text-white"
                }`}
              >
                <span
                  className={`flex items-center justify-center transition-transform ${
                    isActive ? "scale-105 text-[#7C5CFF]" : ""
                  }`}
                >
                  {item.icon}
                </span>
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
