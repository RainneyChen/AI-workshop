import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoadingService } from '../../../infrastructure/services/loading.service';
import { CurrentUserStore } from '../../state/current-user.store';
import { buildIdentityOptions } from '../../state/identity-options';
import { RosterStore } from '../../state/roster.store';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private readonly currentUser = inject(CurrentUserStore);
  private readonly rosterStore = inject(RosterStore);
  protected readonly loading = inject(LoadingService);

  protected readonly identityOptions = computed(() => buildIdentityOptions(this.rosterStore.staff()));
  protected readonly currentStaffId = this.currentUser.staffId;

  protected onIdentityChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.currentUser.set(value === '' ? null : value);
  }
}
