import { OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { MessagingWebSocketService } from './messaging-websocket.service';
import { TicketNotificationItem } from '../models/ticket-notification.model';
import { TicketLinkService } from './ticket-link.service';
import { MessagingApiService } from './messaging-api.service';
import { MessagingStoreService } from './messaging-store.service';
import * as i0 from "@angular/core";
export declare class TicketNotificationService implements OnDestroy {
    private http;
    private auth;
    private ws;
    private ticketLink;
    private api;
    private store;
    private config;
    private readonly tickets$;
    private readonly unseenCount$;
    private wsSub;
    private wsStatusSub;
    private listening;
    private stopLive;
    private dbSub;
    readonly tickets: Observable<TicketNotificationItem[]>;
    readonly unseenCount: Observable<number>;
    constructor(http: HttpClient, auth: AuthService, ws: MessagingWebSocketService, ticketLink: TicketLinkService, api: MessagingApiService, store: MessagingStoreService, config: MessagingConfig);
    get enabled(): boolean;
    get hasTickets(): boolean;
    ngOnDestroy(): void;
    /** @deprecated Use startListening */
    startPolling(): void;
    /** @deprecated Use stopListening */
    stopPolling(): void;
    startListening(): void;
    stopListening(): void;
    refresh(): void;
    loadTickets(): void;
    markSeen(ticket: TicketNotificationItem): void;
    navigateToDashboard(): void;
    private handleTicketEvent;
    private applyLiveTicket;
    private apiBase;
    /** The ticketing API rejects notification calls (400) that do not name the session. */
    private sessionHeaders;
    private fetchTickets;
    private fetchUnseenCount;
    private getUserEmail;
    private getCookie;
    static ɵfac: i0.ɵɵFactoryDeclaration<TicketNotificationService, never>;
    static ɵprov: i0.ɵɵInjectableDeclaration<TicketNotificationService>;
}
