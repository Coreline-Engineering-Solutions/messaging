import { EventEmitter, OnDestroy, OnInit } from '@angular/core';
import { MessagePayload, MessageTextPayload } from '../message-input/message-input.component';
import { MessagingStoreService } from '../../services/messaging-store.service';
import { Contact } from '../../models/messaging.models';
import { LinkedTicket, TicketLinkService, TicketSubtask } from '../../services/ticket-link.service';
import * as i0 from "@angular/core";
/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
export declare class TicketChatComponent implements OnInit, OnDestroy {
    private store;
    private tickets;
    lightboxOpen: EventEmitter<string>;
    ticketRef: string;
    ticket: LinkedTicket | null;
    loading: boolean;
    busy: boolean;
    error: string;
    draft: string;
    commentFiles: File[];
    subtaskTitle: string;
    peopleQuery: string;
    contacts: Contact[];
    viewerUrl: string;
    viewerName: string;
    viewerId: string;
    pane: 'details' | 'chat';
    readonly statuses: string[];
    private previews;
    private sub;
    private stopLive;
    constructor(store: MessagingStoreService, tickets: TicketLinkService);
    ngOnInit(): void;
    ngOnDestroy(): void;
    get awaitingFeedback(): boolean;
    get members(): string[];
    changeStatus(next: string): void;
    addSubtask(): void;
    toggleSubtask(item: TicketSubtask): void;
    get contactMatches(): Contact[];
    contactLabel(contact: Contact): string;
    addContact(contact: Contact): void;
    addMember(email: string): void;
    removeMember(email: string): void;
    growComposer(event: Event): void;
    viewFile(fileId: string, filename?: string): void;
    back(): void;
    onCommentFiles(event: Event): void;
    onTicketFiles(event: Event): void;
    initials(user: string): string;
    relativeTime(value: string): string;
    canRemoveSubtask(item: TicketSubtask): boolean;
    removeSubtask(item: TicketSubtask): void;
    bubbleColor(user: string): string;
    onText(payload: MessageTextPayload): void;
    onFiles(payload: MessagePayload): void;
    private postMessage;
    isImage(filename?: string): boolean;
    preview(fileId: string): string | null;
    download(fileId: string, filename?: string): void;
    private loadImagePreviews;
    private load;
    static ɵfac: i0.ɵɵFactoryDeclaration<TicketChatComponent, never>;
    static ɵcmp: i0.ɵɵComponentDeclaration<TicketChatComponent, "app-ticket-chat", never, {}, { "lightboxOpen": "lightboxOpen"; }, never, never, true, never>;
}
