/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  X, Shield, Music, ToggleLeft, ToggleRight, Check, AlertCircle, 
  Database, LogIn, LogOut, UserPlus, KeyRound, Globe, Loader2, Cloud, Users
} from "lucide-react";
import { UserRole } from "../types";
import { verifyAdminPassword } from "../lib/auth";
import { getSupabaseConfig } from "../lib/supabase";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole;
  onChangeUserRole: (role: UserRole) => void;
  autoAllowDuplicates: boolean;
  onChangeAutoAllowDuplicates: (value: boolean) => void;
  isInstallable?: boolean;
  onInstallApp?: () => void;

  // --- NEW SUPABASE AUTH PROPS ---
  currentUser: any;
  onSignIn: (email: string, password: string) => Promise<string | null>;
  onSignUp: (email: string, password: string, role: UserRole) => Promise<string | null>;
  onSignOut: () => Promise<void>;
  isSupabaseConfigured: boolean;
  onOpenUserManagement: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  userRole,
  onChangeUserRole,
  autoAllowDuplicates,
  onChangeAutoAllowDuplicates,
  isInstallable = false,
  onInstallApp,

  // Default fallbacks
  currentUser,
  onSignIn,
  onSignUp,
  onSignOut,
  isSupabaseConfigured,
  onOpenUserManagement
}: SettingsModalProps) {
  const [isEnteringPassword, setIsEnteringPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Supabase Manual Configuration State
  const [dbUrl, setDbUrl] = useState(() => localStorage.getItem("chord_supabase_url_override") || "");
  const [dbKey, setDbKey] = useState(() => localStorage.getItem("chord_supabase_key_override") || "");
  const [isDbConfigChanged, setIsDbConfigChanged] = useState(false);

  // Supabase Authentication Sub-states
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authRole, setAuthRole] = useState<UserRole>("musician");
  const [isSignUpMode, setIsSignUpMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Clear states when closed/opened
  useEffect(() => {
    if (!isOpen) {
      setIsEnteringPassword(false);
      setPassword("");
      setPasswordError(null);
      setAuthError(null);
      setAuthPassword("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerifyPassword = () => {
    if (verifyAdminPassword(password)) {
      onChangeUserRole("super_admin");
      setIsEnteringPassword(false);
      setPassword("");
      setPasswordError(null);
    } else {
      setPasswordError("Incorrect password.");
    }
  };

  const handleSelectRole = (role: UserRole) => {
    if (role === "super_admin") {
      if (userRole === "super_admin") return; // Already admin
      
      // If user is authenticated as an admin in Supabase, toggle immediately
      if (currentUser && (currentUser.user_metadata?.role === "super_admin" || currentUser.user_metadata?.role === "admin")) {
        onChangeUserRole("super_admin");
        return;
      }

      // Fallback: Needs offline password validation
      setIsEnteringPassword(true);
      setPassword("");
      setPasswordError(null);
    } else {
      // Switching to musician mode does not require authorization
      onChangeUserRole("musician");
    }
  };

  const handleSaveDbConfig = () => {
    if (dbUrl.trim() && dbKey.trim()) {
      localStorage.setItem("chord_supabase_url_override", dbUrl.trim());
      localStorage.setItem("chord_supabase_key_override", dbKey.trim());
    } else {
      localStorage.removeItem("chord_supabase_url_override");
      localStorage.removeItem("chord_supabase_key_override");
    }
    setIsDbConfigChanged(false);
    alert("Configuration saved! The application will now reload to apply the new database instance.");
    window.location.reload();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      if (isSignUpMode) {
        const err = await onSignUp(authEmail.trim(), authPassword, authRole);
        if (err) {
          setAuthError(err);
        } else {
          alert("Account created successfully! You are now logged in.");
          setAuthEmail("");
          setAuthPassword("");
        }
      } else {
        const err = await onSignIn(authEmail.trim(), authPassword);
        if (err) {
          setAuthError(err);
        } else {
          setAuthEmail("");
          setAuthPassword("");
        }
      }
    } catch (err: any) {
      setAuthError(err.message || "An authentication error occurred.");
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-lg flex flex-col shadow-2xl overflow-hidden text-zinc-300 font-sans max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1c1c1c] border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <Shield size={14} className="text-orange-500" />
            <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px]">
              Application Settings & Cloud Sync
            </h2>
          </div>
          <button
            onClick={() => {
              setIsEnteringPassword(false);
              setPassword("");
              setPasswordError(null);
              onClose();
            }}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content Panel */}
        <div className="flex-1 overflow-y-auto">
          {isEnteringPassword ? (
            <div className="p-5 space-y-4">
              <div className="flex flex-col items-center text-center gap-2 py-2">
                <div className="p-3 bg-orange-600/10 border border-orange-500/20 text-orange-400 rounded-full">
                  <Shield size={24} />
                </div>
                <h3 className="font-bold text-zinc-100 text-sm">
                  Unlock Administrator Mode
                </h3>
                <p className="text-[11px] text-zinc-400 max-w-[280px] leading-relaxed">
                  Please enter the administrator password to unlock library management, PDF parsing, sheet editing, and comparison tools.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block font-mono">
                  Administrator Password
                </label>
                <input
                  type="password"
                  className="w-full px-3 py-2 text-xs rounded bg-[#0b0b0b] border border-zinc-800 focus:border-orange-500/65 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 text-zinc-200 placeholder-zinc-750 font-sans"
                  placeholder="Enter password..."
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleVerifyPassword();
                    }
                  }}
                  autoFocus
                />
                {passwordError && (
                  <p className="text-[11px] text-red-500 font-bold flex items-center gap-1.5 mt-2">
                    <AlertCircle size={12} className="text-red-500 shrink-0" />
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => {
                    setIsEnteringPassword(false);
                    setPassword("");
                    setPasswordError(null);
                  }}
                  className="flex-1 py-2 text-center rounded bg-zinc-800 hover:bg-zinc-750 font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleVerifyPassword}
                  className="flex-1 py-2 text-center rounded bg-orange-600 hover:bg-orange-700 font-bold text-white transition-colors cursor-pointer"
                >
                  Verify & Unlock
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5 space-y-6">
              
              {/* SECTION 1: ROLE SELECTION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-zinc-200 text-[11px] uppercase tracking-wide flex items-center gap-1.5 font-mono">
                    <Shield size={13} className="text-orange-500" />
                    User Role Authorization
                  </span>
                  {currentUser && (
                    <span className="text-[9px] text-emerald-400 font-bold bg-emerald-950/20 border border-emerald-900/30 px-2 py-0.5 rounded font-mono uppercase">
                      Supabase Verified: {currentUser.user_metadata?.role || "musician"}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Administrator Option */}
                  <button
                    onClick={() => handleSelectRole("super_admin")}
                    className={`p-3.5 rounded-lg border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                      userRole === "super_admin"
                        ? "bg-orange-600/10 border-orange-500 text-zinc-100 shadow-md"
                        : "bg-[#0b0b0b] border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-[11px] uppercase tracking-wider flex items-center gap-1">
                        <Shield size={12} className={userRole === "super_admin" ? "text-orange-400" : "text-zinc-500"} />
                        Administrator
                      </span>
                      {userRole === "super_admin" && (
                        <Check size={12} className="text-orange-400" />
                      )}
                    </div>
                    <p className="text-[10px] leading-relaxed opacity-80">
                      Build library, import PDFs, edit chords/lyrics, export sheets, and access comparisons.
                    </p>
                  </button>

                  {/* Musician Option */}
                  <button
                    onClick={() => handleSelectRole("musician")}
                    className={`p-3.5 rounded-lg border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                      userRole === "musician"
                        ? "bg-orange-600/10 border-orange-500 text-zinc-100 shadow-md"
                        : "bg-[#0b0b0b] border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-[11px] uppercase tracking-wider flex items-center gap-1">
                        <Music size={12} className={userRole === "musician" ? "text-orange-400" : "text-zinc-500"} />
                        Musician
                      </span>
                      {userRole === "musician" && (
                        <Check size={12} className="text-orange-400" />
                      )}
                    </div>
                    <p className="text-[10px] leading-relaxed opacity-80">
                      Distraction-free live performance mode. Browse, search, favorite, transpose, zoom, and print.
                    </p>
                  </button>
                </div>
              </div>

              {/* SECTION 2: SUPABASE AUTHENTICATION SUITE */}
              <div className="pt-5 border-t border-zinc-800/65 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-zinc-200 text-[11px] uppercase tracking-wide flex items-center gap-1.5 font-mono">
                    <Cloud size={13} className="text-orange-500" />
                    Supabase User Authentication
                  </span>
                  <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${
                    isSupabaseConfigured ? "text-emerald-400 bg-emerald-950/20 border-emerald-900/30" : "text-red-400 bg-red-950/20 border-red-900/30"
                  }`}>
                    {isSupabaseConfigured ? "CLOUD ACCESS ACTIVE" : "LOCAL CACHE ONLY"}
                  </span>
                </div>

                {!isSupabaseConfigured ? (
                  <div className="p-3 bg-red-950/10 border border-red-900/25 rounded-md text-red-400 leading-relaxed text-[10px]">
                    Supabase is not configured yet. Configure Supabase below to enable cloud synchronization of your shared library, favorites, playlists, and audit logs.
                  </div>
                ) : currentUser ? (
                  // LOGGED IN STATE
                  <div className="p-4 rounded-lg bg-[#0b0b0b] border border-zinc-850 flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <span className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-mono">Signed In Account</span>
                        <p className="text-xs font-bold text-zinc-100">{currentUser.email}</p>
                        <span className="block text-[9px] text-zinc-500 mt-1 font-mono">UUID: {currentUser.id}</span>
                      </div>
                      <span className="px-2.5 py-1 bg-orange-600/10 text-orange-400 border border-orange-500/20 rounded font-mono font-black uppercase text-[9px]">
                        {currentUser.user_metadata?.role || "musician"}
                      </span>
                    </div>

                    {userRole === "super_admin" && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenUserManagement();
                        }}
                        className="w-full py-2 bg-orange-600/10 hover:bg-orange-600/20 text-orange-400 border border-orange-500/25 font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer font-sans"
                      >
                        <Users size={12} />
                        Manage Users & Permissions
                      </button>
                    )}

                    <button
                      onClick={() => {
                        if (confirm("Are you sure you want to sign out?")) {
                          onSignOut();
                        }
                      }}
                      className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-zinc-700/30"
                    >
                      <LogOut size={12} />
                      Sign Out of Cloud
                    </button>
                  </div>
                ) : (
                  // SIGN IN / UP FORM
                  <form onSubmit={handleAuthSubmit} className="p-4 rounded-lg bg-[#0b0b0b] border border-zinc-850 space-y-4.5 animate-in fade-in duration-150">
                    <div className="flex bg-[#141414] rounded p-0.5 border border-zinc-850">
                      <button
                        type="button"
                        onClick={() => { setIsSignUpMode(false); setAuthError(null); }}
                        className={`flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                          !isSignUpMode ? "bg-orange-600 text-white shadow" : "text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => { setIsSignUpMode(true); setAuthError(null); }}
                        className={`flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                          isSignUpMode ? "bg-orange-600 text-white shadow" : "text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        Create Account
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Email Address</label>
                        <input
                          type="email"
                          required
                          value={authEmail}
                          onChange={(e) => setAuthEmail(e.target.value)}
                          placeholder="e.g. choir@church.com"
                          className="w-full px-3 py-1.5 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 text-zinc-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Password</label>
                        <input
                          type="password"
                          required
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3 py-1.5 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 text-zinc-200"
                        />
                      </div>
                    </div>

                    {isSignUpMode && (
                      <div className="space-y-2 animate-in slide-in-from-top duration-150">
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Assign Initial Role</label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setAuthRole("musician")}
                            className={`flex-1 py-2 border text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                              authRole === "musician" ? "bg-orange-600/10 border-orange-500 text-orange-400 font-extrabold" : "bg-[#111] border-zinc-800 text-zinc-500"
                            }`}
                          >
                            Musician Role
                          </button>
                          <button
                            type="button"
                            onClick={() => setAuthRole("super_admin")}
                            className={`flex-1 py-2 border text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                              authRole === "super_admin" ? "bg-orange-600/10 border-orange-500 text-orange-400 font-extrabold" : "bg-[#111] border-zinc-800 text-zinc-500"
                            }`}
                          >
                            Administrator Role
                          </button>
                        </div>
                      </div>
                    )}

                    {authError && (
                      <div className="p-3 bg-red-950/20 border border-red-900/35 rounded text-red-400 text-[11px] leading-relaxed flex gap-2 items-start animate-in zoom-in-95 duration-150">
                        <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                        <span>{authError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md text-xs uppercase tracking-wider"
                    >
                      {authLoading ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          <span>Processing Cloud Request...</span>
                        </>
                      ) : isSignUpMode ? (
                        <>
                          <UserPlus size={12} />
                          <span>Register & Sign In</span>
                        </>
                      ) : (
                        <>
                          <LogIn size={12} />
                          <span>Sign In to Supabase</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>

              {/* SECTION 3: MANUAL DATABASE ENDPOINT CONFIGURATION */}
              <div className="pt-5 border-t border-zinc-800/65 space-y-3.5">
                <span className="font-bold text-zinc-200 text-[11px] uppercase tracking-wide flex items-center gap-1.5 font-mono">
                  <Database size={13} className="text-orange-500" />
                  Manual Supabase Database Credentials
                </span>
                
                <div className="p-4 rounded-lg bg-[#0b0b0b] border border-zinc-850 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Supabase API URL</label>
                    <input
                      type="text"
                      className="w-full px-3 py-1.5 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none text-zinc-200 placeholder-zinc-700 font-sans text-xs"
                      placeholder="e.g. https://abcde12345.supabase.co"
                      value={dbUrl}
                      onChange={(e) => { setDbUrl(e.target.value); setIsDbConfigChanged(true); }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Supabase Anon Key</label>
                    <input
                      type="password"
                      className="w-full px-3 py-1.5 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none text-zinc-200 placeholder-zinc-700 font-sans text-xs"
                      placeholder="Enter anon / public client key..."
                      value={dbKey}
                      onChange={(e) => { setDbKey(e.target.value); setIsDbConfigChanged(true); }}
                    />
                  </div>

                  {isDbConfigChanged && (
                    <button
                      onClick={handleSaveDbConfig}
                      className="w-full py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded transition-colors cursor-pointer text-xs uppercase tracking-wider animate-in fade-in"
                    >
                      Apply New Project Configuration
                    </button>
                  )}
                </div>
              </div>

              {/* SECTION 4: SYSTEM OPTIONS */}
              {userRole === "super_admin" && (
                <div className="pt-5 border-t border-zinc-800/65 space-y-3 animate-in fade-in duration-200">
                  <span className="font-bold text-zinc-200 text-[11px] uppercase tracking-wide block font-mono">
                    Library Ingestion Controls
                  </span>

                  <div className="flex items-center justify-between p-3.5 rounded bg-[#0b0b0b] border border-zinc-850">
                    <div className="flex flex-col gap-0.5 max-w-[80%]">
                      <span className="font-semibold text-zinc-200 text-[11px]">
                        Auto-Allow Duplicates
                      </span>
                      <p className="text-[10px] text-zinc-500 leading-relaxed">
                        Bypass duplicate warnings and automatically import songs with identical file names or titles.
                      </p>
                    </div>
                    <button
                      onClick={() => onChangeAutoAllowDuplicates(!autoAllowDuplicates)}
                      className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {autoAllowDuplicates ? (
                        <ToggleRight size={22} className="text-orange-500" />
                      ) : (
                        <ToggleLeft size={22} className="text-zinc-600" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION 5: OFFLINE PWA CACHING */}
              {isInstallable && onInstallApp && (
                <div className="pt-5 border-t border-zinc-800/65 space-y-3 animate-in fade-in duration-200">
                  <span className="font-bold text-zinc-200 text-[11px] uppercase tracking-wide block font-mono">
                    Progressive Web App (PWA) Offline Access
                  </span>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded bg-orange-600/10 border border-orange-500/20 gap-3">
                    <div className="flex flex-col gap-0.5 max-w-full sm:max-w-[70%]">
                      <span className="font-bold text-orange-400 text-[11px] uppercase tracking-wider">
                        Install App Offline
                      </span>
                      <p className="text-[10px] text-zinc-400 leading-relaxed">
                        Install ChordApp on your home screen or desktop. Uses IndexedDB and Service Workers to cache PDFs and songs for 100% offline usage.
                      </p>
                    </div>
                    <button
                      onClick={onInstallApp}
                      className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold text-[10px] uppercase tracking-wider cursor-pointer whitespace-nowrap self-start sm:self-center transition-colors"
                    >
                      Install Now
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3 bg-[#0b0b0b] border border-zinc-850 rounded text-zinc-500 leading-relaxed text-[10px] flex gap-2 items-start">
                <AlertCircle size={12} className="text-zinc-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Note on Cloud Synchronization:</strong> Personal private libraries, favorites, and playlists are synced locally immediately, and then synced securely to your personal account on Supabase when connected online.
                </span>
              </div>

            </div>
          )}
        </div>

        {/* Footer */}
        {!isEnteringPassword && (
          <div className="flex items-center justify-end px-4 py-3 bg-[#1c1c1c] border-t border-zinc-800 shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold transition-colors cursor-pointer"
            >
              Save & Apply
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
