import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Song, UserRole } from "../types";

// Dynamic configuration helper (prioritizes local overrides, falls back to environment variables)
export function getSupabaseConfig() {
  const localUrl = typeof window !== "undefined" ? localStorage.getItem("chord_supabase_url_override") : null;
  const localKey = typeof window !== "undefined" ? localStorage.getItem("chord_supabase_key_override") : null;

  const metaEnv = (import.meta as any).env || {};
  const url = localUrl || metaEnv.VITE_SUPABASE_URL || "";
  const key = localKey || metaEnv.VITE_SUPABASE_ANON_KEY || "";

  return {
    url: url.trim(),
    key: key.trim(),
    isConfigured: !!(url && key && !url.includes("your-project-id") && !key.includes("your-supabase-anon-key"))
  };
}

let supabaseInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  const { url, key, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return null;
  }
  if (!supabaseInstance) {
    supabaseInstance = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });
  }
  return supabaseInstance;
}

// --- DATABASE TYPES ---
export interface DBPlaylist {
  id: string;
  user_id: string;
  title: string;
  song_ids: string[];
  created_at: string;
}

export interface DBActivityLog {
  id: string;
  admin_email: string;
  action: string;
  song_id: string;
  song_title: string;
  created_at: string;
}

// --- CLOUD SYNC OPERATIONS ---

/**
 * Loads all public shared songs and personal songs for the current user from Supabase.
 */
export async function fetchSongsFromCloud(): Promise<{ songs: Song[]; error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { songs: [], error: "Supabase not configured" };

  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    let query = supabase.from("songs").select("*");
    
    if (user) {
      // Fetch public (shared) songs or private personal songs owned by this user
      query = query.or(`is_personal.eq.false,owner_id.eq.${user.id}`);
    } else {
      // No user authenticated: only fetch public shared songs
      query = query.eq("is_personal", false);
    }

    const { data, error } = await query.order("created_at", { ascending: false });
    
    if (error) throw error;

    const songs: Song[] = (data || []).map(row => ({
      id: row.id,
      metadata: {
        title: row.title,
        artist: row.artist,
        composer: row.composer,
        originalKey: row.original_key,
        tempo: row.tempo,
        timeSignature: row.time_signature,
        capo: row.capo,
        comments: row.comments,
        parsedTitleFromPdf: row.parsed_title_from_pdf
      },
      sections: row.sections || [],
      pdfDataUrl: row.pdf_url, // Maps to the storage or data URL
      pdfFileName: row.pdf_file_name,
      createdAt: row.created_at,
      pipeline: row.pipeline,
      isPersonal: row.is_personal,
      ownerId: row.owner_id,
      inTrash: row.in_trash || false
    }));

    return { songs, error: null };
  } catch (err: any) {
    console.error("Error fetching songs from Supabase:", err);
    return { songs: [], error: err.message };
  }
}

/**
 * Saves or updates a song in Supabase (handling structured fields + jsonb sections).
 */
export async function saveSongToCloud(song: Song & { isPersonal?: boolean; ownerId?: string; inTrash?: boolean }): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };

  try {
    const { data: { user } } = await supabase.auth.getUser();

    const payload = {
      id: song.id,
      title: song.metadata.title,
      artist: song.metadata.artist,
      composer: song.metadata.composer || "",
      original_key: song.metadata.originalKey || "C",
      tempo: song.metadata.tempo || "120",
      time_signature: song.metadata.timeSignature || "4/4",
      capo: song.metadata.capo || "0",
      comments: song.metadata.comments || "",
      parsed_title_from_pdf: song.metadata.parsedTitleFromPdf || null,
      sections: song.sections,
      pdf_url: song.pdfDataUrl || null,
      pdf_file_name: song.pdfFileName || null,
      pipeline: song.pipeline || null,
      is_personal: song.isPersonal || false,
      owner_id: song.ownerId || (song.isPersonal ? user?.id : null),
      in_trash: song.inTrash || false,
      created_at: song.createdAt || new Date().toISOString()
    };

    const { error } = await supabase.from("songs").upsert(payload, { onConflict: "id" });
    if (error) throw error;

    return { error: null };
  } catch (err: any) {
    console.error("Error saving song to Supabase:", err);
    return { error: err.message };
  }
}

/**
 * Deletes a song from the Supabase cloud database permanently.
 */
export async function deleteSongFromCloud(id: string): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };

  try {
    const { error } = await supabase.from("songs").delete().eq("id", id);
    if (error) throw error;
    return { error: null };
  } catch (err: any) {
    console.error("Error deleting song from Supabase:", err);
    return { error: err.message };
  }
}

/**
 * Uploads an imported PDF binary/base64 directly to Supabase Storage and returns the public URL.
 */
