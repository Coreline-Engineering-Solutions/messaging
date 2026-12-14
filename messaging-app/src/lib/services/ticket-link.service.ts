import { Inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { MESSAGING_CONFIG, MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { MessagingApiService } from './messaging-api.service';

export interface TicketFile {
  file_id: string;
  filename?: string;
}

export interface TicketComment {
  message: string;
  user: string;
  timestamp: string;
  attachments?: TicketFile[];
}

/** Enough of a ticket for the webview chat to show and update it. */
export interface LinkedTicket {
  pk: number;
  ticket_ref: string;
  type?: string;
  type_detail?: string;
  department?: string;
  platform?: string;
  comments?: string | null;
  ticket_status?: string;
  priority_level?: string;
  person_responsible?: string;
  user_requested?: string;
  user_information?: { members?: string[] } | null;
  service_comments?: TicketComment[];
  attachments?: TicketFile[] | null;
  subtasks?: TicketSubtask[] | null;
  db_gid?: string | null;
  title?: string | null;
}

export interface TicketSubtask {
  id: string;
  title: string;
  done?: boolean;
  added_by?: string;
}

@Injectable({ providedIn: 'root' })
export class TicketLinkService {
  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private api: MessagingApiService,
    @Inject(MESSAGING_CONFIG) private config: MessagingConfig,
  ) {}

  get enabled(): boolean {
    return !!(this.config.ticketApiUrl || '').trim();
  }

  private base(): string {
    return (this.config.ticketApiUrl || '').replace(/\/$/, '');
  }

  private headers(): Record<string, string> {
    const gid = this.auth.sessionGid || '';
    const headers: Record<string, string> = {};
    const dbGid = this.api.getActiveDbGid();
    if (dbGid) headers['X-Ticket-Db'] = dbGid;
    if (gid) {
      headers['X-Session-GID'] = gid;
      headers['X-Messaging-Session'] = gid;
    }
    return headers;
  }

  get actor(): string {
    return this.auth.currentContact?.email || this.auth.currentContact?.username || '';
  }

  listTickets(): Observable<LinkedTicket[]> {
    return this.http.get<LinkedTicket[]>(`${this.base()}/tickets`, { headers: this.headers() });
  }

  getTicket(ticketRef: string): Observable<LinkedTicket> {
    return this.http.get<LinkedTicket>(
      `${this.base()}/tickets/${encodeURIComponent(ticketRef)}`,
      { headers: this.headers() },
    );
  }

  addComment(
    pk: number,
    message: string,
    files: { file_id: string; filename: string }[],
  ): Observable<LinkedTicket> {
    return this.http.post<LinkedTicket>(`${this.base()}/tickets/${pk}/messages`, {
      message,
      user: this.actor,
      attachment_ids: files.map((file) => file.file_id),
      filenames: files.map((file) => file.filename),
    }, { headers: this.headers() });
  }

  addAttachments(pk: number, files: { file_id: string; filename: string }[]): Observable<LinkedTicket> {
    return this.http.patch<LinkedTicket>(`${this.base()}/tickets/${pk}`, {
      add_attachment_ids: files.map((file) => file.file_id),
      add_filenames: files.map((file) => file.filename),
    }, { headers: this.headers() });
  }

  fileDataUrl(fileId: string): Observable<string> {
    const body = new FormData();
    body.append('file_id', fileId);
    return this.http.post<{ mime_type?: string; base64_data?: string }>(
      `${this.base()}/storage/retrieve`,
      body,
      { headers: this.headers() },
    ).pipe(map((file) => `data:${file.mime_type || 'application/octet-stream'};base64,${file.base64_data || ''}`));
  }

  downloadFile(fileId: string, filename?: string): void {
    const body = new FormData();
    body.append('file_id', fileId);
    this.http.post<{ mime_type?: string; base64_data?: string; filename?: string }>(
      `${this.base()}/storage/retrieve`,
      body,
      { headers: this.headers() },
    ).subscribe({
      next: (file) => {
        if (!file.base64_data) return;
        const mime = file.mime_type || 'application/octet-stream';
        const binary = atob(file.base64_data);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename || file.filename || 'attachment';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      },
    });
  }

  setStatus(pk: number, ticketStatus: string): Observable<LinkedTicket> {
    return this.http.patch<LinkedTicket>(`${this.base()}/tickets/${pk}`, {
      ticket_status: ticketStatus,
    }, { headers: this.headers() });
  }

  setTitle(pk: number, title: string): Observable<LinkedTicket> {
    return this.http.patch<LinkedTicket>(`${this.base()}/tickets/${pk}`, {
      title: title.trim(),
    }, { headers: this.headers() });
  }

  addSubtask(pk: number, title: string): Observable<LinkedTicket> {
    return this.http.post<LinkedTicket>(`${this.base()}/tickets/${pk}/subtasks`, {
      title,
      priority: 'Med',
    }, { headers: this.headers() });
  }

  setSubtaskDone(pk: number, subtaskId: string, done: boolean): Observable<LinkedTicket> {
    return this.http.patch<LinkedTicket>(`${this.base()}/tickets/${pk}/subtasks/${encodeURIComponent(subtaskId)}`, {
      done,
    }, { headers: this.headers() });
  }

  removeSubtask(pk: number, subtaskId: string): Observable<LinkedTicket> {
    return this.http.delete<LinkedTicket>(
      `${this.base()}/tickets/${pk}/subtasks/${encodeURIComponent(subtaskId)}`,
      { headers: this.headers() },
    );
  }

  memberCandidates(pk: number): Observable<Array<{
    contact_id: string | number;
    email?: string;
    username?: string;
    first_name?: string;
    last_name?: string;
    company?: string;
  }>> {
    return this.http.get<Array<{
      contact_id: string | number;
      email?: string;
      username?: string;
      first_name?: string;
      last_name?: string;
      company?: string;
    }>>(`${this.base()}/tickets/${pk}/member-candidates`, { headers: this.headers() });
  }

  addMember(pk: number, email: string): Observable<LinkedTicket> {
    return this.http.post<LinkedTicket>(`${this.base()}/tickets/${pk}/members`, { email }, { headers: this.headers() });
  }

  removeMember(pk: number, email: string): Observable<LinkedTicket> {
    return this.http.request<LinkedTicket>('DELETE', `${this.base()}/tickets/${pk}/members`, {
      body: { email },
      headers: this.headers(),
    });
  }

  connectLive(onTicket: (event: { ticket_ref: string; ticket_status: string }) => void): () => void {
    const httpBase = this.base();
    const gid = this.auth.sessionGid;
    if (!httpBase || !gid || typeof WebSocket === 'undefined') return () => undefined;
    const url = httpBase.replace(/^http/i, 'ws') + '/tickets/ws';
    let socket: WebSocket | null = null;
    let stopped = false;
    let ping: ReturnType<typeof setInterval> | null = null;
    const open = () => {
      if (stopped) return;
      socket = new WebSocket(url);
      socket.onopen = () => {
        socket?.send(JSON.stringify({ type: 'auth', session_gid: gid }));
        ping = setInterval(() => socket?.send(JSON.stringify({ type: 'ping' })), 25000);
      };
      socket.onmessage = (event) => {
        try {
          const body = JSON.parse(event.data);
          const ref = body?.data?.ticket_ref;
          if (body?.type === 'ticket_updated' || body?.type === 'service_comment') {
            onTicket({
              ticket_ref: ref ? String(ref) : '',
              ticket_status: body?.data?.ticket_status ? String(body.data.ticket_status) : '',
            });
          }
        } catch { /* ignore */ }
      };
      socket.onclose = () => {
        if (ping) clearInterval(ping);
        if (!stopped) setTimeout(open, 2000);
      };
    };
    open();
    return () => {
      stopped = true;
      if (ping) clearInterval(ping);
      socket?.close();
    };
  }

  uploadFiles(files: File[]): Observable<{ file_id: string; filename: string }[]> {
    if (!files.length) return of([]);
    const uploads = files.map((file) => {
      const body = new FormData();
      body.append('file', file, file.name);
      body.append('category', 'ticket_attachments');
      return this.http.post<{ file_id?: string }>(`${this.base()}/storage/upload`, body, {
        headers: this.headers(),
      }).pipe(map((result) => ({
        file_id: (result.file_id || '').trim(),
        filename: file.name,
      })));
    });
    return forkJoin(uploads);
  }
}
