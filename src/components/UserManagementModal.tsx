/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  X, Users, Search, UserPlus, Shield, Music, Ban, Trash2, 
  KeyRound, Loader2, AlertCircle, Check, CheckCircle2, RefreshCw
} from "lucide-react";
import { UserRole, UserProfile } from "../types";
import { 
  fetchUserProfiles, updateUserProfile, deleteUserProfile, signUpUser 
} from "../lib/supabase";

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any;
}

export default function UserManagementModal({
  isOpen,
  onClose,
  currentUser
}: UserManagementModalProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create User form states
  const [isCreating, setIsCreating] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("musician");
  const [createLoading, setCreateLoading] = useState(false);

  // Reset Password form states
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  // Fetch profiles on load/open
  const loadProfiles = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUserProfiles();
      setProfiles(data);
    } catch (err: any) {
      setError(err.message || "Failed to load user profiles.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadProfiles();
      setIsCreating(false);
      setResettingUserId(null);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Search filter
  const filteredProfiles = profiles.filter(p => {
    const term = searchQuery.toLowerCase().trim();
    if (!term) return true;
    return (
      p.email.toLowerCase().includes(term) ||
      (p.full_name && p.full_name.toLowerCase().includes(term))
    );
  });

  // Toggle user role (Promote / Demote)
  const handleToggleRole = async (profile: UserProfile) => {
    if (profile.auth_user_id === currentUser?.id) {
      setError("You cannot promote or demote yourself.");
      return;
    }

    setError(null);
    setSuccess(null);
    const targetRole: UserRole = profile.role === "super_admin" ? "musician" : "super_admin";
    const verb = targetRole === "super_admin" ? "promoted to Super Admin" : "demoted to Musician";

    try {
      const { error: err } = await updateUserProfile(profile.id, { role: targetRole });
      if (err) throw new Error(err);
      
      setSuccess(`User ${profile.email} successfully ${verb}.`);
      setProfiles(prev => prev.map(p => p.id === profile.id ? { ...p, role: targetRole } : p));
    } catch (err: any) {
      setError(err.message || "Failed to update user role.");
    }
  };

  // Toggle user active status (Disable / Enable)
  const handleToggleDisabled = async (profile: UserProfile) => {
    if (profile.auth_user_id === currentUser?.id) {
      setError("You cannot disable your own administrator account.");
      return;
    }

    setError(null);
    setSuccess(null);
    const targetDisabled = !profile.disabled;
    const actionText = targetDisabled ? "disabled" : "enabled";

    try {
      const { error: err } = await updateUserProfile(profile.id, { disabled: targetDisabled });
      if (err) throw new Error(err);

      setSuccess(`User ${profile.email} successfully ${actionText}.`);
      setProfiles(prev => prev.map(p => p.id === profile.id ? { ...p, disabled: targetDisabled } : p));
    } catch (err: any) {
      setError(err.message || "Failed to alter active status.");
    }
  };

  // Delete User Profile
  const handleDeleteUser = async (profile: UserProfile) => {
    if (profile.auth_user_id === currentUser?.id) {
      setError("You cannot delete your own profile.");
      return;
    }

    if (!confirm(`Are you absolutely sure you want to delete ${profile.email}? This action is permanent.`)) {
      return;
    }

    setError(null);
    setSuccess(null);

    try {
      const { error: err } = await deleteUserProfile(profile.id);
      if (err) throw new Error(err);

      setSuccess(`User ${profile.email} deleted successfully.`);
      setProfiles(prev => prev.filter(p => p.id !== profile.id));
    } catch (err: any) {
      setError(err.message || "Failed to delete user.");
    }
  };

  // Create new user account
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreateLoading(true);

    try {
      const { data, error: err } = await signUpUser(
        newEmail.trim(), 
        newPassword, 
        newRole, 
        newFullName.trim()
      );

      if (err) throw new Error(err);

      setSuccess(`User account ${newEmail} created successfully.`);
      setIsCreating(false);
      setNewEmail("");
      setNewPassword("");
      setNewFullName("");
      setNewRole("musician");
      loadProfiles();
    } catch (err: any) {
      setError(err.message || "Failed to create user account.");
    } finally {
      setCreateLoading(false);
    }
  };

  // Reset User Password
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUserId) return;

    setError(null);
    setSuccess(null);
    setResetLoading(true);

    try {
      // Set the temporary password flag & update password via triggers or admin action.
      // Since client-side can update details, we update the profile to force password change
      const targetUser = profiles.find(p => p.id === resettingUserId);
      if (!targetUser) throw new Error("User not found");

      const { error: err } = await updateUserProfile(resettingUserId, {
        needs_password_change: true
      });

      if (err) throw new Error(err);

      // Instruct that standard user will be flagged for password change.
      setSuccess(`Password change required on next login for ${targetUser.email}.`);
      setResettingUserId(null);
      setTempPassword("");
      loadProfiles();
    } catch (err: any) {
      setError(err.message || "Failed to reset password.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-4xl flex flex-col shadow-2xl overflow-hidden text-zinc-300 font-sans max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1c1c1c] border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <Users size={15} className="text-orange-500" />
            <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px]">
              User & Permission Administration Console
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto flex flex-col p-5 space-y-4">
          
          {/* Action and Alert Banners */}
          {error && (
            <div className="p-3 bg-red-950/20 border border-red-900/35 rounded text-red-400 text-[11px] leading-relaxed flex gap-2 items-start animate-in zoom-in-95 duration-150 shrink-0">
              <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-950/20 border border-emerald-900/35 rounded text-emerald-400 text-[11px] leading-relaxed flex gap-2 items-start animate-in zoom-in-95 duration-150 shrink-0">
              <CheckCircle2 size={13} className="text-emerald-500 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {/* Create User Form Section */}
          {isCreating ? (
            <form onSubmit={handleCreateUser} className="bg-[#0b0b0b] border border-zinc-850 rounded-lg p-4 space-y-4 animate-in slide-in-from-top duration-150 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-100 text-xs flex items-center gap-1.5 uppercase tracking-wider font-mono">
                  <UserPlus size={13} className="text-orange-500" />
                  Register New Musician or Admin
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-2.5 py-1 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded font-bold uppercase text-[9px] tracking-wider transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. David Chords"
                    className="w-full px-3 py-2 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none text-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Email Address</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="e.g. musician@mychords.app"
                    className="w-full px-3 py-2 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none text-zinc-200"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Temporary Password</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters..."
                    className="w-full px-3 py-2 rounded bg-[#111] border border-zinc-800 focus:border-orange-500/60 focus:bg-black focus:outline-none text-zinc-200"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block font-mono">Assign Initial Role</label>
                <div className="flex gap-2 max-w-sm">
                  <button
                    type="button"
                    onClick={() => setNewRole("musician")}
                    className={`flex-1 py-1.5 border text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                      newRole === "musician" ? "bg-orange-600/10 border-orange-500 text-orange-400 font-extrabold" : "bg-[#111] border-zinc-800 text-zinc-500"
                    }`}
                  >
                    Musician Role
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRole("super_admin")}
                    className={`flex-1 py-1.5 border text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                      newRole === "super_admin" ? "bg-orange-600/10 border-orange-500 text-orange-400 font-extrabold" : "bg-[#111] border-zinc-800 text-zinc-500"
                    }`}
                  >
                    Super Admin Role
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={createLoading}
                className="w-full py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-[10px] uppercase tracking-wider shadow-md"
              >
                {createLoading ? (
                  <>
                    <Loader2 size={12} className="animate-spin" />
                    <span>Registering Account in Cloud...</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={12} />
                    <span>Create User Profile</span>
                  </>
                )}
              </button>
            </form>
          ) : resettingUserId ? (
            /* Reset password form */
            <form onSubmit={handleResetPassword} className="bg-[#0b0b0b] border border-zinc-850 rounded-lg p-4 space-y-4 animate-in slide-in-from-top duration-150 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-100 text-xs flex items-center gap-1.5 uppercase tracking-wider font-mono">
                  <KeyRound size={13} className="text-orange-500" />
                  Flag User for Password Change
                </span>
                <button
                  type="button"
                  onClick={() => setResettingUserId(null)}
                  className="px-2.5 py-1 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded font-bold uppercase text-[9px] tracking-wider transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <p className="text-[11px] text-zinc-400">
                Are you sure you want to flag this user to change their password? On their next login, they will be forced to change their password before they can access the application.
              </p>

              <button
                type="submit"
                disabled={resetLoading}
                className="w-full py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-[10px] uppercase tracking-wider"
              >
                {resetLoading ? (
                  <>
                    <Loader2 size={12} className="animate-spin" />
                    <span>Updating Profile...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={12} />
                    <span>Enforce Password Change on Next Login</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Search and Create Buttons */
            <div className="flex items-center justify-between gap-4 shrink-0">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute left-3 top-2.5 text-zinc-500" />
                <input
                  type="text"
                  className="w-full pl-9 pr-4 py-2 rounded bg-[#0b0b0b] border border-zinc-800 text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-700 font-sans text-[11px]"
                  placeholder="Search administrators or musicians..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={loadProfiles}
                  className="p-2 bg-[#0b0b0b] border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900 rounded text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  title="Reload User Profiles"
                >
                  <RefreshCw size={13} className={loading ? "animate-spin text-orange-500" : ""} />
                </button>
                <button
                  onClick={() => setIsCreating(true)}
                  className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer font-sans"
                >
                  <UserPlus size={13} />
                  <span>Create New User</span>
                </button>
              </div>
            </div>
          )}

          {/* Users Table / List */}
          <div className="flex-1 min-h-[250px] border border-zinc-800/80 rounded-lg bg-[#0b0b0b] overflow-hidden flex flex-col">
            <div className="flex-1 overflow-auto">
              {loading ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-zinc-500 py-12">
                  <Loader2 size={24} className="animate-spin text-orange-500" />
                  <span>Retrieving accounts from cloud directory...</span>
                </div>
              ) : filteredProfiles.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center gap-1.5 py-12 text-center">
                  <Users size={28} className="text-zinc-700 mb-1" />
                  <span className="font-bold text-zinc-500">No User Profiles Found</span>
                  <p className="text-[10px] text-zinc-600 max-w-[240px] leading-relaxed">
                    No administrator or musician profiles matched your query parameters.
                  </p>
                </div>
              ) : (
                <div className="min-w-[700px] w-full">
                  {/* Table Header */}
                  <div className="grid grid-cols-12 px-4 py-2 bg-[#141414] border-b border-zinc-850 text-[10px] font-bold uppercase tracking-wider text-zinc-500 font-mono">
                    <div className="col-span-4">User Account & ID</div>
                    <div className="col-span-3">Assigned Role</div>
                    <div className="col-span-2">Account Status</div>
                    <div className="col-span-3 text-right">Administrative Actions</div>
                  </div>

                  {/* Table Rows */}
                  <div className="divide-y divide-zinc-900/60">
                    {filteredProfiles.map((p) => {
                      const isSelf = p.auth_user_id === currentUser?.id;
                      return (
                        <div 
                          key={p.id} 
                          className={`grid grid-cols-12 px-4 py-3 items-center hover:bg-zinc-900/25 transition-all ${
                            isSelf ? "bg-orange-600/[0.015]" : ""
                          }`}
                        >
                          {/* Profile details */}
                          <div className="col-span-4 pr-2">
                            <p className="font-bold text-zinc-200 text-[11px] truncate">{p.full_name || "Unassigned Name"}</p>
                            <p className="text-[10px] text-zinc-400 font-mono mt-0.5 truncate">{p.email}</p>
                            <p className="text-[8px] text-zinc-600 font-mono truncate mt-0.5">AUTH ID: {p.auth_user_id}</p>
                          </div>

                          {/* Role tag */}
                          <div className="col-span-3 flex items-center">
                            {p.role === "super_admin" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-orange-600/10 border border-orange-500/25 text-orange-400 font-black uppercase text-[9px] rounded font-mono">
                                <Shield size={10} />
                                Super Admin
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-zinc-800 border border-zinc-750 text-zinc-400 font-bold uppercase text-[9px] rounded font-mono">
                                <Music size={10} />
                                Musician
                              </span>
                            )}
                          </div>

                          {/* Status */}
                          <div className="col-span-2 flex flex-col gap-1 items-start">
                            {p.disabled ? (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-red-950/20 border border-red-900/30 text-red-400 font-bold uppercase text-[8px] rounded font-mono">
                                Disabled
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-emerald-950/20 border border-emerald-900/30 text-emerald-400 font-bold uppercase text-[8px] rounded font-mono">
                                Active
                              </span>
                            )}
                            {p.needs_password_change && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-yellow-950/20 border border-yellow-900/30 text-yellow-500 font-bold uppercase text-[7px] rounded font-mono">
                                Req Password Reset
                              </span>
                            )}
                          </div>

                          {/* Action controls */}
                          <div className="col-span-3 flex items-center justify-end gap-1">
                            {/* Password reset button */}
                            <button
                              onClick={() => setResettingUserId(p.id)}
                              className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded transition-colors cursor-pointer"
                              title="Flag for Password Reset"
                            >
                              <KeyRound size={12} />
                            </button>

                            {/* Enable/Disable button */}
                            <button
                              onClick={() => handleToggleDisabled(p)}
                              disabled={isSelf}
                              className={`p-1.5 rounded transition-colors cursor-pointer ${
                                isSelf 
                                  ? "opacity-30 cursor-not-allowed text-zinc-600" 
                                  : p.disabled 
                                    ? "hover:bg-emerald-950/15 text-red-500 hover:text-emerald-400" 
                                    : "hover:bg-red-950/15 text-emerald-400 hover:text-red-500"
                              }`}
                              title={p.disabled ? "Enable Account" : "Disable Account"}
                            >
                              <Ban size={12} />
                            </button>

                            {/* Promote / Demote */}
                            <button
                              onClick={() => handleToggleRole(p)}
                              disabled={isSelf}
                              className={`px-2 py-1 text-[8px] font-mono font-bold rounded uppercase transition-colors cursor-pointer ${
                                isSelf 
                                  ? "opacity-30 cursor-not-allowed bg-zinc-800 text-zinc-600" 
                                  : p.role === "super_admin" 
                                    ? "bg-zinc-800 hover:bg-zinc-750 text-zinc-300" 
                                    : "bg-orange-600/10 border border-orange-500/20 text-orange-400 hover:bg-orange-600 hover:text-white"
                              }`}
                              title={p.role === "super_admin" ? "Demote to Musician" : "Promote to Super Admin"}
                            >
                              {p.role === "super_admin" ? "Demote" : "Promote"}
                            </button>

                            {/* Delete User */}
                            <button
                              onClick={() => handleDeleteUser(p)}
                              disabled={isSelf}
                              className={`p-1.5 rounded transition-colors cursor-pointer ${
                                isSelf 
                                  ? "opacity-30 cursor-not-allowed text-zinc-600" 
                                  : "hover:bg-red-950/20 text-zinc-500 hover:text-red-500"
                              }`}
                              title="Delete Profile"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
