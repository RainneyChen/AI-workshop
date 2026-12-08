/** 取得目前時間；測試可替換成固定時間。 */
export abstract class Clock {
  abstract now(): Date;
}
