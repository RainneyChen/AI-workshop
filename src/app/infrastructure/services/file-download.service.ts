import { Injectable } from '@angular/core';

/** 以 Blob 與暫時的 <a download> 觸發瀏覽器下載。 */
@Injectable({ providedIn: 'root' })
export class FileDownloadService {
  download(_filename: string, _content: string): void {
    throw new Error('not implemented');
  }
}