export async function uploadPdfToStorage(songId: string, fileName: string, base64DataUrl: string): Promise<{ url: string | null; error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { url: null, error: "Supabase not configured" };

  try {
    // Convert base64 data URL to raw file blob
    const arr = base64DataUrl.split(",");
    const mime = arr[0].match(/:(.*?);/)![1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    const blob = new Blob([u8arr], { type: mime });

    const cleanFileName = `${songId}_${fileName.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
    const filePath = `pdfs/${cleanFileName}`;

    // Upload to 'chord-sheets' bucket
    const { data, error } = await supabase.storage
      .from("chord-sheets")
      .upload(filePath, blob, {
        cacheControl: "3600",
        upsert: true
      });

    if (error) throw error;

    // Retrieve public URL
    const { data: { publicUrl } } = supabase.storage
      .from("chord-sheets")
      .getPublicUrl(filePath);

    return { url: publicUrl, error: null };
  } catch (err: any) {
    console.error("Error uploading PDF to Supabase Storage:", err);
    return { url: null, error: err.message };
  }
}

// --- FAVORITES SYNC ---

export async function fetchFavoritesFromCloud(): Promise<string[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from("favorites")
      .select("song_id")
      .eq("user_id", user.id);

    if (error) throw error;
    return (data || []).map(f => f.song_id);
  } catch (err) {
    console.error("Error fetching favorites:", err);
    return [];
  }
}

export async function saveFavoriteToCloud(songId: string, isFav: boolean): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (isFav) {
      await supabase.from("favorites").upsert({
        user_id: user.id,
        song_id: songId,
        created_at: new Date().toISOString()
      }, { onConflict: "user_id,song_id" });
    } else {
      await supabase.from("favorites").delete().eq("user_id", user.id).eq("song_id", songId);
    }
  } catch (err) {
    console.error("Error updating favorite in cloud:", err);
  }
}

// --- PLAYLISTS SYNC ---

export async function fetchPlaylistsFromCloud(): Promise<DBPlaylist[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from("playlists")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error("Error fetching playlists from cloud:", err);
    return [];
  }
}

export async function savePlaylistToCloud(id: string, title: string, songIds: string[]): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from("playlists").upsert({
      id,
      user_id: user.id,
      title,
      song_ids: songIds,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.error("Error saving playlist to cloud:", err);
  }
}

export async function deletePlaylistFromCloud(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  try {
    await supabase.from("playlists").delete().eq("id", id);
  } catch (err) {
    console.error("Error deleting playlist:", err);
  }
}

// --- ACTIVITY LOGS ---

export async function logAdminAction(adminEmail: string, action: string, songId: string, songTitle: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  try {
    await supabase.from("activity_logs").insert({
      admin_email: adminEmail,
      action,
      song_id: songId,
      song_title: songTitle,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    console.error("Error logging admin action:", err);
  }
}

export async function fetchActivityLogsFromCloud(): Promise<DBActivityLog[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error("Error fetching activity logs:", err);
    return [];
  }
}

// --- OFFLINE SYNC QUEUE HANDLER ---
export interface SyncQueueItem {
  id: string; // unique operation ID
  action: "upsert" | "delete";
  songId: string;
  songData?: Song & { isPersonal?: boolean; ownerId?: string; inTrash?: boolean };
  createdAt: string;
}

// --- REALTIME SUBSCRIPTIONS ---

export function subscribeToSongs(
  onInsertOrUpdate: (song: Song) => void,
  onDelete: (id: string) => void
): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  const channel = supabase
    .channel("songs-realtime-channel")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "songs" },
      (payload) => {
        console.log("Realtime change received:", payload);
        if (payload.eventType === "DELETE") {
          if (payload.old && payload.old.id) {
            onDelete(payload.old.id);
          }
        } else if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
          const row = payload.new;
          if (row && row.id) {
            const parsedSong: Song = {
              id: row.id,
              metadata: {
                title: row.title || "Untitled",
                artist: row.artist || "Unknown Artist",
                composer: row.composer || "",
                originalKey: row.original_key || "C",
                tempo: row.tempo || "120",
                timeSignature: row.time_signature || "4/4",
                capo: row.capo || "0",
                comments: row.comments || "",
                parsedTitleFromPdf: row.parsed_title_from_pdf || null
              },
              sections: row.sections || [],
              pdfDataUrl: row.pdf_url || undefined,
              pdfFileName: row.pdf_file_name || undefined,
              createdAt: row.created_at || new Date().toISOString(),
              pipeline: row.pipeline || undefined,
              isPersonal: row.is_personal || false,
              ownerId: row.owner_id || undefined,
              inTrash: row.in_trash || false
            };
            onInsertOrUpdate(parsedSong);
          }
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// --- SUPABASE AUTH HELPERS ---

export async function signUpUser(email: string, password: string, role: UserRole, fullName: string = "") {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        role: role,
        full_name: fullName
      }
    }
  });
  return { data, error: error?.message || null };
}

export async function signInUser(email: string, password: string) {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };

  try {
    // Attempt standard sign in
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    // Handle first-deployment bootstrap of admin@mychords.app
    if (error && email.toLowerCase().trim() === "admin@mychords.app" && password === "MyChords#b") {
      console.log("Seeding initial Super Admin account...");
      const signUpResult = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: "super_admin",
            full_name: "Super Administrator"
          }
        }
      });
      if (signUpResult.error) {
        return { error: signUpResult.error.message };
      }
      // Re-try sign-in
      const retryResult = await supabase.auth.signInWithPassword({
        email,
        password
      });
      return { data: retryResult.data, error: retryResult.error?.message || null };
    }

    if (error) {
      return { error: error.message };
    }

    // Load their profile to check if disabled
    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("auth_user_id", data.user.id)
        .single();
      
      if (profile && profile.disabled) {
        await supabase.auth.signOut();
        return { error: "This account has been disabled. Please contact the administrator." };
      }
    }

    return { data, error: null };
  } catch (err: any) {
    return { error: err.message || "An authentication error occurred." };
  }
}

export async function signOutUser() {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getCurrentUserSession() {
  const supabase = getSupabase();
  if (!supabase) return { user: null, role: "musician" as UserRole, profile: null };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || !session.user) return { user: null, role: "musician" as UserRole, profile: null };
    
    // Fetch profile from database to respect DB-stored roles
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("auth_user_id", session.user.id)
      .single();

    if (error || !profile) {
      const role = (session.user.user_metadata?.role as UserRole) || "musician";
      
      // Auto-create profile row if it somehow doesn't exist
      try {
        const { data: newProfile } = await supabase
          .from("profiles")
          .insert({
            auth_user_id: session.user.id,
            email: session.user.email || "",
            role: role,
            full_name: session.user.user_metadata?.full_name || ""
          })
          .select()
          .single();
        
        if (newProfile) {
          return { user: session.user, role: newProfile.role as UserRole, profile: newProfile };
        }
      } catch (insertErr) {
        console.warn("Could not auto-create profile row on-the-fly:", insertErr);
      }

      return { user: session.user, role, profile: null };
    }

    if (profile.disabled) {
      await supabase.auth.signOut();
      return { user: null, role: "musician" as UserRole, profile: null };
    }

    return { user: session.user, role: profile.role as UserRole, profile };
  } catch (err) {
    console.error("Failed to retrieve user session:", err);
    return { user: null, role: "musician" as UserRole, profile: null };
  }
}

// --- USER & PROFILE MANAGEMENT ---

export async function fetchUserProfiles(): Promise<any[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: true });
    
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error("Error fetching user profiles:", err);
    return [];
  }
}

export async function updateUserProfile(profileId: string, updates: any): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };
  try {
    const { error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", profileId);
    
    if (error) throw error;
    return { error: null };
  } catch (err: any) {
    console.error("Error updating user profile:", err);
    return { error: err.message };
  }
}

export async function deleteUserProfile(profileId: string): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };
  try {
    const { error } = await supabase
      .from("profiles")
      .delete()
      .eq("id", profileId);
    
    if (error) throw error;
    return { error: null };
  } catch (err: any) {
    console.error("Error deleting user profile:", err);
    return { error: err.message };
  }
}

export async function updateCurrentUserPassword(password: string): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };
  try {
    // 1. Update password in auth
    const { error: authErr } = await supabase.auth.updateUser({ password });
    if (authErr) throw authErr;

    // 2. Mark needs_password_change as false in public profiles
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase
        .from("profiles")
        .update({ needs_password_change: false })
        .eq("auth_user_id", user.id);
    }

    return { error: null };
  } catch (err: any) {
    console.error("Error updating current user password:", err);
    return { error: err.message };
  }
}

export async function sendPasswordResetEmail(email: string): Promise<{ error: string | null }> {
  const supabase = getSupabase();
  if (!supabase) return { error: "Supabase not configured" };
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) throw error;
    return { error: null };
  } catch (err: any) {
    console.error("Error sending reset password email:", err);
    return { error: err.message };
  }
}

export function subscribeToProfiles(
  onUpdate: (profile: any) => void,
  onDelete: (id: string) => void
): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  const channel = supabase
    .channel("profiles-realtime-channel")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "profiles" },
      (payload) => {
        console.log("Profiles Realtime change received:", payload);
        if (payload.eventType === "DELETE") {
          if (payload.old && payload.old.id) {
            onDelete(payload.old.id);
          }
        } else if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
          const row = payload.new;
          if (row && row.id) {
            onUpdate(row);
          }
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
