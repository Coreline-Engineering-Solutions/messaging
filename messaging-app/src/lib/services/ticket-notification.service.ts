import { Inject, Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subscription, of } from 'rxjs';
import { catchError, filter, skip, tap } from 'rxjs/operators';
import { MESSAGING_CONFIG, MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { MessagingWebSocketService } from './messaging-websocket.service';
import { TicketNotificationItem } from '../models/ticket-notification.model';
import { TicketLinkService } from './ticket-link.service';
import { MessagingApiService } from './messaging-api.service';
import { MessagingStoreService } from './messaging-store.service';

@Injectable({ providedIn: 'root' })
export class TicketNotificationService implements OnDestroy {
  private readonly tickets$ = new BehaviorSubject<TicketNotificationItem[]>([]);
  private readonly unseenCount$ = new BehaviorSubject<number>(0);
  private wsSub: Subscription | null = null;
  private wsStatusSub: Subscription | null = null;
  private listening = false;
  private stopLive: (() => void) | null = null;
  private dbSub: Subscription | null = null;

  readonly tickets = this.tickets$.asObservable();
  readonly unseenCount = this.unseenCount$.asObservable();

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private ws: MessagingWebSocketService,
    private ticketLink: TicketLinkService,
    private api: MessagingApiService,
    private store: MessagingStoreService,
    @Inject(MESSAGING_CONFIG) private config: MessagingConfig
  ) {}

  get enabled(): boolean {
    return !!this.config.enableTicketNotifications && !!this.config.ticketApiUrl;
  }

  get hasTickets(): boolean {
    return this.tickets$.value.length > 0;
  }

  ngOnDestroy(): void {
    this.stopListening();
  }

  /** @deprecated Use startListening */
  startPolling(): void {
    this.startListening();
  }

  /** @deprecated Use stopListening */
  stopPolling(): void {
    this.stopListening();
  }

  startListening(): void {
    if (!this.enabled || this.listening) return;
    this.listening = true;
    this.refresh();

    this.wsSub = this.ws.onMessage$
      .pipe(filter((msg) => msg.type === 'ticket_assigned' || msg.type === 'ticket_closed'))
      .subscribe((msg) => this.handleTicketEvent(msg.type, msg.data));

    this.wsStatusSub = this.ws.status$
      .pipe(filter((status) => status === 'authenticated'))
      .subscribe(() => this.refresh());
    this.stopLive = this.ticketLink.connectLive((event) => this.applyLiveTicket(event));
    this.dbSub = this.store.activeDbGid.pipe(skip(1)).subscribe(() => {
      this.tickets$.next([]);
      this.unseenCount$.next(0);
      this.refresh();
    });
  }

  stopListening(): void {
    this.wsSub?.unsubscribe();
    this.wsSub = null;
    this.wsStatusSub?.unsubscribe();
    this.wsStatusSub = null;
    this.stopLive?.();
    this.stopLive = null;
    this.dbSub?.unsubscribe();
    this.dbSub = null;
    this.listening = false;
  }

  refresh(): void {
    const email = this.getUserEmail();
    if (!email) return;

    this.fetchUnseenCount(email).subscribe();
    this.fetchTickets(email).subscribe();
  }

  loadTickets(): void {
    const email = this.getUserEmail();
    if (!email) return;
    this.fetchTickets(email).subscribe();
  }

  markSeen(ticket: TicketNotificationItem): void {
    const email = this.getUserEmail();
    if (!email || ticket.is_seen) return;

    const base = this.apiBase();
    this.http
      .post(`${base}/notifications/mark-seen/${encodeURIComponent(ticket.ticket_ref)}`, null, {
        params: { user_email: email },
        headers: this.sessionHeaders(),
      })
      .pipe(catchError(() => of(null)))
      .subscribe(() => {
        const next = this.tickets$.value.map((t) =>
          t.ticket_ref === ticket.ticket_ref ? { ...t, is_seen: true } : t
        );
        this.tickets$.next(next);
        this.unseenCount$.next(next.filter((item) => !item.is_seen).length);
      });
  }

  navigateToDashboard(): void {
    const url = this.config.ticketDashboardUrl;
    if (!url) return;

    try {
      const target = new URL(url, window.location.origin);
      if (target.origin === window.location.origin) {
        window.location.assign(target.href);
      } else {
        window.open(target.href, '_blank', 'noopener');
      }
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  }

  private handleTicketEvent(type: string, data: Record<string, unknown> | undefined): void {
    if (type === 'ticket_assigned' || type === 'ticket_closed') {
      this.loadTickets();
      const email = this.getUserEmail();
      if (email) this.fetchUnseenCount(email).subscribe();
    }
  }

  private applyLiveTicket(event: { ticket_ref: string; ticket_status: string }): void {
    const status = (event.ticket_status || '').trim().toLowerCase();
    if (event.ticket_ref && status === 'closed') {
      const next = this.tickets$.value.filter((ticket) => ticket.ticket_ref !== event.ticket_ref);
      this.tickets$.next(next);
      this.unseenCount$.next(next.filter((ticket) => !ticket.is_seen).length);
    } else if (event.ticket_ref && status) {
      const rows = this.tickets$.value;
      const known = rows.some((ticket) => ticket.ticket_ref === event.ticket_ref);
      const next = known
        ? rows.map((ticket) => ticket.ticket_ref === event.ticket_ref
          ? { ...ticket, ticket_status: event.ticket_status, is_seen: false }
          : ticket)
        : rows;
      this.tickets$.next(next);
      this.unseenCount$.next(next.filter((ticket) => !ticket.is_seen).length);
    }
    this.loadTickets();
  }

  private apiBase(): string {
    return (this.config.ticketApiUrl || '').replace(/\/$/, '');
  }

  /** The ticketing API rejects notification calls (400) that do not name the session. */
  private sessionHeaders(): Record<string, string> {
    const sessionGid = this.auth.sessionGid;
    const headers: Record<string, string> = {};
    const dbGid = this.api.getActiveDbGid();
    if (dbGid) headers['X-Ticket-Db'] = dbGid;
    if (sessionGid) headers['X-Session-GID'] = sessionGid;
    return headers;
  }

  private fetchTickets(email: string): Observable<TicketNotificationItem[]> {
    return this.http
      .get<TicketNotificationItem[]>(`${this.apiBase()}/notifications/ticket-work/${encodeURIComponent(email)}`, {
        headers: this.sessionHeaders(),
      })
      .pipe(
        tap((tickets) => {
          const dbGid = this.api.getActiveDbGid();
          const seen = new Set<string>();
          const rows = (tickets || []).filter((ticket) => {
            if ((ticket.ticket_status || '').trim().toLowerCase() === 'closed') return false;
            const ref = (ticket.ticket_ref || '').trim();
            if (!ref || seen.has(ref)) return false;
            const ticketDb = String(ticket.db_gid || '').trim();
            if (dbGid && ticketDb && ticketDb !== dbGid) return false;
            seen.add(ref);
            return true;
          });
          this.tickets$.next(rows);
          this.unseenCount$.next(rows.filter((ticket) => !ticket.is_seen).length);
        }),
        catchError(() => {
          this.tickets$.next([]);
          return of([]);
        })
      );
  }

  private fetchUnseenCount(email: string): Observable<{ count: number }> {
    return this.http
      .get<{ count: number }>(`${this.apiBase()}/notifications/unseen-count/${encodeURIComponent(email)}`, {
        headers: this.sessionHeaders(),
      })
      .pipe(
        tap(() => undefined),
        catchError(() => of({ count: 0 }))
      );
  }

  private getUserEmail(): string | null {
    const contactEmail = this.auth.currentContact?.email?.trim();
    if (contactEmail) return contactEmail;

    const sessionRaw = localStorage.getItem('session');
    if (sessionRaw) {
      try {
        const parsed = JSON.parse(sessionRaw);
        const email = (parsed.email || parsed.user_email || '').trim();
        if (email) return email;
      } catch {
        /* ignore */
      }
    }

    const cookieEmail = this.getCookie('user_email')?.trim();
    return cookieEmail || null;
  }

  private getCookie(name: string): string | null {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  }
}
