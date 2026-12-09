import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { AuditStore } from '../../state/audit.store';

@Component({
  selector: 'app-audit-page',
  providers: [AuditStore],
  templateUrl: './audit-page.component.html',
  styleUrl: './audit-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditPageComponent implements OnInit {
  protected readonly store = inject(AuditStore);

  protected readonly errorMessage = '載入異動紀錄失敗，請稍後再試。';

  ngOnInit(): void {
    this.store.load();
  }
}
