import { Injectable, inject } from '@angular/core';
import { Observable, map, take } from 'rxjs';
import { ROSTER_MONTH } from '../../core/config/app-settings';
import { RosterRepository } from '../../domain/repositories/roster.repository';
import { buildRosterCsv, csvFilename } from '../services/roster-csv';

export interface RosterCsvFile {
  readonly filename: string;
  readonly content: string;
}

/** 取匯出當下的班表（watchMonth 的第一個值）組成 CSV。 */
@Injectable({ providedIn: 'root' })
export class ExportRosterCsvUseCase {
  private readonly rosterRepository = inject(RosterRepository);

  execute(): Observable<RosterCsvFile> {
    return this.rosterRepository.watchMonth(ROSTER_MONTH).pipe(
      take(1),
      map((roster) => ({ filename: csvFilename(ROSTER_MONTH), content: buildRosterCsv(roster.days) })),
    );
  }
}
