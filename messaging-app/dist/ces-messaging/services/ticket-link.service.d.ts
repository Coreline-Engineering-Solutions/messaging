import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { MessagingApiService } from './messaging-api.service';
import * as i0 from "@angular/core";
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
    user_information?: {
        members?: string[];
    } | null;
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
export declare class TicketLinkService {
    private http;
    private auth;
    private api;
    private config;
    constructor(http: HttpClient, auth: AuthService, api: MessagingApiService, config: MessagingConfig);
    get enabled(): boolean;
    private base;
    private headers;
    get actor(): string;
    listTickets(): Observable<LinkedTicket[]>;
    getTicket(ticketRef: string): Observable<LinkedTicket>;
    addComment(pk: number, message: string, files: {
        file_id: string;
        filename: string;
    }[]): Observable<LinkedTicket>;
    addAttachments(pk: number, files: {
        file_id: string;
        filename: string;
    }[]): Observable<LinkedTicket>;
    fileDataUrl(fileId: string): Observable<string>;
    downloadFile(fileId: string, filename?: string): void;
    setStatus(pk: number, ticketStatus: string): Observable<LinkedTicket>;
    setTitle(pk: number, title: string): Observable<LinkedTicket>;
    addSubtask(pk: number, title: string): Observable<LinkedTicket>;
    setSubtaskDone(pk: number, subtaskId: string, done: boolean): Observable<LinkedTicket>;
    removeSubtask(pk: number, subtaskId: string): Observable<LinkedTicket>;
    memberCandidates(pk: number): Observable<Array<{
        contact_id: string | number;
        email?: string;
        username?: string;
        first_name?: string;
        last_name?: string;
        company?: string;
    }>>;
    addMember(pk: number, email: string): Observable<LinkedTicket>;
    removeMember(pk: number, email: string): Observable<LinkedTicket>;
    connectLive(onTicket: (event: {
        ticket_ref: string;
        ticket_status: string;
    }) => void): () => void;
    uploadFiles(files: File[]): Observable<{
        file_id: string;
        filename: string;
    }[]>;
    static ɵfac: i0.ɵɵFactoryDeclaration<TicketLinkService, never>;
    static ɵprov: i0.ɵɵInjectableDeclaration<TicketLinkService>;
}
