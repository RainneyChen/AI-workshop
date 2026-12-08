import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StaffDto } from '../../application/dto/staff.dto';

@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);

  list(): Observable<StaffDto[]> {
    return this.http.get<StaffDto[]>(`${environment.apiBaseUrl}/staff`);
  }
}
