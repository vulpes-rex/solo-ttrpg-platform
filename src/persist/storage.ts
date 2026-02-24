import { readFile, writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { type Campaign } from '../journal/types.js';

const CAMPAIGN_EXTENSION = '.json';

// ── Validation ────────────────────────────────────────────────────────────────

/** Minimal structural check that a parsed object looks like a Campaign. */
function assertCampaign(value: unknown, filePath: string): asserts value is Campaign {
  if (
    value === null ||
    typeof value !== 'object' ||
    !('id' in value) ||
    !('name' in value) ||
    !('chaosFactor' in value) ||
    !('sessions' in value) ||
    !('characters' in value) ||
    !('locations' in value) ||
    !('threads' in value)
  ) {
    throw new Error(`File "${filePath}" does not contain a valid Campaign.`);
  }
}

// ── Core I/O ──────────────────────────────────────────────────────────────────

/**
 * Save a campaign to a JSON file, creating parent directories as needed.
 */
export async function saveCampaign(campaign: Campaign, filePath: string): Promise<void> {
  const dir = filePath.replace(/[\\/][^\\/]*$/, '');
  if (dir && dir !== filePath) {
    await mkdir(dir, { recursive: true });
  }
  await writeFile(filePath, JSON.stringify(campaign, null, 2), 'utf-8');
}

/**
 * Load a campaign from a JSON file.
 * Throws if the file does not exist or does not contain a valid Campaign.
 */
export async function loadCampaign(filePath: string): Promise<Campaign> {
  const raw = await readFile(filePath, 'utf-8');
  const parsed: unknown = JSON.parse(raw);
  assertCampaign(parsed, filePath);
  return parsed;
}

/**
 * Delete a campaign file from disk.
 */
export async function deleteCampaign(filePath: string): Promise<void> {
  await unlink(filePath);
}

// ── Directory helpers ─────────────────────────────────────────────────────────

export interface CampaignSummary {
  id: string;
  name: string;
  chaosFactor: number;
  sessionCount: number;
  updatedAt: string;
  filePath: string;
}

/**
 * List all campaign JSON files in a directory, returning lightweight summaries.
 * Non-campaign JSON files are silently skipped.
 */
export async function listCampaigns(dir: string): Promise<CampaignSummary[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }

  const summaries: CampaignSummary[] = [];

  for (const entry of entries) {
    if (extname(entry) !== CAMPAIGN_EXTENSION) continue;
    const filePath = join(dir, entry);
    try {
      const campaign = await loadCampaign(filePath);
      summaries.push({
        id: campaign.id,
        name: campaign.name,
        chaosFactor: campaign.chaosFactor,
        sessionCount: campaign.sessions.length,
        updatedAt: campaign.updatedAt,
        filePath,
      });
    } catch {
      // Skip files that aren't valid campaigns
    }
  }

  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * Derive a standard file path for a campaign inside a directory.
 * Uses the campaign ID as the filename.
 */
export function campaignFilePath(dir: string, campaignId: string): string {
  return join(dir, `${campaignId}${CAMPAIGN_EXTENSION}`);
}

/**
 * Save a campaign to a directory using the campaign's ID as the filename.
 * Returns the file path it was saved to.
 */
export async function saveCampaignToDir(campaign: Campaign, dir: string): Promise<string> {
  const filePath = campaignFilePath(dir, campaign.id);
  await saveCampaign(campaign, filePath);
  return filePath;
}
