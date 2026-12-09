import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface RosterCsvFile {
  readonly filename: string;
  readonly content: string;
}

/** 取匯出當下的班表（watchMonth 的第一個值）組成 CSV。 */
@Injectable({ providedIn: 'root' })
export class ExportRosterCsvUseCase {
  execute(): Observable<RosterCsvFile> {
    throw new Error('not implemented');
  }
}
