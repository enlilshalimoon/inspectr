// GET /api/photos/[id]
// Stable photo URL for Review. The page links here instead of a signed storage
// URL, so approving a finding does not change every <img src>. This route
// checks the session, loads the photo through RLS, and redirects to a fresh
// signed URL. The redirect is cached privately for less than the signature
// lifetime, so a reload does not mint a new URL on every request and a
// one-hour signature does not blank a long review session.

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolvePhotoAccess } from "@/lib/inspection/photo-access";
import { signStoragePaths } from "@/lib/inspection/sign-storage";

const SIGNED_FOR_SECONDS = 60 * 60;

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: photo } = user
    ? await supabase.from("photos").select("id, storage_path").eq("id", id).maybeSingle()
    : { data: null };

  const signed = photo?.storage_path
    ? await signStoragePaths(
        supabase.storage.from("inspection-media"),
        [photo.storage_path as string],
        SIGNED_FOR_SECONDS,
      )
    : new Map<string, string>();

  const access = resolvePhotoAccess({
    userId: user?.id ?? null,
    photo: photo?.storage_path ? { storage_path: photo.storage_path as string } : null,
    signedUrl: photo?.storage_path ? signed.get(photo.storage_path as string) ?? null : null,
  });

  if (access.status === 302) {
    const res = NextResponse.redirect(access.location, 302);
    res.headers.set("Cache-Control", access.cacheControl);
    return res;
  }
  const error = access.status === 401 ? "unauthenticated" : access.status === 404 ? "not found" : "could not sign";
  return NextResponse.json({ error }, { status: access.status });
}
