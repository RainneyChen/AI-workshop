import { Observable } from 'rxjs';
import { SwapRequest } from '../entities/swap-request.entity';

export abstract class SwapRepository {
  /** 目前申請的快照；資料層未初始化時為空陣列。 */
  abstract getAll(): readonly SwapRequest[];
  /** 依編號取得申請；找不到為 undefined。 */
  abstract getById(id: string): SwapRequest | undefined;
  abstract watchAll(): Observable<readonly SwapRequest[]>;
  /** 同步寫入，不需訂閱。 */
  abstract add(swap: SwapRequest): void;
  /** 依 id 取代既有申請；同步寫入。 */
  abstract update(swap: SwapRequest): void;
}
