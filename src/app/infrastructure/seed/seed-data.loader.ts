import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DutySeedDto, SeedData, StaffSeedDto, SwapSeedDto } from './seed.dto';
import { mapSeedData } from './seed.mapper';

@Injectable({ providedIn: 'root' })
export class SeedDataLoader {
  private readonly http = inject(HttpClient);

  /** 平行讀取 staff.json、roster.json、swaps_seed.json 並轉成 SeedData。 */
  load(): Observable<SeedData> {
    const base = environment.seedDataPath;
    return forkJoin({
      staff: this.http.get<readonly StaffSeedDto[]>(`${base}/staff.json`),
      duties: this.http.get<readonly DutySeedDto[]>(`${base}/roster.json`),
      swaps: this.http.get<readonly SwapSeedDto[]>(`${base}/swaps_seed.json`),
    }).pipe(map(mapSeedData));
  }
}
