import { BRAND } from '@/src/config/brand';
import { workspaceBackupSchema } from '@/src/validation/schemas';
import type { WorkspaceBackupPayload } from '@/src/types/finance';

export const BACKUP_SCHEMA_VERSION = 1;

export function serializeWorkspaceBackup(
  data: WorkspaceBackupPayload['data']
): string {
  const payload: WorkspaceBackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    app: BRAND.name,
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateWorkspaceBackup(
  rawJson: string
): { ok: true; payload: WorkspaceBackupPayload } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const result = workspaceBackupSchema.safeParse(parsed);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return {
        ok: false,
        error: `Backup validation failed (${firstIssue?.path.join('.') || 'root'}): ${firstIssue?.message ?? 'Invalid format'}`,
      };
    }
    return { ok: true, payload: result.data };
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON.',
    };
  }
}
