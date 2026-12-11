import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { TicketDomainOption } from '../utils/ticket-form-options';
import * as i0 from "@angular/core";
export interface TicketLogSubtask {
    title: string;
    priority: 'Low' | 'Med' | 'High';
}
export interface TicketLogPayload {
    type: string;
    type_detail: string;
    department: string;
    platform: string;
    comments: string;
    title?: string;
    user_requested: string;
    attachment_ids?: string[];
    filenames?: string[];
    subtasks?: TicketLogSubtask[];
}
export interface TicketLogResult {
    ticket_ref: string;
}
export declare class TicketLoggerService {
    private http;
    private auth;
    private config;
    constructor(http: HttpClient, auth: AuthService, config: MessagingConfig);
    get enabled(): boolean;
    loadFormOptions(): Observable<{
        types: TicketDomainOption[];
        details: TicketDomainOption[];
        departments: TicketDomainOption[];
        tools: TicketDomainOption[];
    }>;
    uploadFiles(files: File[]): Observable<{
        file_id: string;
        filename: string;
    }[]>;
    createTicket(payload: TicketLogPayload): Observable<TicketLogResult>;
    reporterEmail(): string;
    failureMessage(error: unknown): string;
    private apiBase;
    private sessionHeaders;
    static ɵfac: i0.ɵɵFactoryDeclaration<TicketLoggerService, never>;
    static ɵprov: i0.ɵɵInjectableDeclaration<TicketLoggerService>;
}
