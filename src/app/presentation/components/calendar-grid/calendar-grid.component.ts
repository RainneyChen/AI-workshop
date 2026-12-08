import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CalendarCell } from '../../../domain/entities/calendar-month.entity';
import { RosterDay } from '../../../domain/entities/roster-day.entity';
import { DayOfWeek } from '../../../domain/value-objects/day-of-week.vo';
import { Line } from '../../../domain/value-objects/line.vo';
import { DAY_OF_WEEK_LABELS, LINE_LABELS } from '../../../shared/constants/labels';

const EMPTY_SLOT_TEXT = '—';
const WEEK_HEADER_ORDER: readonly DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];
const LINE_ORDER: readonly Line[] = [Line.FIRST, Line.SECOND];

interface SlotView {
  readonly dutyId: string | null;
  readonly lineLabel: string;
  readonly name: string;
  readonly empty: boolean;
  readonly highlighted: boolean;
  readonly dimmed: boolean;
  /** 可點擊申請換班（屬於目前身分）。 */
  readonly selectable: boolean;
  /** 可點擊班位按鈕的 aria-label；不可點擊時為 null。 */
  readonly selectLabel: string | null;
}

interface DayCellView {
  readonly dayNumber: number;
  readonly holiday: boolean;
  readonly ariaLabel: string;
  readonly slots: readonly SlotView[];
}

type CellView = DayCellView | null;

@Component({
  selector: 'app-calendar-grid',
  templateUrl: './calendar-grid.component.html',
  styleUrl: './calendar-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarGridComponent {
  readonly weeks = input.required<readonly (readonly CalendarCell[])[]>();
  /** 要醒目標示的醫師；null = 不標示。 */
  readonly highlightStaffId = input<string | null>(null);
  /** 可點擊申請換班的醫師（目前身分）；null = 沒有可點擊的班位。 */
  readonly selectableStaffId = input<string | null>(null);
  /** 使用者點擊可申請的班位時，送出班號。 */
  readonly dutySelected = output<string>();

  protected readonly headers = WEEK_HEADER_ORDER.map((day) => DAY_OF_WEEK_LABELS[day]);

  protected readonly rows = computed<readonly (readonly CellView[])[]>(() => {
    const highlightId = this.highlightStaffId();
    const selectableId = this.selectableStaffId();
    return this.weeks().map((week) =>
      week.map((cell) => (cell === null ? null : this.toCellView(cell, highlightId, selectableId))),
    );
  });

  private toCellView(day: RosterDay, highlightId: string | null, selectableId: string | null): DayCellView {
    const month = Number(day.date.slice(5, 7));
    const dayNumber = Number(day.date.slice(8, 10));

    const slots = LINE_ORDER.map((line): SlotView => {
      const slot = day.duties[line];
      const highlighted = slot !== undefined && highlightId !== null && slot.staffId === highlightId;
      const selectable = slot !== undefined && selectableId !== null && slot.staffId === selectableId;
      return {
        dutyId: slot?.dutyId ?? null,
        lineLabel: LINE_LABELS[line],
        name: slot?.staffName ?? EMPTY_SLOT_TEXT,
        empty: slot === undefined,
        highlighted,
        dimmed: slot !== undefined && highlightId !== null && !highlighted,
        selectable,
        selectLabel: selectable ? `申請換班：${month}月${dayNumber}日 ${LINE_LABELS[line]}，${slot.staffName}` : null,
      };
    });

    const holidayText = day.holiday ? ' 假日' : '';
    const dutyText = slots.map((s) => `${s.lineLabel} ${s.empty ? '無班位' : s.name}`).join('，');
    const ariaLabel = `${month}月${dayNumber}日 星期${DAY_OF_WEEK_LABELS[day.dayOfWeek]}${holidayText}，${dutyText}`;

    return { dayNumber, holiday: day.holiday, ariaLabel, slots };
  }
}
