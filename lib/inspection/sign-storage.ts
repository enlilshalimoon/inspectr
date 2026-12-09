// Batch signing for private inspection photos. One createSignedUrls call for
// hundreds of paths can fail as a whole; ignoring that error used to leave
// every Review tile blank. Dedup, sign in small batches, and keep the URLs
// that succeeded when a batch fails.

export const SIGN_BATCH_SIZE = 100;

export type SignedPath = {
  path: string | null;
  signedUrl?: string | null;
  error?: string | null;
};

export type StorageSigner = {
  createSignedUrls: (
    paths: string[],
    expiresIn: number,
  ) => Promise<{
    data: SignedPath[] | null;
    error: { message: string } | null;
  }>;
};

export async function signStoragePaths(
  signer: StorageSigner,
  paths: string[],
  expiresIn: number,
  log: (message: string) => void = (message) => console.error(message),
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((path) => path.length > 0))];
  const signed = new Map<string, string>();
  for (let i = 0; i < unique.length; i += SIGN_BATCH_SIZE) {
    const batch = unique.slice(i, i + SIGN_BATCH_SIZE);
    try {
      const { data, error } = await signer.createSignedUrls(batch, expiresIn);
      if (error) {
        log(`[signStoragePaths] batch failed (${batch.length} paths): ${error.message}`);
        continue;
      }
      for (const item of data ?? []) {
        if (item.error) {
          log(`[signStoragePaths] path failed${item.path ? ` (${item.path})` : ""}: ${item.error}`);
        }
        if (item.signedUrl && item.path) signed.set(item.path, item.signedUrl);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`[signStoragePaths] batch threw (${batch.length} paths): ${message}`);
    }
  }
  return signed;
}
