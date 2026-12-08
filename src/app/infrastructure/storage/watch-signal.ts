import { Injector, effect, untracked } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * 把 signal 計算結果轉成 Observable：訂閱後推送目前值，之後每次相依的 signal 變動就推送新值。
 * 取消訂閱時一併銷毀 effect。
 */
export function watchSignal<T>(injector: Injector, read: () => T): Observable<T> {
  return new Observable<T>((subscriber) => {
    const ref = effect(
      () => {
        const value = read();
        // 訂閱者的程式不應被記為這個 effect 的相依
        untracked(() => subscriber.next(value));
      },
      { injector },
    );
    return () => ref.destroy();
  });
}
