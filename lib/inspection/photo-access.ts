// Decision for GET /api/photos/[id]. The route loads the session and the photo
// (RLS hides another inspector's row) and signs the storage path. This function
// only decides the response, so auth and failure cases can be tested without
// Supabase.

export const PHOTO_REDIRECT_CACHE = "private, max-age=3000";

export type PhotoAccess =
  | { status: 401 }
  | { status: 404 }
  | { status: 502 }
  | { status: 302; location: string; cacheControl: string };

export function resolvePhotoAccess(input: {
  userId: string | null;
  photo: { storage_path: string } | null;
  signedUrl: string | null;
}): PhotoAccess {
  if (!input.userId) return { status: 401 };
  if (!input.photo?.storage_path) return { status: 404 };
  if (!input.signedUrl) return { status: 502 };
  return { status: 302, location: input.signedUrl, cacheControl: PHOTO_REDIRECT_CACHE };
}
