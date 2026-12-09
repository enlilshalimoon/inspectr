import { test } from "node:test";
import assert from "node:assert/strict";
import { PHOTO_REDIRECT_CACHE, resolvePhotoAccess } from "./photo-access";

test("an anonymous request is rejected", () => {
  assert.deepEqual(
    resolvePhotoAccess({ userId: null, photo: { storage_path: "u/p.jpg" }, signedUrl: "https://signed.example/p" }),
    { status: 401 },
  );
});

test("a missing photo, including one RLS hides, is not found", () => {
  assert.deepEqual(
    resolvePhotoAccess({ userId: "user-1", photo: null, signedUrl: null }),
    { status: 404 },
  );
});

test("a signing failure is an error and does not redirect", () => {
  assert.deepEqual(
    resolvePhotoAccess({ userId: "user-1", photo: { storage_path: "u/p.jpg" }, signedUrl: null }),
    { status: 502 },
  );
});

test("a signed photo redirects with a private cache so the URL can be reused", () => {
  const access = resolvePhotoAccess({
    userId: "user-1",
    photo: { storage_path: "user-1/inspection/photo.jpg" },
    signedUrl: "https://signed.example/photo.jpg?token=abc",
  });
  assert.equal(access.status, 302);
  if (access.status !== 302) return;
  assert.equal(access.location, "https://signed.example/photo.jpg?token=abc");
  assert.equal(access.cacheControl, PHOTO_REDIRECT_CACHE);
  assert.match(access.cacheControl, /private/);
});
