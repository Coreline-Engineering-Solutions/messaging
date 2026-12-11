import { OnDestroy, OnInit } from '@angular/core';
import { MessagingStoreService } from '../../services/messaging-store.service';
import { LinkedTicket, TicketLinkService } from '../../services/ticket-link.service';
import * as i0 from "@angular/core";
/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
export declare class TicketChatComponent implements OnInit, OnDestroy {
    private store;
    private tickets;
    ticketRef: string;
    ticket: LinkedTicket | null;
    loading: boolean;
    busy: boolean;
    error: string;
    draft: string;
    commentFiles: File[];
    private previews;
    private sub;
    constructor(store: MessagingStoreService, tickets: TicketLinkService);
    ngOnInit(): void;
    ngOnDestroy(): void;
    back(): void;
    onCommentFiles(event: Event): void;
    onTicketFiles(event: Event): void;
    send(): void;
    isImage(filename?: string): boolean;
    preview(fileId: string): string | null;
    download(fileId: string, filename?: string): void;
    private loadImagePreviews;
    private load;
    static ɵfac: i0.ɵɵFactoryDeclaration<TicketChatComponent, never>;
    static ɵcmp: i0.ɵɵComponentDeclaration<TicketChatComponent, "app-ticket-chat", never, {}, {}, never, never, true, never>;
}
