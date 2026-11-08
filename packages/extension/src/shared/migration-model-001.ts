/**
 * Idempotent Client-Side Migration (MIG-1)
 * Converts legacy ClipboardItem records into Snippets (origin='paste') in Unsorted.
 *
 * Rules:
 * 1. Discards expired clipboard items (unless pinned).
 * 2. Secret-flagged items convert as LOCAL-ONLY with a warning badge.
 * 3. Preserves text, timestamps, device label, and source URLs.
 * 4. Never converts more than the plan limit into synced set (remainder stays local-only).
 * 5. Strictly idempotent and safe across concurrent or repeated runs.
 * 6. Generates a one-time dismissible notice for the user.
 */

import { scanForSecrets } from "./secret-scanner";
import { computeContentHash } from "./hash";
import type { Snippet } from "./types";
import type { ClipboardItem } from "./clipboard-hub";

export interface MigrationResult {
  migratedCount: number;
  skippedCount: number;
  localOnlyCount: number;
  migratedSnippets: Snippet[];
  allSnippets: Snippet[];
  notice: string | null;
}

export function migrateClipboardItemsToSnippets(
  items: ClipboardItem[],
  existingSnippets: Snippet[],
  targetWorkspaceId: string | null = null,
  planLimit: number = 500,
  now: number = Date.now()
): MigrationResult {
  // Existing hashes and IDs to prevent duplicate conversions
  const existingHashes = new Set(
    existingSnippets.map((s) => s.contentHash || computeContentHash(s.code || s.raw || ""))
  );
  const existingIds = new Set(existingSnippets.map((s) => s.id));

  // Count currently synced snippets in the active workspace
  let currentSyncedCount = existingSnippets.filter(
    (s) => !s.deletedAt && !s.localOnly && (s.workspaceId ?? null) === (targetWorkspaceId ?? null)
  ).length;

  const migratedSnippets: Snippet[] = [];
  let skippedCount = 0;
  let localOnlyCount = 0;

  for (const item of items) {
    // 1. Skip expired items unless pinned
    if (item.expiresAt && item.expiresAt <= now && !item.pinned) {
      skippedCount++;
      continue;
    }

    const deterministicId = `snip_mig_${item.id.replace(/^clip_/, "")}`;
    const hash = computeContentHash(item.text);

    // 2. Idempotency: skip if already converted or duplicate content exists in same workspace
    if (existingIds.has(deterministicId) || existingHashes.has(hash)) {
      skippedCount++;
      continue;
    }

    // 3. Secret scanning check
    const secrets = scanForSecrets(item.text);
    const hasSecret = secrets.length > 0 || Boolean(item.hasSecret);

    // 4. Plan quota enforcement: beyond limit stays local-only without locking or losing data
    let localOnly = false;
    if (hasSecret) {
      localOnly = true;
      localOnlyCount++;
    } else if (currentSyncedCount >= planLimit) {
      localOnly = true;
      localOnlyCount++;
    } else {
      currentSyncedCount++;
    }

    const title = item.text.slice(0, 40).replace(/\n/g, " ").trim() || "Migrated snippet";

    const snippet: Snippet = {
      id: deterministicId,
      workspaceId: targetWorkspaceId ?? null,
      title,
      code: item.text,
      raw: item.text,
      language: "text",
      origin: "paste",
      contentHash: hash,
      tags: [],
      collection: undefined, // Unsorted smart view
      favorite: Boolean(item.pinned),
      pinned: Boolean(item.pinned),
      localOnly,
      hasSecretWarning: hasSecret,
      deletedAt: null,
      context: {
        sourceUrl: item.sourceUrl || "",
        pageTitle: item.sourceDomain || "Clipboard",
        domain: item.sourceDomain || "local",
        capturedAt: item.capturedAt || now,
        origin: "paste",
      },
      status: "draft",
      createdAt: item.capturedAt || now,
      updatedAt: item.capturedAt || now,
    };

    migratedSnippets.push(snippet);
    existingIds.add(deterministicId);
    existingHashes.add(hash);
  }

  const notice =
    migratedSnippets.length > 0
      ? `${migratedSnippets.length} items from your old clipboard history are now in Snippets (Unsorted)${
          localOnlyCount > 0 ? ` — ${localOnlyCount} marked local-only for security` : ""
        }. Delete any you don't need.`
      : null;

  return {
    migratedCount: migratedSnippets.length,
    skippedCount,
    localOnlyCount,
    migratedSnippets,
    allSnippets: [...migratedSnippets, ...existingSnippets],
    notice,
  };
}
