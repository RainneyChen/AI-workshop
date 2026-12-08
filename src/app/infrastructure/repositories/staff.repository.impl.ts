import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { StaffDto } from '../../application/dto/staff.dto';
import { Staff } from '../../domain/entities/staff.entity';
import { StaffRepository } from '../../domain/repositories/staff.repository';
import { StaffApi } from '../api/staff.api';
import { parseLine } from './dto-enum.parser';

function toStaff(dto: StaffDto): Staff {
  return { id: dto.id, name: dto.name, level: dto.level, line: parseLine(dto.line) };
}

@Injectable()
export class StaffRepositoryImpl extends StaffRepository {
  private readonly api = inject(StaffApi);

  list(): Observable<readonly Staff[]> {
    return this.api.list().pipe(map((dtos) => dtos.map(toStaff)));
  }
}
