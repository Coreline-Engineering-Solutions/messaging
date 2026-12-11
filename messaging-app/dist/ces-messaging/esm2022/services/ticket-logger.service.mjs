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
        return forkJoin({
            types: this.http.get(`${base}/domain/ticket-types`, { headers }),
            details: this.http.get(`${base}/domain/ticket-type-details`, { headers }),
            departments: this.http.get(`${base}/domain/departments`, { headers }),
            tools: this.http.get(`${base}/domain/my-tools`, { headers }),
        }).pipe(map((rows) => ({
            types: active(rows.types),
            details: active(rows.details),
            departments: active(rows.departments),
            tools: active(rows.tools),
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vc3JjL2xpYi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsT0FBTyxFQUFFLE1BQU0sRUFBRSxVQUFVLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDbkQsT0FBTyxFQUFjLGlCQUFpQixFQUFFLE1BQU0sc0JBQXNCLENBQUM7QUFDckUsT0FBTyxFQUFjLFFBQVEsRUFBRSxFQUFFLEVBQUUsTUFBTSxNQUFNLENBQUM7QUFDaEQsT0FBTyxFQUFFLEdBQUcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQ3JDLE9BQU8sRUFBRSxnQkFBZ0IsRUFBbUIsTUFBTSxxQkFBcUIsQ0FBQzs7OztBQTBCeEUsTUFBTSxPQUFPLG1CQUFtQjtJQUVwQjtJQUNBO0lBQzBCO0lBSHBDLFlBQ1UsSUFBZ0IsRUFDaEIsSUFBaUIsRUFDUyxNQUF1QjtRQUZqRCxTQUFJLEdBQUosSUFBSSxDQUFZO1FBQ2hCLFNBQUksR0FBSixJQUFJLENBQWE7UUFDUyxXQUFNLEdBQU4sTUFBTSxDQUFpQjtJQUN4RCxDQUFDO0lBRUosSUFBSSxPQUFPO1FBQ1QsT0FBTyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLFlBQVksSUFBSSxFQUFFLENBQUMsQ0FBQyxJQUFJLEVBQUUsQ0FBQztJQUNuRCxDQUFDO0lBRUQsZUFBZTtRQU1iLE1BQU0sT0FBTyxHQUFHLElBQUksQ0FBQyxjQUFjLEVBQUUsQ0FBQztRQUN0QyxNQUFNLElBQUksR0FBRyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7UUFDNUIsTUFBTSxNQUFNLEdBQUcsQ0FBQyxJQUFpQyxFQUFFLEVBQUUsQ0FDbkQsQ0FBQyxJQUFJLElBQUksRUFBRSxDQUFDLENBQUMsTUFBTSxDQUFDLENBQUMsR0FBRyxFQUFFLEVBQUUsQ0FBQyxHQUFHLENBQUMsU0FBUyxLQUFLLEtBQUssQ0FBQyxDQUFDO1FBRXhELE9BQU8sUUFBUSxDQUFDO1lBQ2QsS0FBSyxFQUFFLElBQUksQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUF1QixHQUFHLElBQUksc0JBQXNCLEVBQUUsRUFBRSxPQUFPLEVBQUUsQ0FBQztZQUN0RixPQUFPLEVBQUUsSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLENBQXVCLEdBQUcsSUFBSSw2QkFBNkIsRUFBRSxFQUFFLE9BQU8sRUFBRSxDQUFDO1lBQy9GLFdBQVcsRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLEdBQUcsQ0FBdUIsR0FBRyxJQUFJLHFCQUFxQixFQUFFLEVBQUUsT0FBTyxFQUFFLENBQUM7WUFDM0YsS0FBSyxFQUFFLElBQUksQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUF1QixHQUFHLElBQUksa0JBQWtCLEVBQUUsRUFBRSxPQUFPLEVBQUUsQ0FBQztTQUNuRixDQUFDLENBQUMsSUFBSSxDQUNMLEdBQUcsQ0FBQyxDQUFDLElBQUksRUFBRSxFQUFFLENBQUMsQ0FBQztZQUNiLEtBQUssRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQztZQUN6QixPQUFPLEVBQUUsTUFBTSxDQUFDLElBQUksQ0FBQyxPQUFPLENBQUM7WUFDN0IsV0FBVyxFQUFFLE1BQU0sQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDO1lBQ3JDLEtBQUssRUFBRSxNQUFNLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQztTQUMxQixDQUFDLENBQUMsQ0FDSixDQUFDO0lBQ0osQ0FBQztJQUVELFdBQVcsQ0FBQyxLQUFhO1FBQ3ZCLElBQUksQ0FBQyxLQUFLLENBQUMsTUFBTTtZQUFFLE9BQU8sRUFBRSxDQUFDLEVBQUUsQ0FBQyxDQUFDO1FBQ2pDLE1BQU0sT0FBTyxHQUFHLElBQUksQ0FBQyxjQUFjLEVBQUUsQ0FBQztRQUN0QyxPQUFPLFFBQVEsQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLENBQUMsSUFBSSxFQUFFLEVBQUU7WUFDakMsTUFBTSxJQUFJLEdBQUcsSUFBSSxRQUFRLEVBQUUsQ0FBQztZQUM1QixJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sRUFBRSxJQUFJLEVBQUUsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO1lBQ3JDLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxFQUFFLG9CQUFvQixDQUFDLENBQUM7WUFDOUMsT0FBTyxJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBdUIsR0FBRyxJQUFJLENBQUMsT0FBTyxFQUFFLGlCQUFpQixFQUFFLElBQUksRUFBRSxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUMsSUFBSSxDQUNyRyxHQUFHLENBQUMsQ0FBQyxNQUFNLEVBQUUsRUFBRTtnQkFDYixNQUFNLE1BQU0sR0FBRyxDQUFDLE1BQU0sRUFBRSxPQUFPLElBQUksRUFBRSxDQUFDLENBQUMsSUFBSSxFQUFFLENBQUM7Z0JBQzlDLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQztvQkFDWixNQUFNLElBQUksS0FBSyxDQUFDLHVDQUF1QyxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUMsQ0FBQztnQkFDdEUsQ0FBQztnQkFDRCxPQUFPLEVBQUUsT0FBTyxFQUFFLE1BQU0sRUFBRSxRQUFRLEVBQUUsSUFBSSxDQUFDLElBQUksRUFBRSxDQUFDO1lBQ2xELENBQUMsQ0FBQyxDQUNILENBQUM7UUFDSixDQUFDLENBQUMsQ0FBQyxDQUFDO0lBQ04sQ0FBQztJQUVELFlBQVksQ0FBQyxPQUF5QjtRQUNwQyxPQUFPLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFrQixHQUFHLElBQUksQ0FBQyxPQUFPLEVBQUUsVUFBVSxFQUFFLE9BQU8sRUFBRTtZQUMzRSxPQUFPLEVBQUUsSUFBSSxDQUFDLGNBQWMsRUFBRTtTQUMvQixDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQsYUFBYTtRQUNYLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsY0FBYyxFQUFFLEtBQUssRUFBRSxJQUFJLEVBQUUsQ0FBQztRQUM3RCxJQUFJLFlBQVk7WUFBRSxPQUFPLFlBQVksQ0FBQztRQUN0QyxNQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyw0QkFBNEIsQ0FBQyxDQUFDO1FBQ2xFLE9BQU8sS0FBSyxDQUFDLENBQUMsQ0FBQyxrQkFBa0IsQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDO0lBQzFELENBQUM7SUFFRCxjQUFjLENBQUMsS0FBYztRQUMzQixNQUFNLE1BQU0sR0FBRyxLQUFLLFlBQVksaUJBQWlCLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztRQUNyRSxNQUFNLE1BQU0sR0FBRyxLQUFLLFlBQVksaUJBQWlCO1lBQy9DLENBQUMsQ0FBQyxDQUFDLE9BQU8sS0FBSyxDQUFDLEtBQUssRUFBRSxNQUFNLEtBQUssUUFBUSxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsS0FBSyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDO1lBQ3JFLENBQUMsQ0FBQyxFQUFFLENBQUM7UUFDUCxJQUFJLE1BQU07WUFBRSxPQUFPLE1BQU0sQ0FBQztRQUMxQixJQUFJLEtBQUssWUFBWSxLQUFLLElBQUksS0FBSyxDQUFDLE9BQU8sSUFBSSxDQUFDLENBQUMsS0FBSyxZQUFZLGlCQUFpQixDQUFDLEVBQUUsQ0FBQztZQUNyRixPQUFPLEtBQUssQ0FBQyxPQUFPLENBQUM7UUFDdkIsQ0FBQztRQUNELElBQUksTUFBTSxLQUFLLEdBQUcsSUFBSSxNQUFNLEtBQUssR0FBRyxFQUFFLENBQUM7WUFDckMsT0FBTyxvRkFBb0YsQ0FBQztRQUM5RixDQUFDO1FBQ0QsSUFBSSxNQUFNLEtBQUssR0FBRyxFQUFFLENBQUM7WUFDbkIsT0FBTyx3R0FBd0csQ0FBQztRQUNsSCxDQUFDO1FBQ0QsSUFBSSxDQUFDLE1BQU0sRUFBRSxDQUFDO1lBQ1osT0FBTywwRUFBMEUsQ0FBQztRQUNwRixDQUFDO1FBQ0QsT0FBTyw0Q0FBNEMsQ0FBQztJQUN0RCxDQUFDO0lBRU8sT0FBTztRQUNiLE9BQU8sQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLFlBQVksSUFBSSxFQUFFLENBQUMsQ0FBQyxPQUFPLENBQUMsS0FBSyxFQUFFLEVBQUUsQ0FBQyxDQUFDO0lBQzdELENBQUM7SUFFTyxjQUFjO1FBQ3BCLE1BQU0sVUFBVSxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO1FBQ3hDLE9BQU8sVUFBVSxDQUFDLENBQUMsQ0FBQyxFQUFFLGVBQWUsRUFBRSxVQUFVLEVBQUUsQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDO0lBQzNELENBQUM7d0dBakdVLG1CQUFtQix1RUFJcEIsZ0JBQWdCOzRHQUpmLG1CQUFtQixjQUROLE1BQU07OzRGQUNuQixtQkFBbUI7a0JBRC9CLFVBQVU7bUJBQUMsRUFBRSxVQUFVLEVBQUUsTUFBTSxFQUFFOzswQkFLN0IsTUFBTTsyQkFBQyxnQkFBZ0IiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBJbmplY3QsIEluamVjdGFibGUgfSBmcm9tICdAYW5ndWxhci9jb3JlJztcclxuaW1wb3J0IHsgSHR0cENsaWVudCwgSHR0cEVycm9yUmVzcG9uc2UgfSBmcm9tICdAYW5ndWxhci9jb21tb24vaHR0cCc7XHJcbmltcG9ydCB7IE9ic2VydmFibGUsIGZvcmtKb2luLCBvZiB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBtYXAgfSBmcm9tICdyeGpzL29wZXJhdG9ycyc7XHJcbmltcG9ydCB7IE1FU1NBR0lOR19DT05GSUcsIE1lc3NhZ2luZ0NvbmZpZyB9IGZyb20gJy4uL21lc3NhZ2luZy5jb25maWcnO1xyXG5pbXBvcnQgeyBBdXRoU2VydmljZSB9IGZyb20gJy4vYXV0aC5zZXJ2aWNlJztcclxuaW1wb3J0IHsgVGlja2V0RG9tYWluT3B0aW9uIH0gZnJvbSAnLi4vdXRpbHMvdGlja2V0LWZvcm0tb3B0aW9ucyc7XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIFRpY2tldExvZ1N1YnRhc2sge1xyXG4gIHRpdGxlOiBzdHJpbmc7XHJcbiAgcHJpb3JpdHk6ICdMb3cnIHwgJ01lZCcgfCAnSGlnaCc7XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgVGlja2V0TG9nUGF5bG9hZCB7XHJcbiAgdHlwZTogc3RyaW5nO1xyXG4gIHR5cGVfZGV0YWlsOiBzdHJpbmc7XHJcbiAgZGVwYXJ0bWVudDogc3RyaW5nO1xyXG4gIHBsYXRmb3JtOiBzdHJpbmc7XHJcbiAgY29tbWVudHM6IHN0cmluZztcclxuICB1c2VyX3JlcXVlc3RlZDogc3RyaW5nO1xyXG4gIGF0dGFjaG1lbnRfaWRzPzogc3RyaW5nW107XHJcbiAgZmlsZW5hbWVzPzogc3RyaW5nW107XHJcbiAgc3VidGFza3M/OiBUaWNrZXRMb2dTdWJ0YXNrW107XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgVGlja2V0TG9nUmVzdWx0IHtcclxuICB0aWNrZXRfcmVmOiBzdHJpbmc7XHJcbn1cclxuXHJcbkBJbmplY3RhYmxlKHsgcHJvdmlkZWRJbjogJ3Jvb3QnIH0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRMb2dnZXJTZXJ2aWNlIHtcclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgaHR0cDogSHR0cENsaWVudCxcclxuICAgIHByaXZhdGUgYXV0aDogQXV0aFNlcnZpY2UsXHJcbiAgICBASW5qZWN0KE1FU1NBR0lOR19DT05GSUcpIHByaXZhdGUgY29uZmlnOiBNZXNzYWdpbmdDb25maWdcclxuICApIHt9XHJcblxyXG4gIGdldCBlbmFibGVkKCk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICEhKHRoaXMuY29uZmlnLnRpY2tldEFwaVVybCB8fCAnJykudHJpbSgpO1xyXG4gIH1cclxuXHJcbiAgbG9hZEZvcm1PcHRpb25zKCk6IE9ic2VydmFibGU8e1xyXG4gICAgdHlwZXM6IFRpY2tldERvbWFpbk9wdGlvbltdO1xyXG4gICAgZGV0YWlsczogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgICBkZXBhcnRtZW50czogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgICB0b29sczogVGlja2V0RG9tYWluT3B0aW9uW107XHJcbiAgfT4ge1xyXG4gICAgY29uc3QgaGVhZGVycyA9IHRoaXMuc2Vzc2lvbkhlYWRlcnMoKTtcclxuICAgIGNvbnN0IGJhc2UgPSB0aGlzLmFwaUJhc2UoKTtcclxuICAgIGNvbnN0IGFjdGl2ZSA9IChyb3dzOiBUaWNrZXREb21haW5PcHRpb25bXSB8IG51bGwpID0+XHJcbiAgICAgIChyb3dzIHx8IFtdKS5maWx0ZXIoKHJvdykgPT4gcm93LmlzX2FjdGl2ZSAhPT0gZmFsc2UpO1xyXG5cclxuICAgIHJldHVybiBmb3JrSm9pbih7XHJcbiAgICAgIHR5cGVzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vdGlja2V0LXR5cGVzYCwgeyBoZWFkZXJzIH0pLFxyXG4gICAgICBkZXRhaWxzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vdGlja2V0LXR5cGUtZGV0YWlsc2AsIHsgaGVhZGVycyB9KSxcclxuICAgICAgZGVwYXJ0bWVudHM6IHRoaXMuaHR0cC5nZXQ8VGlja2V0RG9tYWluT3B0aW9uW10+KGAke2Jhc2V9L2RvbWFpbi9kZXBhcnRtZW50c2AsIHsgaGVhZGVycyB9KSxcclxuICAgICAgdG9vbHM6IHRoaXMuaHR0cC5nZXQ8VGlja2V0RG9tYWluT3B0aW9uW10+KGAke2Jhc2V9L2RvbWFpbi9teS10b29sc2AsIHsgaGVhZGVycyB9KSxcclxuICAgIH0pLnBpcGUoXHJcbiAgICAgIG1hcCgocm93cykgPT4gKHtcclxuICAgICAgICB0eXBlczogYWN0aXZlKHJvd3MudHlwZXMpLFxyXG4gICAgICAgIGRldGFpbHM6IGFjdGl2ZShyb3dzLmRldGFpbHMpLFxyXG4gICAgICAgIGRlcGFydG1lbnRzOiBhY3RpdmUocm93cy5kZXBhcnRtZW50cyksXHJcbiAgICAgICAgdG9vbHM6IGFjdGl2ZShyb3dzLnRvb2xzKSxcclxuICAgICAgfSkpXHJcbiAgICApO1xyXG4gIH1cclxuXHJcbiAgdXBsb2FkRmlsZXMoZmlsZXM6IEZpbGVbXSk6IE9ic2VydmFibGU8eyBmaWxlX2lkOiBzdHJpbmc7IGZpbGVuYW1lOiBzdHJpbmcgfVtdPiB7XHJcbiAgICBpZiAoIWZpbGVzLmxlbmd0aCkgcmV0dXJuIG9mKFtdKTtcclxuICAgIGNvbnN0IGhlYWRlcnMgPSB0aGlzLnNlc3Npb25IZWFkZXJzKCk7XHJcbiAgICByZXR1cm4gZm9ya0pvaW4oZmlsZXMubWFwKChmaWxlKSA9PiB7XHJcbiAgICAgIGNvbnN0IGJvZHkgPSBuZXcgRm9ybURhdGEoKTtcclxuICAgICAgYm9keS5hcHBlbmQoJ2ZpbGUnLCBmaWxlLCBmaWxlLm5hbWUpO1xyXG4gICAgICBib2R5LmFwcGVuZCgnY2F0ZWdvcnknLCAndGlja2V0X2F0dGFjaG1lbnRzJyk7XHJcbiAgICAgIHJldHVybiB0aGlzLmh0dHAucG9zdDx7IGZpbGVfaWQ/OiBzdHJpbmcgfT4oYCR7dGhpcy5hcGlCYXNlKCl9L3N0b3JhZ2UvdXBsb2FkYCwgYm9keSwgeyBoZWFkZXJzIH0pLnBpcGUoXHJcbiAgICAgICAgbWFwKChyZXN1bHQpID0+IHtcclxuICAgICAgICAgIGNvbnN0IGZpbGVJZCA9IChyZXN1bHQ/LmZpbGVfaWQgfHwgJycpLnRyaW0oKTtcclxuICAgICAgICAgIGlmICghZmlsZUlkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVXBsb2FkIGRpZCBub3QgcmV0dXJuIGEgZmlsZSBpZCBmb3IgJHtmaWxlLm5hbWV9YCk7XHJcbiAgICAgICAgICB9XHJcbiAgICAgICAgICByZXR1cm4geyBmaWxlX2lkOiBmaWxlSWQsIGZpbGVuYW1lOiBmaWxlLm5hbWUgfTtcclxuICAgICAgICB9KVxyXG4gICAgICApO1xyXG4gICAgfSkpO1xyXG4gIH1cclxuXHJcbiAgY3JlYXRlVGlja2V0KHBheWxvYWQ6IFRpY2tldExvZ1BheWxvYWQpOiBPYnNlcnZhYmxlPFRpY2tldExvZ1Jlc3VsdD4ge1xyXG4gICAgcmV0dXJuIHRoaXMuaHR0cC5wb3N0PFRpY2tldExvZ1Jlc3VsdD4oYCR7dGhpcy5hcGlCYXNlKCl9L3RpY2tldHNgLCBwYXlsb2FkLCB7XHJcbiAgICAgIGhlYWRlcnM6IHRoaXMuc2Vzc2lvbkhlYWRlcnMoKSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgcmVwb3J0ZXJFbWFpbCgpOiBzdHJpbmcge1xyXG4gICAgY29uc3QgY29udGFjdEVtYWlsID0gdGhpcy5hdXRoLmN1cnJlbnRDb250YWN0Py5lbWFpbD8udHJpbSgpO1xyXG4gICAgaWYgKGNvbnRhY3RFbWFpbCkgcmV0dXJuIGNvbnRhY3RFbWFpbDtcclxuICAgIGNvbnN0IG1hdGNoID0gZG9jdW1lbnQuY29va2llLm1hdGNoKC8oPzpefDsgKXVzZXJfZW1haWw9KFteO10qKS8pO1xyXG4gICAgcmV0dXJuIG1hdGNoID8gZGVjb2RlVVJJQ29tcG9uZW50KG1hdGNoWzFdKS50cmltKCkgOiAnJztcclxuICB9XHJcblxyXG4gIGZhaWx1cmVNZXNzYWdlKGVycm9yOiB1bmtub3duKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IHN0YXR1cyA9IGVycm9yIGluc3RhbmNlb2YgSHR0cEVycm9yUmVzcG9uc2UgPyBlcnJvci5zdGF0dXMgOiAwO1xyXG4gICAgY29uc3QgZGV0YWlsID0gZXJyb3IgaW5zdGFuY2VvZiBIdHRwRXJyb3JSZXNwb25zZVxyXG4gICAgICA/ICh0eXBlb2YgZXJyb3IuZXJyb3I/LmRldGFpbCA9PT0gJ3N0cmluZycgPyBlcnJvci5lcnJvci5kZXRhaWwgOiAnJylcclxuICAgICAgOiAnJztcclxuICAgIGlmIChkZXRhaWwpIHJldHVybiBkZXRhaWw7XHJcbiAgICBpZiAoZXJyb3IgaW5zdGFuY2VvZiBFcnJvciAmJiBlcnJvci5tZXNzYWdlICYmICEoZXJyb3IgaW5zdGFuY2VvZiBIdHRwRXJyb3JSZXNwb25zZSkpIHtcclxuICAgICAgcmV0dXJuIGVycm9yLm1lc3NhZ2U7XHJcbiAgICB9XHJcbiAgICBpZiAoc3RhdHVzID09PSA0MDAgfHwgc3RhdHVzID09PSA0MDEpIHtcclxuICAgICAgcmV0dXJuICdZb3VyIHNlc3Npb24gaXMgbm90IHZhbGlkIGZvciB0aWNrZXRzLiBTaWduIG91dCBhbmQgc2lnbiBpbiBhZ2FpbiwgdGhlbiB0cnkgYWdhaW4uJztcclxuICAgIH1cclxuICAgIGlmIChzdGF0dXMgPT09IDUwMykge1xyXG4gICAgICByZXR1cm4gJ1RpY2tldHMgYXJlIHVuYXZhaWxhYmxlIGZvciBhIG1vbWVudCBiZWNhdXNlIHlvdXIgc2lnbi1pbiBjb3VsZCBub3QgYmUgY2hlY2tlZC4gVHJ5IGFnYWluIGluIGEgbWludXRlLic7XHJcbiAgICB9XHJcbiAgICBpZiAoIXN0YXR1cykge1xyXG4gICAgICByZXR1cm4gJ0NvdWxkIG5vdCByZWFjaCB0aGUgdGlja2V0IHNlcnZpY2UuIENoZWNrIHlvdXIgY29ubmVjdGlvbiBhbmQgdHJ5IGFnYWluLic7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gJ0ZhaWxlZCB0byBjcmVhdGUgdGlja2V0LiBQbGVhc2UgdHJ5IGFnYWluLic7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGFwaUJhc2UoKTogc3RyaW5nIHtcclxuICAgIHJldHVybiAodGhpcy5jb25maWcudGlja2V0QXBpVXJsIHx8ICcnKS5yZXBsYWNlKC9cXC8kLywgJycpO1xyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBzZXNzaW9uSGVhZGVycygpOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHtcclxuICAgIGNvbnN0IHNlc3Npb25HaWQgPSB0aGlzLmF1dGguc2Vzc2lvbkdpZDtcclxuICAgIHJldHVybiBzZXNzaW9uR2lkID8geyAnWC1TZXNzaW9uLUdJRCc6IHNlc3Npb25HaWQgfSA6IHt9O1xyXG4gIH1cclxufVxyXG4iXX0=