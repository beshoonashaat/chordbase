/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { KeyRound, Loader2, AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react";

interface ForcePasswordChangeModalProps {
  onPasswordChanged: (newPassword: string) => Promise<string | null>;
}

export default function ForcePasswordChangeModal({
  onPasswordChanged
}: ForcePasswordChangeModalProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // Guard against using the temporary password
    if (password === "MyChords#b") {
      setError("You cannot use the initial temporary password. Please choose a new, secure password.");
      return;
    }

    setLoading(true);
    try {
      const err = await onPasswordChanged(password);
      if (err) {
        setError(err);
      } else {
        setSuccess(true);
      }
    } catch (err: any) {
      setError(err.message || "An error occurred while changing your password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/95 backdrop-blur-md flex items-center justify-center z-[100] p-4 text-xs font-sans">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-md flex flex-col shadow-2xl overflow-hidden text-zinc-300">
        
        {/* Urgent Warning Header */}
        <div className="flex items-center gap-2 px-5 py-4 bg-red-950/15 border-b border-zinc-800 shrink-0">
          <ShieldAlert size={18} className="text-orange-500 animate-pulse" />
          <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px] font-mono">
            Security Notice: Password Change Required
          </h2>
        </div>

        {/* Content Form */}
        <div className="p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="font-bold text-zinc-200 text-sm">
              Change Your Temporary Password
            </h3>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              To secure your administrative privileges and maintain compliance with system protocols, you must replace your initial temporary credentials before accessing the main application dashboard.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-950/20 border border-red-900/35 rounded text-red-400 text-[11px] leading-relaxed flex gap-2 items-start animate-in zoom-in-95 duration-150">
              <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className="p-4 bg-emerald-950/10 border border-emerald-900/25 rounded-md text-center space-y-3 animate-in zoom-in-95">
              <CheckCircle2 size={32} className="text-emerald-500 mx-auto" />
              <div className="space-y-1">
                <p className="font-bold text-emerald-400 text-xs uppercase tracking-wider">Password Changed Successfully</p>
                <p className="text-[10px] text-zinc-400">Your credentials have been securely updated. Accessing dashboard...</p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block font-mono">
                  New Secure Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters..."
                  className="w-full px-3 py-2 text-xs rounded bg-[#0b0b0b] border border-zinc-800 focus:border-orange-500/65 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 text-zinc-200"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block font-mono">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type your secure password..."
                  className="w-full px-3 py-2 text-xs rounded bg-[#0b0b0b] border border-zinc-800 focus:border-orange-500/65 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 text-zinc-200"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-xs uppercase tracking-wider shadow-md"
              >
                {loading ? (
                  <>
                    <Loader2 size={12} className="animate-spin" />
                    <span>Updating Credentials...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={12} />
                    <span>Save & Update Password</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

      </div>
    </div>
  );
}
