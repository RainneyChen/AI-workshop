import { Observable } from 'rxjs';
import { SwapRequest } from '../entities/swap-request.entity';

export abstract class SwapRepository {
  /** 目前申請的快照；資料層未初始化時為空陣列。 */
  abstract getAll(): readonly SwapRequest[];
  abstract watchAll(): Observable<readonly SwapRequest[]>;
  /** 同步寫入，不需訂閱。 */
  abstract add(swap: SwapRequest): void;
}
