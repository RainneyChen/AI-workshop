import { Duty } from '../../domain/entities/duty.entity';
import { Staff } from '../../domain/entities/staff.entity';
import { SwapRequest } from '../../domain/entities/swap-request.entity';
import { AppError, ErrorCategory } from '../../domain/errors/app-error.error';
import { Line } from '../../domain/value-objects/line.vo';
import { SwapStatus } from '../../domain/value-objects/swap-status.vo';
import { SwapType } from '../../domain/value-objects/swap-type.vo';
import { DutySeedDto, RawSeedData, SeedData, StaffSeedDto, SwapSeedDto } from './seed.dto';

const INVALID_SEED_MESSAGE = '種子資料格式不正確，請稍後再試。';

const LINE_BY_LABEL: ReadonlyMap<string, Line> = new Map([
  ['一線', Line.FIRST],
  ['二線', Line.SECOND],
]);

const SWAP_TYPE_BY_LABEL: ReadonlyMap<string, SwapType> = new Map([
  ['互換', SwapType.SWAP],
  ['代班', SwapType.COVER],
]);

const SWAP_STATUS_BY_LABEL: ReadonlyMap<string, SwapStatus> = new Map([
  ['待對方同意', SwapStatus.PENDING_TARGET],
  ['待總醫師核准', SwapStatus.PENDING_CHIEF],
  ['已核准', SwapStatus.APPROVED],
  ['已拒絕', SwapStatus.REJECTED],
  ['已撤回', SwapStatus.WITHDRAWN],
]);

function invalidSeed(): AppError {
  return new AppError(ErrorCategory.Unknown, INVALID_SEED_MESSAGE);
}

function lookup<T>(table: ReadonlyMap<string, T>, label: string): T {
  const value = table.get(label);
  if (value === undefined) {
    throw invalidSeed();
  }
  return value;
}

function toStaff(dto: StaffSeedDto): Staff {
  return { id: dto.id, name: dto.name, level: dto.level, line: lookup(LINE_BY_LABEL, dto.line) };
}

function toDuty(dto: DutySeedDto, staffIds: ReadonlySet<string>): Duty {
  if (!staffIds.has(dto.staff)) {
    throw invalidSeed();
  }
  return { dutyId: dto.id, date: dto.date, line: lookup(LINE_BY_LABEL, dto.line), staffId: dto.staff };
}

function toSwap(dto: SwapSeedDto): SwapRequest {
  return {
    id: dto.id,
    type: lookup(SWAP_TYPE_BY_LABEL, dto.type),
    requesterId: dto.requester,
    targetId: dto.target,
    dutyId: dto.duty,
    dutyBackId: dto.duty_back,
    status: lookup(SWAP_STATUS_BY_LABEL, dto.status),
    createdAt: dto.created_at,
    reason: dto.reason,
  };
}

/** 種子 DTO 轉領域物件；未知的線別、類型、狀態或不存在的醫師丟 AppError。 */
export function mapSeedData(raw: RawSeedData): SeedData {
  const staff = raw.staff.map(toStaff);
  const staffIds = new Set(staff.map((member) => member.id));
  return {
    staff,
    duties: raw.duties.map((dto) => toDuty(dto, staffIds)),
    swaps: raw.swaps.map(toSwap),
  };
}
