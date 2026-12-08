import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
  readonly lineLabel: string;
  readonly name: string;
  readonly empty: boolean;
  readonly highlighted: boolean;
  readonly dimmed: boolean;
}

interface DayCellView {
  readonly dayNumber: number;
  readonly holiday: boolean;
  readonly holidayName: string | null;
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

  protected readonly headers = WEEK_HEADER_ORDER.map((day) => DAY_OF_WEEK_LABELS[day]);

  protected readonly rows = computed<readonly (readonly CellView[])[]>(() => {
    const highlightId = this.highlightStaffId();
    return this.weeks().map((week) => week.map((cell) => (cell === null ? null : this.toCellView(cell, highlightId))));
  });

  private toCellView(day: RosterDay, highlightId: string | null): DayCellView {
    const month = Number(day.date.slice(5, 7));
    const dayNumber = Number(day.date.slice(8, 10));

    const slots = LINE_ORDER.map((line): SlotView => {
      const slot = day.duties[line];
      const highlighted = slot !== undefined && highlightId !== null && slot.staffId === highlightId;
      return {
        lineLabel: LINE_LABELS[line],
        name: slot?.staffName ?? EMPTY_SLOT_TEXT,
        empty: slot === undefined,
        highlighted,
        dimmed: slot !== undefined && highlightId !== null && !highlighted,
      };
    });

    const holidayText = day.holiday ? ` 假日${day.holidayName ? ` ${day.holidayName}` : ''}` : '';
    const dutyText = slots.map((s) => `${s.lineLabel} ${s.empty ? '無班位' : s.name}`).join('，');
    const ariaLabel = `${month}月${dayNumber}日 星期${DAY_OF_WEEK_LABELS[day.dayOfWeek]}${holidayText}，${dutyText}`;

    return { dayNumber, holiday: day.holiday, holidayName: day.holidayName, ariaLabel, slots };
  }
}
