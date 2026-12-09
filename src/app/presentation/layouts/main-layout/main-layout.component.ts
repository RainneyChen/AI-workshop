import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { LoadingService } from '../../../infrastructure/services/loading.service';
import { ConsistencyStore } from '../../state/consistency.store';
import { CurrentUserStore } from '../../state/current-user.store';
import { buildIdentityOptions } from '../../state/identity-options';
import { StaffStore } from '../../state/staff.store';
import { SwapInboxStore } from '../../state/swap-inbox.store';

const SWAP_REQUEST_PATH = '/swap/new';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent implements OnInit {
  private readonly currentUser = inject(CurrentUserStore);
  private readonly staffStore = inject(StaffStore);
  private readonly swapInbox = inject(SwapInboxStore);
  private readonly router = inject(Router);
  protected readonly pendingCount = this.swapInbox.pendingCount;
  protected readonly loading = inject(LoadingService);
  protected readonly consistencyStore = inject(ConsistencyStore);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly identityOptions = computed(() => buildIdentityOptions(this.staffStore.staff()));
  protected readonly currentStaffId = this.currentUser.staffId;
  /** 申請頁開啟時鎖定身分下拉。 */
  protected readonly identityLocked = computed(() => this.currentUrl().split(/[?#]/)[0] === SWAP_REQUEST_PATH);

  ngOnInit(): void {
    this.staffStore.load();
    this.swapInbox.load();
    this.consistencyStore.load();
  }

  protected onIdentityChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.currentUser.set(value === '' ? null : value);
  }
}
