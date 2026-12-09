import { test } from "node:test";
import assert from "node:assert/strict";
import { SIGN_BATCH_SIZE, signStoragePaths, type StorageSigner } from "./sign-storage";

function signer(
  impl: StorageSigner["createSignedUrls"],
): StorageSigner {
  return { createSignedUrls: impl };
}

test("signStoragePaths dedupes paths and keeps successful URLs", async () => {
  const calls: string[][] = [];
  const signed = await signStoragePaths(
    signer(async (paths) => {
      calls.push(paths);
      return {
        data: paths.map((path) => ({ path, signedUrl: `https://signed.example/${path}` })),
        error: null,
      };
    }),
    ["a.jpg", "b.jpg", "a.jpg", ""],
    3600,
  );
  assert.deepEqual(calls, [["a.jpg", "b.jpg"]]);
  assert.equal(signed.get("a.jpg"), "https://signed.example/a.jpg");
  assert.equal(signed.get("b.jpg"), "https://signed.example/b.jpg");
  assert.equal(signed.size, 2);
});

test("signStoragePaths signs in batches and keeps earlier batches when one fails", async () => {
  const calls: number[] = [];
  const logs: string[] = [];
  const paths = Array.from({ length: SIGN_BATCH_SIZE + 5 }, (_, i) => `p${i}.jpg`);
  const signed = await signStoragePaths(
    signer(async (batch) => {
      calls.push(batch.length);
      if (calls.length === 2) return { data: null, error: { message: "upstream timeout" } };
      return {
        data: batch.map((path) => ({ path, signedUrl: `https://signed.example/${path}` })),
        error: null,
      };
    }),
    paths,
    60,
    (message) => logs.push(message),
  );
  assert.deepEqual(calls, [SIGN_BATCH_SIZE, 5]);
  assert.equal(signed.size, SIGN_BATCH_SIZE);
  assert.equal(signed.has("p0.jpg"), true);
  assert.equal(signed.has(`p${SIGN_BATCH_SIZE}.jpg`), false);
  assert.match(logs.join("\n"), /upstream timeout/);
});

test("signStoragePaths skips a path error and logs it without dropping the batch", async () => {
  const logs: string[] = [];
  const signed = await signStoragePaths(
    signer(async () => ({
      data: [
        { path: "ok.jpg", signedUrl: "https://signed.example/ok.jpg" },
        { path: "bad.jpg", signedUrl: null, error: "object not found" },
      ],
      error: null,
    })),
    ["ok.jpg", "bad.jpg"],
    60,
    (message) => logs.push(message),
  );
  assert.equal(signed.get("ok.jpg"), "https://signed.example/ok.jpg");
  assert.equal(signed.has("bad.jpg"), false);
  assert.match(logs.join("\n"), /object not found/);
});

test("a thrown batch is logged and does not reject the whole sign", async () => {
  const logs: string[] = [];
  const signed = await signStoragePaths(
    signer(async (batch) => {
      if (batch[0] === "boom.jpg") throw new Error("network down");
      return { data: [{ path: batch[0], signedUrl: "https://signed.example/ok.jpg" }], error: null };
    }),
    ["boom.jpg", "ok.jpg"],
    60,
    (message) => logs.push(message),
  );
  assert.equal(signed.size, 0);
  assert.match(logs.join("\n"), /network down/);
});
