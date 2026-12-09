import React, { useState } from "react";
import { Flame, LogOut, User, ExternalLink, CircleHelp } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import ThemeToggle from "./ThemeToggle";

const WEBSITE_URL = "https://ascend-three-virid.vercel.app/";

export default function Header({ todayDate, dayNumber, streak = 0, onHelp }) {
  const { user, logout } = useAuth();
  const [showMenu, setShowMenu] = useState(false);

  const formattedDate = todayDate
    ? new Date(todayDate + "T00:00:00").toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      })
    : new Date().toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      });

  const openWebsite = () => {
    chrome.tabs.create({ url: WEBSITE_URL });
    setShowMenu(false);
  };

  const displayStreak = streak || user?.currentStreak || user?.streak || 0;

  return (
    <header className="px-3.5 py-2.5 bg-surface border-b border-border sticky top-0 z-30 flex items-center justify-between shadow-sm">
      {/* Brand and date */}
      <div className="min-w-0 pr-2 flex items-center gap-2">
        <span className="ascend-brand-mark w-7 h-7 rounded-md flex items-center justify-center shrink-0">
          <img src="/icons/ascend-logo.png" alt="Ascend" className="ascend-brand-logo w-6 h-6 object-contain" />
        </span>
        <span className="text-[13px] font-bold text-text truncate block tracking-tight">
          {formattedDate}
        </span>
      </div>

      {/* Slim Right: Streak, Theme Toggle, Avatar */}
      <div className="flex items-center gap-2 shrink-0">
        {displayStreak > 0 && (
          <div
            className="flex items-center gap-1 px-2.5 py-1 rounded-pill bg-warning-surface text-warning font-bold text-[11px]"
            title={`${displayStreak}-day streak`}
          >
            <Flame size={13} fill="currentColor" />
            <span>{displayStreak}d</span>
          </div>
        )}

        <ThemeToggle />

        {/* User Menu Trigger (at least 36x36px with focus ring) */}
        <div className="relative">
          <button
            data-tour="account"
            onClick={() => setShowMenu((prev) => !prev)}
            className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-surface-muted border border-border flex items-center justify-center text-text font-bold text-[13px] hover:border-border-strong hover:bg-surface-raised transition-colors focus-visible:outline-primary"
            title={user?.name || user?.email || "Account"}
            aria-label="User profile menu"
          >
            {user?.name ? user.name[0].toUpperCase() : <User size={15} />}
          </button>

          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowMenu(false)}
              />
              <div className="absolute right-0 mt-2 w-52 ascend-card p-2 z-50 shadow-popover">
                {/* User info */}
                <div className="px-2 py-1.5 border-b border-border mb-1">
                  <p className="text-[13px] font-bold text-text truncate">
                    {user?.name || "Ascend User"}
                  </p>
                  <p className="text-[11px] text-text-muted truncate">
                    {user?.email || ""}
                  </p>
                </div>

                {/* Open full app */}
                <button
                  onClick={openWebsite}
                  className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-[12px] font-medium text-text hover:bg-surface-raised rounded-md transition-colors"
                >
                  <ExternalLink size={14} className="text-text-muted" />
                  <span>Open Ascend</span>
                </button>

                <button
                  onClick={() => {
                    setShowMenu(false);
                    onHelp?.();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-[12px] font-medium text-text hover:bg-surface-raised rounded-md transition-colors"
                >
                  <CircleHelp size={14} className="text-text-muted" />
                  <span>Help / How to use Ascend</span>
                </button>

                {/* Sign out */}
                <button
                  onClick={() => {
                    setShowMenu(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-[12px] font-medium text-danger hover:bg-danger-surface rounded-md transition-colors"
                >
                  <LogOut size={14} />
                  <span>Sign out</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
