import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, defer } from 'rxjs';
import { ExportRosterCsvUseCase, RosterCsvFile } from '../../application/use-cases/export-roster-csv.use-case';
import { AuditEntry, DutyChange } from '../../domain/entities/audit-entry.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { AuditAction } from '../../domain/value-objects/audit-action.vo';
import { CHIEF_ID, CHIEF_NAME } from '../../domain/value-objects/chief.vo';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { FileDownloadService } from '../../infrastructure/services/file-download.service';
import { LoggerService } from '../../infrastructure/services/logger.service';
import { SEED_STAFF } from '../../testing/seed-fixtures';
import { AuditRowView, AuditStore } from './audit.store';
import { StaffStore } from './staff.store';

/** 每次訂閱建立一個 Subject，方便重試時推送給最新的訂閱。 */
class Feed<T> {
  readonly subjects: Subject<T>[] = [];

  readonly source$ = defer(() => {
    const subject = new Subject<T>();
    this.subjects.push(subject);
    return subject;
  });

  get latest(): Subject<T> {
    return this.subjects[this.subjects.length - 1];
  }

  push(value: T): void {
    this.latest.next(value);
  }
}

/** 與真實 StaffStore 相同的對外行為：醫師清單是 signal，nameOf 讀取它。 */
class FakeStaffStore {
  readonly staff = signal<readonly Staff[]>(SEED_STAFF);

  nameOf(id: string): string {
    if (id === CHIEF_ID) return CHIEF_NAME;
    return this.staff().find((member) => member.id === id)?.name ?? id;
  }
}

const CSV_FILE: RosterCsvFile = { filename: 'roster-2026-12.csv', content: '﻿日期,星期,一線,二線\r\n' };

const D019_CHANGE: DutyChange = {
  dutyId: 'D019',
  date: '2026-12-10',
  line: Line.FIRST,
  fromStaffId: 'R1-2',
  toStaffId: 'R2-1',
};

function createEntry(overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    at: '2026-12-07 10:00',
    actorId: 'R1-2',
    swapId: 'SW13',
    action: AuditAction.CREATE,
    before: null,
    after: SwapStatus.PENDING_TARGET,
    dutyChanges: [],
    ...overrides,
  };
}

