import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CHIEF_ID, CHIEF_NAME } from '../../../core/config/app-settings';
import { Staff } from '../../../domain/entities/staff.entity';

@Component({
  selector: 'app-viewer-toolbar',
  templateUrl: './viewer-toolbar.component.html',
  styleUrl: './viewer-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ViewerToolbarComponent {
  readonly staff = input.required<readonly Staff[]>();
  /** 下拉選單目前顯示的醫師；null = 全部。 */
  readonly selectedStaffId = input<string | null>(null);
  readonly onlyMine = input(false);
  /** 目前身分已選擇時才能使用「只看我的班」。 */
  readonly canUseOnlyMine = input(false);

  /** 總醫師不在醫師清單內；以「只看我的班」選到時，才在下拉出現這個選項（停用狀態下顯示目前對象）。 */
  protected readonly chiefId = CHIEF_ID;
  protected readonly chiefName = CHIEF_NAME;

  readonly viewerChange = output<string | null>();
  readonly onlyMineChange = output<boolean>();

  protected onViewerChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.viewerChange.emit(value === '' ? null : value);
  }

  protected onOnlyMineChange(event: Event): void {
    this.onlyMineChange.emit((event.target as HTMLInputElement).checked);
  }
}
