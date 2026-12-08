import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DutySummaryDto } from '../../application/dto/duty-summary.dto';
import { MonthRosterDto } from '../../application/dto/roster.dto';

@Injectable({ providedIn: 'root' })
export class RosterApi {
  private readonly http = inject(HttpClient);

  getMonth(month: string): Observable<MonthRosterDto> {
    const params = new HttpParams().set('month', month);
    return this.http.get<MonthRosterDto>(`${environment.apiBaseUrl}/roster`, { params });
  }

  getDutySummary(staffId: string, month: string): Observable<DutySummaryDto> {
    const params = new HttpParams().set('month', month);
    return this.http.get<DutySummaryDto>(
      `${environment.apiBaseUrl}/staff/${encodeURIComponent(staffId)}/duty-summary`,
      { params },
    );
  }
}
