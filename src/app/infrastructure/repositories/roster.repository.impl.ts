import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { DutySummaryDto } from '../../application/dto/duty-summary.dto';
import { DutySlotDto, MonthRosterDto, RosterDayDto } from '../../application/dto/roster.dto';
import { DutySummary } from '../../domain/entities/duty-summary.entity';
import { DutySlot, MonthRoster, RosterDay } from '../../domain/entities/roster-day.entity';
import { RosterRepository } from '../../domain/repositories/roster.repository';
import { Line } from '../../domain/value-objects/line.vo';
import { RosterApi } from '../api/roster.api';
import { parseDayOfWeek, parseLine } from './dto-enum.parser';

function toDutySlot(dto: DutySlotDto): DutySlot {
  return { dutyId: dto.dutyId, line: parseLine(dto.line), staffId: dto.staffId, staffName: dto.staffName };
}

function toDuties(dtos: readonly DutySlotDto[]): Partial<Record<Line, DutySlot>> {
  const duties: Partial<Record<Line, DutySlot>> = {};
  for (const dto of dtos) {
    const slot = toDutySlot(dto);
    duties[slot.line] = slot;
  }
  return duties;
}

function toRosterDay(dto: RosterDayDto): RosterDay {
  return {
    date: dto.date,
    dayOfWeek: parseDayOfWeek(dto.dayOfWeek),
    holiday: dto.holiday,
    holidayName: dto.holidayName,
    duties: toDuties(dto.duties),
  };
}

function toMonthRoster(dto: MonthRosterDto): MonthRoster {
  return { month: dto.month, days: dto.days.map(toRosterDay) };
}

function toDutySummary(dto: DutySummaryDto): DutySummary {
  return {
    staffId: dto.staffId,
    staffName: dto.staffName,
    totalCount: dto.totalCount,
    holidayCount: dto.holidayCount,
  };
}

@Injectable()
export class RosterRepositoryImpl extends RosterRepository {
  private readonly api = inject(RosterApi);

  getMonth(month: string): Observable<MonthRoster> {
    return this.api.getMonth(month).pipe(map(toMonthRoster));
  }

  getDutySummary(staffId: string, month: string): Observable<DutySummary> {
    return this.api.getDutySummary(staffId, month).pipe(map(toDutySummary));
  }
}
