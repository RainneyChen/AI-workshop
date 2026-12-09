import { AuditEntry } from '../entities/audit-entry.entity';

/**
 * 依寫入順序由新到舊：陣列中位置較後（較晚寫入）的在前，不看 at。
 * 不修改輸入，回傳新陣列。
 */
export function sortAuditEntries(_entries: readonly AuditEntry[]): readonly AuditEntry[] {
  throw new Error('not implemented');
}
