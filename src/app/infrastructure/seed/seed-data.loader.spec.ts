import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SeedData } from './seed.dto';
import { SeedDataLoader } from './seed-data.loader';

const STAFF_URL = 'data/staff.json';
const ROSTER_URL = 'data/roster.json';
const SWAPS_URL = 'data/swaps_seed.json';

describe('SeedDataLoader', () => {
  let loader: SeedDataLoader;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()],
    });
    loader = TestBed.inject(SeedDataLoader);
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('三個檔案平行讀取並組成 SeedData', () => {
    let result: SeedData | undefined;
    loader.load().subscribe((data) => (result = data));

    // 三個請求都已發出，才算平行
    const staffReq = http.expectOne(STAFF_URL);
    const rosterReq = http.expectOne(ROSTER_URL);
    const swapsReq = http.expectOne(SWAPS_URL);

    staffReq.flush([{ id: 'R1-1', name: '醫師甲', level: 'R1', line: '一線' }]);
    rosterReq.flush([{ id: 'D001', date: '2026-12-01', line: '一線', staff: 'R1-1' }]);
    swapsReq.flush([
      {
        id: 'SW01',
        type: '代班',
        requester: 'R1-1',
        target: 'R1-1',
        duty: 'D001',
        duty_back: null,
        status: '待對方同意',
        created_at: '2026-12-03 08:30',
        reason: '補休',
      },
    ]);

    expect(result?.staff).toHaveLength(1);
    expect(result?.duties[0].line).toBe(Line.FIRST);
    expect(result?.swaps[0].status).toBe(SwapStatus.PENDING_TARGET);
  });

  it('任一檔 404 時以 AppError(NotFound) 失敗', () => {
    let error: unknown;
    loader.load().subscribe({ error: (e: unknown) => (error = e) });

    http.expectOne(STAFF_URL).flush([]);
    http.expectOne(ROSTER_URL).flush('', { status: 404, statusText: 'Not Found' });

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).category).toBe(ErrorCategory.NotFound);
  });
});
