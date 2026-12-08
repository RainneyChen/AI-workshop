import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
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