describe('AuditStore', () => {
  let audit: Feed<readonly AuditEntry[]>;
  let exportRuns: Subject<RosterCsvFile>[];
  let execute: ReturnType<typeof vi.fn>;
  let download: ReturnType<typeof vi.fn>;
  let logger: { error: ReturnType<typeof vi.fn> };

  function createStore(): AuditStore {
    TestBed.configureTestingModule({
      providers: [
        AuditStore,
        {
          provide: AuditLogRepository,
          useValue: { add: () => undefined, watchAll: () => audit.source$ } satisfies AuditLogRepository,
        },
        { provide: StaffStore, useValue: new FakeStaffStore() },
        { provide: ExportRosterCsvUseCase, useValue: { execute } },
        { provide: FileDownloadService, useValue: { download } },
        { provide: LoggerService, useValue: logger },
      ],
    });
    return TestBed.inject(AuditStore);
  }

  function loadedStore(entries: readonly AuditEntry[]): AuditStore {
    const store = createStore();
    store.load();
    audit.push(entries);
    return store;
  }

  function onlyRow(store: AuditStore): AuditRowView {
    const rows = store.rows();
    expect(rows).toHaveLength(1);
    return rows[0];
  }

  /** 最近一次匯出呼叫的用例結果來源。 */
  function latestExport(): Subject<RosterCsvFile> {
    return exportRuns[exportRuns.length - 1];
  }

  function finishExport(file: RosterCsvFile): void {
    latestExport().next(file);
    latestExport().complete();
  }

  beforeEach(() => {
    audit = new Feed<readonly AuditEntry[]>();
    exportRuns = [];
    execute = vi.fn(() => {
      const subject = new Subject<RosterCsvFile>();
      exportRuns.push(subject);
      return subject;
    });
    download = vi.fn();
    logger = { error: vi.fn() };
  });

  describe('載入狀態', () => {
    it('watchAll 尚未發出 → status 為 loading', () => {
      const store = createStore();

      store.load();

      expect(store.status()).toBe('loading');
    });

    it('watchAll error → status 為 error；再呼叫 load() 並推送 → ready（重試）', () => {
      const store = createStore();
      store.load();
      audit.latest.error(new Error('boom'));

      expect(store.status()).toBe('error');

      store.load();
      audit.push([createEntry()]);

      expect(store.status()).toBe('ready');
      expect(store.rows()).toHaveLength(1);
    });

    it('沒有紀錄 → status 為 ready、rows 為空', () => {
      const store = loadedStore([]);

      expect(store.status()).toBe('ready');
      expect(store.rows()).toEqual([]);
    });
  });

  describe('紀錄文字', () => {
    it('建立紀錄（before 為 null）→ 前一狀態「（無）」、後一狀態「待對方同意」、動作「建立」', () => {
      const store = loadedStore([createEntry()]);

      const row = onlyRow(store);
      expect(row.beforeText).toBe('（無）');
      expect(row.afterText).toBe('待對方同意');
      expect(row.actionLabel).toBe('建立');
      expect(row.at).toBe('2026-12-07 10:00');
      expect(row.swapId).toBe('SW13');
    });

    it("actorId 為 CHIEF → actorName 為 '總醫師（CHIEF）'", () => {
      const store = loadedStore([
        createEntry({
          actorId: CHIEF_ID,
          action: AuditAction.APPROVE,
          before: SwapStatus.PENDING_CHIEF,
          after: SwapStatus.APPROVED,
        }),
      ]);

      expect(onlyRow(store).actorName).toBe('總醫師（CHIEF）');
    });

    it("actorId 為 R2-1 → actorName 為 '住院醫師R2-1（虛構）'", () => {
      const store = loadedStore([createEntry({ actorId: 'R2-1' })]);

      expect(onlyRow(store).actorName).toBe('住院醫師R2-1（虛構）');
    });

    it('核准紀錄含 D019 的班位異動 → changeTexts 為一行班位異動文字', () => {
      const store = loadedStore([
        createEntry({
          actorId: CHIEF_ID,
          swapId: 'SW02',
          action: AuditAction.APPROVE,
          before: SwapStatus.PENDING_CHIEF,
          after: SwapStatus.APPROVED,
          dutyChanges: [D019_CHANGE],
        }),
      ]);

      const row = onlyRow(store);
      expect(row.actionLabel).toBe('核准');
      expect(row.beforeText).toBe('待總醫師核准');
      expect(row.afterText).toBe('已核准');
      expect(row.changeTexts).toEqual(['12/10（四）一線：住院醫師R1-2（虛構） → 住院醫師R2-1（虛構）']);
    });

    it('同意紀錄 → changeTexts 為空', () => {
      const store = loadedStore([
        createEntry({
          actorId: 'R2-1',
          swapId: 'SW02',
          action: AuditAction.AGREE,
          before: SwapStatus.PENDING_TARGET,
          after: SwapStatus.PENDING_CHIEF,
        }),
      ]);

      const row = onlyRow(store);
      expect(row.actionLabel).toBe('同意');
      expect(row.changeTexts).toEqual([]);
    });

    it('後寫入但 at 較早（23:50 之後寫入 09:00）→ 09:00 那筆排在前面', () => {
      const store = loadedStore([
        createEntry({ swapId: 'SW13', at: '2026-12-07 23:50' }),
        createEntry({ swapId: 'SW14', at: '2026-12-07 09:00' }),
      ]);

      expect(store.rows().map((row) => row.at)).toEqual(['2026-12-07 09:00', '2026-12-07 23:50']);
      expect(store.rows().map((row) => row.swapId)).toEqual(['SW14', 'SW13']);
    });
  });

  describe('匯出', () => {
    it('成功 → download 以檔名與用例回傳的內容被呼叫一次，exportError 為 false', () => {
      const store = createStore();

      store.exportCsv();
      finishExport(CSV_FILE);

      expect(download).toHaveBeenCalledTimes(1);
      expect(download).toHaveBeenCalledWith('roster-2026-12.csv', CSV_FILE.content);
      expect(store.exportError()).toBe(false);
    });

    it('用例以錯誤結束 → download 沒被呼叫、exportError 為 true', () => {
      const store = createStore();

      store.exportCsv();
      latestExport().error(new Error('boom'));

      expect(download).not.toHaveBeenCalled();
      expect(store.exportError()).toBe(true);
      expect(store.exporting()).toBe(false);
    });

    it('失敗後再次匯出且成功 → exportError 回到 false', () => {
      const store = createStore();
      store.exportCsv();
      latestExport().error(new Error('boom'));
      expect(store.exportError()).toBe(true);

      store.exportCsv();
      finishExport(CSV_FILE);

      expect(store.exportError()).toBe(false);
      expect(download).toHaveBeenCalledTimes(1);
    });

    it('用例尚未完成 → exporting 為 true；此時再呼叫不重複執行；完成後 exporting 為 false', () => {
      const store = createStore();

      store.exportCsv();
      expect(store.exporting()).toBe(true);

      store.exportCsv();
      expect(execute).toHaveBeenCalledTimes(1);

      finishExport(CSV_FILE);
      expect(store.exporting()).toBe(false);
      expect(download).toHaveBeenCalledTimes(1);
    });
  });
});
