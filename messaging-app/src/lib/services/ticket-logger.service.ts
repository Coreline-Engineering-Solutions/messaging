import { Inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin } from 'rxjs';
import { map } from 'rxjs/operators';
import { MESSAGING_CONFIG, MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { TicketDomainOption } from '../utils/ticket-form-options';

export interface TicketLogPayload {
  type: string;
  type_detail: string;
  department: string;
  platform: string;
  comments: string;
  user_requested: string;
}

export interface TicketLogResult {
  ticket_ref: string;
}

@Injectable({ providedIn: 'root' })
export class TicketLoggerService {
  constructor(
    private http: HttpClient,
    private auth: AuthService,
    @Inject(MESSAGING_CONFIG) private config: MessagingConfig
  ) {}

  get enabled(): boolean {
    return !!(this.config.ticketApiUrl || '').trim();
  }

  loadFormOptions(): Observable<{
    types: TicketDomainOption[];
    details: TicketDomainOption[];
    departments: TicketDomainOption[];
    tools: TicketDomainOption[];
  }> {
    const headers = this.sessionHeaders();
    const base = this.apiBase();
    const active = (rows: TicketDomainOption[] | null) =>
      (rows || []).filter((row) => row.is_active !== false);

    return forkJoin({
      types: this.http.get<TicketDomainOption[]>(`${base}/domain/ticket-types`, { headers }),
      details: this.http.get<TicketDomainOption[]>(`${base}/domain/ticket-type-details`, { headers }),
      departments: this.http.get<TicketDomainOption[]>(`${base}/domain/departments`, { headers }),
      tools: this.http.get<TicketDomainOption[]>(`${base}/domain/my-tools`, { headers }),
    }).pipe(
      map((rows) => ({
        types: active(rows.types),
        details: active(rows.details),
        departments: active(rows.departments),
        tools: active(rows.tools),
      }))
    );
  }

  createTicket(payload: TicketLogPayload): Observable<TicketLogResult> {
    return this.http.post<TicketLogResult>(`${this.apiBase()}/tickets`, payload, {
      headers: this.sessionHeaders(),
    });
  }

  reporterEmail(): string {
    const contactEmail = this.auth.currentContact?.email?.trim();
    if (contactEmail) return contactEmail;
    const match = document.cookie.match(/(?:^|; )user_email=([^;]*)/);
    return match ? decodeURIComponent(match[1]).trim() : '';
  }

  failureMessage(error: unknown): string {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    const detail = error instanceof HttpErrorResponse
      ? (typeof error.error?.detail === 'string' ? error.error.detail : '')
      : '';
    if (detail) return detail;
    if (status === 400 || status === 401) {
      return 'Your session is not valid for tickets. Sign out and sign in again, then try again.';
    }
    if (status === 503) {
      return 'Tickets are unavailable for a moment because your sign-in could not be checked. Try again in a minute.';
    }
    if (!status) {
      return 'Could not reach the ticket service. Check your connection and try again.';
    }
    return 'Failed to create ticket. Please try again.';
  }

  private apiBase(): string {
    return (this.config.ticketApiUrl || '').replace(/\/$/, '');
  }

  private sessionHeaders(): Record<string, string> {
    const sessionGid = this.auth.sessionGid;
    return sessionGid ? { 'X-Session-GID': sessionGid } : {};
  }
}
