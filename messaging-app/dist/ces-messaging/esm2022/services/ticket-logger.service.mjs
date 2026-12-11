import { Inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { MESSAGING_CONFIG } from '../messaging.config';
import * as i0 from "@angular/core";
import * as i1 from "@angular/common/http";
import * as i2 from "./auth.service";
export class TicketLoggerService {
    http;
    auth;
    config;
    constructor(http, auth, config) {
        this.http = http;
        this.auth = auth;
        this.config = config;
    }
    get enabled() {
        return !!(this.config.ticketApiUrl || '').trim();
    }
    loadFormOptions() {
        const headers = this.sessionHeaders();
        const base = this.apiBase();
        const active = (rows) => (rows || []).filter((row) => row.is_active !== false);
        const shellTools = new Set([
            'access control',
            'ticketing',
            'colosseum',
            'ops tasks',
            'ops timesheet',
        ]);
        const productTools = (rows) => active(rows).filter((row) => {
            const key = String(row.name || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
            return !!key && !shellTools.has(key);
        });
        return forkJoin({
            types: this.http.get(`${base}/domain/ticket-types`, { headers }),
            details: this.http.get(`${base}/domain/ticket-type-details`, { headers }),
            departments: this.http.get(`${base}/domain/departments`, { headers }),
            tools: this.http.get(`${base}/domain/my-tools`, { headers }),
        }).pipe(map((rows) => ({
            types: active(rows.types),
            details: active(rows.details),
            departments: active(rows.departments),
            tools: productTools(rows.tools),
        })));
    }
    uploadFiles(files) {
        if (!files.length)
            return of([]);
        const headers = this.sessionHeaders();
        return forkJoin(files.map((file) => {
            const body = new FormData();
            body.append('file', file, file.name);
            body.append('category', 'ticket_attachments');
            return this.http.post(`${this.apiBase()}/storage/upload`, body, { headers }).pipe(map((result) => {
                const fileId = (result?.file_id || '').trim();
                if (!fileId) {
                    throw new Error(`Upload did not return a file id for ${file.name}`);
                }
                return { file_id: fileId, filename: file.name };
            }));
        }));
    }
    createTicket(payload) {
        return this.http.post(`${this.apiBase()}/tickets`, payload, {
            headers: this.sessionHeaders(),
        });
    }
    reporterEmail() {
        const contactEmail = this.auth.currentContact?.email?.trim();
        if (contactEmail)
            return contactEmail;
        const match = document.cookie.match(/(?:^|; )user_email=([^;]*)/);
        return match ? decodeURIComponent(match[1]).trim() : '';
    }
    failureMessage(error) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        const detail = error instanceof HttpErrorResponse
            ? (typeof error.error?.detail === 'string' ? error.error.detail : '')
            : '';
        if (detail)
            return detail;
        if (error instanceof Error && error.message && !(error instanceof HttpErrorResponse)) {
            return error.message;
        }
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
    apiBase() {
        return (this.config.ticketApiUrl || '').replace(/\/$/, '');
    }
    sessionHeaders() {
        const sessionGid = this.auth.sessionGid;
        return sessionGid ? { 'X-Session-GID': sessionGid } : {};
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, deps: [{ token: i1.HttpClient }, { token: i2.AuthService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: i2.AuthService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vc3JjL2xpYi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsT0FBTyxFQUFFLE1BQU0sRUFBRSxVQUFVLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDbkQsT0FBTyxFQUFjLGlCQUFpQixFQUFFLE1BQU0sc0JBQXNCLENBQUM7QUFDckUsT0FBTyxFQUFjLFFBQVEsRUFBRSxFQUFFLEVBQUUsTUFBTSxNQUFNLENBQUM7QUFDaEQsT0FBTyxFQUFFLEdBQUcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQ3JDLE9BQU8sRUFBRSxnQkFBZ0IsRUFBbUIsTUFBTSxxQkFBcUIsQ0FBQzs7OztBQTJCeEUsTUFBTSxPQUFPLG1CQUFtQjtJQUVwQjtJQUNBO0lBQzBCO0lBSHBDLFlBQ1UsSUFBZ0IsRUFDaEIsSUFBaUIsRUFDUyxNQUF1QjtRQUZqRCxTQUFJLEdBQUosSUFBSSxDQUFZO1FBQ2hCLFNBQUksR0FBSixJQUFJLENBQWE7UUFDUyxXQUFNLEdBQU4sTUFBTSxDQUFpQjtJQUN4RCxDQUFDO0lBRUosSUFBSSxPQUFPO1FBQ1QsT0FBTyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLFlBQVksSUFBSSxFQUFFLENBQUMsQ0FBQyxJQUFJLEVBQUUsQ0FBQztJQUNuRCxDQUFDO0lBRUQsZUFBZTtRQU1iLE1BQU0sT0FBTyxHQUFHLElBQUksQ0FBQyxjQUFjLEVBQUUsQ0FBQztRQUN0QyxNQUFNLElBQUksR0FBRyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7UUFDNUIsTUFBTSxNQUFNLEdBQUcsQ0FBQyxJQUFpQyxFQUFFLEVBQUUsQ0FDbkQsQ0FBQyxJQUFJLElBQUksRUFBRSxDQUFDLENBQUMsTUFBTSxDQUFDLENBQUMsR0FBRyxFQUFFLEVBQUUsQ0FBQyxHQUFHLENBQUMsU0FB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dCI6WyJpbXBvcnQgeyBJbmplY3QsIEluamVjdGFibGUgfSBmcm9tICdAYW5ndWxhci9jb3JlJztcclxuaW1wb3J0IHsgSHR0cENsaWVudCwgSHR0cEVycm9yUmVzcG9uc2UgfSBmcm9tICdAYW5ndWxhci9jb21tb24vaHR0cCc7XHJcbmltcG9ydCB7IE9ic2VydmFibGUsIGZvcmtKb2luLCBvZiB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBtYXAgfSBmcm9tICdyeGpzL29wZXJhdG9ycyc7XHJcbmltcG9ydCB7IE1FU1NBR0lOR19DT05GSUcsIE1lc3NhZ2luZ0NvbmZpZyB9IGZyb20gJy4uL21lc3NhZ2luZy5jb25maWcnO1xyXG5pbXBvcnQgeyBBdXRoU2VydmljZSB9IGZyb20gJy4vYXV0aC5zZXJ2aWNlJztcclxuaW1wb3J0IHsgVGlja2V0RG9tYWluT3B0aW9uIH0gZnJvbSAnLi4vdXRpbHMvdGlja2V0LWZvcm0tb3B0aW9ucyc7XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIFRpY2tldExvZ1N1YnRhc2sge1xyXG4gIHRpdGxlOiBzdHJpbmc7XHJcbiAgcHJpb3JpdHk6ICdMb3cnIHwgJ01lZCcgfCAnSGlnaCc7XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgVGlja2V0TG9nUGF5bG9hZCB7XHJcbiAgdHlwZTogc3RyaW5nO1xyXG4gIHR5cGVfZGV0YWlsOiBzdHJpbmc7XHJcbiAgZGVwYXJ0bWVudDogc3RyaW5nO1xyXG4gIHBsYXRmb3JtOiBzdHJpbmc7XHJcbiAgY29tbWVudHM6IHN0cmluZztcclxuICB0aXRsZT86IHN0cmluZztcclxuICB1c2VyX3JlcXVlc3RlZDogc3RyaW5nO1xyXG4gIGF0dGFjaG1lbnRfaWRzPzogc3RyaW5nW107XHJcbiAgZmlsZW5hbWVzPzogc3RyaW5nW107XHJcbiAgc3VidGFza3M/OiBUaWNrZXRMb2dTdWJ0YXNrW107XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgVGlja2V0TG9nUmVzdWx0IHtcclxuICB0aWNrZXRfcmVmOiBzdHJpbmc7XHJcbn1cclxuXHJcbkBJbmplY3RhYmxlKHsgcHJvdmlkZWRJbjogJ3Jvb3QnIH0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRMb2dnZXJTZXJ2aWNlIHtcclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgaHR0cDogSHR0cENsaWVudCxcclxuICAgIHByaXZhdGUgYXV0aDogQXV0aFNlcnZpY2UsXHJcbiAgICBASW5qZWN0KE1FU1NBR0lOR19DT05GSUcpIHByaXZhdGUgY29uZmlnOiBNZXNzYWdpbmdDb25maWdcclxuICApIHt9XHJcblxyXG4gIGdldCBlbmFibGVkKCk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICEhKHRoaXMuY29uZmlnLnRpY2tldEFwaVVybCB8fCAnJykudHJpbSgpO1xyXG4gIH1cclxuXHJcbiAgbG9hZEZvcm1PcHRpb25zKCk6IE9ic2VydmFibGU8e1xyXG4gICAgdHlwZXM6IFRpY2tldERvbWFpbk9wdGlvbltdO1xyXG4gICAgZGV0YWlsczogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgICBkZXBhcnRtZW50czogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgICB0b29sczogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgfT4ge1xyXG4gICAgY29uc3QgaGVhZGVycyA9IHRoaXMuc2Vzc2lvbkhlYWRlcnMoKTtcclxuICAgIGNvbnN0IGJhc2UgPSB0aGlzLmFwaUJhc2UoKTtcclxuICAgIGNvbnN0IGFjdGl2ZSA9IChyb3dzOiBUaWNrZXREb21haW5PcHRpb25bXSB8IG51bGwpID0+XHJcbiAgICAgIChyb3dzIHx8IFtdKS5maWx0ZXIoKHJvdykgPT4gcm93LmlzX2FjdGl2ZSAhPT0gZmFsc2UpO1xyXG5cclxuICAgIGNvbnN0IHNoZWxsVG9vbHMgPSBuZXcgU2V0KFtcclxuICAgICAgJ2FjY2VzcyBjb250cm9sJyxcclxuICAgICAgJ3RpY2tldGluZycsXHJcbiAgICAgICdjb2xvc3NldW0nLFxyXG4gICAgICAnb3BzIHRhc2tzJyxcclxuICAgICAgJ29wcyB0aW1lc2hlZXQnLFxyXG4gICAgXSk7XHJcbiAgICBjb25zdCBwcm9kdWN0VG9vbHMgPSAocm93czogVGlja2V0RG9tYWluT3B0aW9uW10gfCBudWxsKSA9PlxyXG4gICAgICBhY3RpdmUocm93cykuZmlsdGVyKChyb3cpID0+IHtcclxuICAgICAgICBjb25zdCBrZXkgPSBTdHJpbmcocm93Lm5hbWUgfHwgJycpLnJlcGxhY2UoL18vZywgJyAnKS5yZXBsYWNlKC9cXHMrL2csICcgJykudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgICAgICAgcmV0dXJuICEha2V5ICYmICFzaGVsbFRvb2xzLmhhcyhrZXkpO1xyXG4gICAgICB9KTtcclxuXHJcbiAgICByZXR1cm4gZm9ya0pvaW4oe1xyXG4gICAgICB0eXBlczogdGhpcy5odHRwLmdldDxUaWNrZXREb21haW5PcHRpb25bXT4oYCR7YmFzZX0vZG9tYWluL3RpY2tldC10eXBlc2AsIHsgaGVhZGVycyB9KSxcclxuICAgICAgZGV0YWlsczogdGhpcy5odHRwLmdldDxUaWNrZXREb21haW5PcHRpb25bXT4oYCR7YmFzZX0vZG9tYWluL3RpY2tldC10eXBlLWRldGFpbHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICAgIGRlcGFydG1lbnRzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vZGVwYXJ0bWVudHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICAgIHRvb2xzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vbXktdG9vbHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICB9KS5waXBlKFxyXG4gICAgICBtYXAoKHJvd3MpID0+ICh7XHJcbiAgICAgICAgdHlwZXM6IGFjdGl2ZShyb3dzLnR5cGVzKSxcclxuICAgICAgICBkZXRhaWxzOiBhY3RpdmUocm93cy5kZXRhaWxzKSxcclxuICAgICAgICBkZXBhcnRtZW50czogYWN0aXZlKHJvd3MuZGVwYXJ0bWVudHMpLFxyXG4gICAgICAgIHRvb2xzOiBwcm9kdWN0VG9vbHMocm93cy50b29scyksXHJcbiAgICAgIH0pKVxyXG4gICAgKTtcclxuICB9XHJcblxyXG4gIHVwbG9hZEZpbGVzKGZpbGVzOiBGaWxlW10pOiBPYnNlcnZhYmxlPHsgZmlsZV9pZDogc3RyaW5nOyBmaWxlbmFtZTogc3RyaW5nIH1bXT4ge1xyXG4gICAgaWYgKCFmaWxlcy5sZW5ndGgpIHJldHVybiBvZihbXSk7XHJcbiAgICBjb25zdCBoZWFkZXJzID0gdGhpcy5zZXNzaW9uSGVhZGVycygpO1xyXG4gICAgcmV0dXJuIGZvcmtKb2luKGZpbGVzLm1hcCgoZmlsZSkgPT4ge1xyXG4gICAgICBjb25zdCBib2R5ID0gbmV3IEZvcm1EYXRhKCk7XHJcbiAgICAgIGJvZHkuYXBwZW5kKCdmaWxlJywgZmlsZSwgZmlsZS5uYW1lKTtcclxuICAgICAgYm9keS5hcHBlbmQoJ2NhdGVnb3J5JywgJ3RpY2tldF9hdHRhY2htZW50cycpO1xyXG4gICAgICByZXR1cm4gdGhpcy5odHRwLnBvc3Q8eyBmaWxlX2lkPzogc3RyaW5nIH0+KGAke3RoaXMuYXBpQmFzZSgpfS9zdG9yYWdlL3VwbG9hZGAsIGJvZHksIHsgaGVhZGVycyB9KS5waXBlKFxyXG4gICAgICAgIG1hcCgocmVzdWx0KSA9PiB7XHJcbiAgICAgICAgICBjb25zdCBmaWxlSWQgPSAocmVzdWx0Py5maWxlX2lkIHx8ICcnKS50cmltKCk7XHJcbiAgICAgICAgICBpZiAoIWZpbGVJZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFVwbG9hZCBkaWQgbm90IHJldHVybiBhIGZpbGUgaWQgZm9yICR7ZmlsZS5uYW1lfWApO1xyXG4gICAgICAgICAgfVxyXG4gICAgICAgICAgcmV0dXJuIHsgZmlsZV9pZDogZmlsZUlkLCBmaWxlbmFtZTogZmlsZS5uYW1lIH07XHJcbiAgICAgICAgfSlcclxuICAgICAgKTtcclxuICAgIH0pKTtcclxuICB9XHJcblxyXG4gIGNyZWF0ZVRpY2tldChwYXlsb2FkOiBUaWNrZXRMb2dQYXlsb2FkKTogT2JzZXJ2YWJsZTxUaWNrZXRMb2dSZXN1bHQ+IHtcclxuICAgIHJldHVybiB0aGlzLmh0dHAucG9zdDxUaWNrZXRMb2dSZXN1bHQ+KGAke3RoaXMuYXBpQmFzZSgpfS90aWNrZXRzYCwgcGF5bG9hZCwge1xyXG4gICAgICBoZWFkZXJzOiB0aGlzLnNlc3Npb25IZWFkZXJzKCksXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIHJlcG9ydGVyRW1haWwoKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IGNvbnRhY3RFbWFpbCA9IHRoaXMuYXV0aC5jdXJyZW50Q29udGFjdD8uZW1haWw/LnRyaW0oKTtcclxuICAgIGlmIChjb250YWN0RW1haWwpIHJldHVybiBjb250YWN0RW1haWw7XHJcbiAgICBjb25zdCBtYXRjaCA9IGRvY3VtZW50LmNvb2tpZS5tYXRjaCgvKD86Xnw7ICl1c2VyX2VtYWlsPShbXjtdKikvKTtcclxuICAgIHJldHVybiBtYXRjaCA/IGRlY29kZVVSSUNvbXBvbmVudChtYXRjaFsxXSkudHJpbSgpIDogJyc7XHJcbiAgfVxyXG5cclxuICBmYWlsdXJlTWVzc2FnZShlcnJvcjogdW5rbm93bik6IHN0cmluZyB7XHJcbiAgICBjb25zdCBzdGF0dXMgPSBlcnJvciBpbnN0YW5jZW9mIEh0dHBFcnJvclJlc3BvbnNlID8gZXJyb3Iuc3RhdHVzIDogMDtcclxuICAgIGNvbnN0IGRldGFpbCA9IGVycm9yIGluc3RhbmNlb2YgSHR0cEVycm9yUmVzcG9uc2VcclxuICAgICAgPyAodHlwZW9mIGVycm9yLmVycm9yPy5kZXRhaWwgPT09ICdzdHJpbmcnID8gZXJyb3IuZXJyb3IuZGV0YWlsIDogJycpXHJcbiAgICAgIDogJyc7XHJcbiAgICBpZiAoZGV0YWlsKSByZXR1cm4gZGV0YWlsO1xyXG4gICAgaWYgKGVycm9yIGluc3RhbmNlb2YgRXJyb3IgJiYgZXJyb3IubWVzc2FnZSAmJiAhKGVycm9yIGluc3RhbmNlb2YgSHR0cEVycm9yUmVzcG9uc2UpKSB7XHJcbiAgICAgIHJldHVybiBlcnJvci5tZXNzYWdlO1xyXG4gICAgfVxyXG4gICAgaWYgKHN0YXR1cyA9PT0gNDAwIHx8IHN0YXR1cyA9PT0gNDAxKSB7XHJcbiAgICAgIHJldHVybiAnWW91ciBzZXNzaW9uIGlzIG5vdCB2YWxpZCBmb3IgdGlja2V0cy4gU2lnbiBvdXQgYW5kIHNpZ24gaW4gYWdhaW4sIHRoZW4gdHJ5IGFnYWluLic7XHJcbiAgICB9XHJcbiAgICBpZiAoc3RhdHVzID09PSA1MDMpIHtcclxuICAgICAgcmV0dXJuICdUaWNrZXRzIGFyZSB1bmF2YWlsYWJsZSBmb3IgYSBtb21lbnQgYmVjYXVzZSB5b3VyIHNpZ24taW4gY291bGQgbm90IGJlIGNoZWNrZWQuIFRyeSBhZ2FpbiBpbiBhIG1pbnV0ZS4nO1xyXG4gICAgfVxyXG4gICAgaWYgKCFzdGF0dXMpIHtcclxuICAgICAgcmV0dXJuICdDb3VsZCBub3QgcmVhY2ggdGhlIHRpY2tldCBzZXJ2aWNlLiBDaGVjayB5b3VyIGNvbm5lY3Rpb24gYW5kIHRyeSBhZ2Fpbi4nO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuICdGYWlsZWQgdG8gY3JlYXRlIHRpY2tldC4gUGxlYXNlIHRyeSBhZ2Fpbi4nO1xyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBhcGlCYXNlKCk6IHN0cmluZyB7XHJcbiAgICByZXR1cm4gKHRoaXMuY29uZmlnLnRpY2tldEFwaVVybCB8fCAnJykucmVwbGFjZSgvXFwvJC8sICcnKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgc2Vzc2lvbkhlYWRlcnMoKTogUmVjb3JkPHN0cmluZywgc3RyaW5nPiB7XHJcbiAgICBjb25zdCBzZXNzaW9uR2lkID0gdGhpcy5hdXRoLnNlc3Npb25HaWQ7XHJcbiAgICByZXR1cm4gc2Vzc2lvbkdpZCA/IHsgJ1gtU2Vzc2lvbi1HSUQnOiBzZXNzaW9uR2lkIH0gOiB7fTtcclxuICB9XHJcbn1cclxuIl19