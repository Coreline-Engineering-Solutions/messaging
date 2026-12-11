import { Inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vc3JjL2xpYi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsT0FBTyxFQUFFLE1BQU0sRUFBRSxVQUFVLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDbkQsT0FBTyxFQUFjLGlCQUFpQixFQUFFLE1BQU0sc0JBQXNCLENBQUM7QUFDckUsT0FBTyxFQUFjLFFBQVEsRUFBRSxNQUFNLE1BQU0sQ0FBQztBQUM1QyxPQUFPLEVBQUUsR0FBRyxFQUFFLE1BQU0sZ0JBQWdCLENBQUM7QUFDckMsT0FBTyxFQUFFLGdCQUFnQixFQUFtQixNQUFNLHFCQUFxQixDQUFDOzs7O0FBa0J4RSxNQUFNLE9BQU8sbUJBQW1CO0lBRXBCO0lBQ0E7SUFDMEI7SUFIcEMsWUFDVSxJQUFnQixFQUNoQixJQUFpQixFQUNTLE1BQXVCO1FBRmpELFNBQUksR0FBSixJQUFJLENBQVk7UUFDaEIsU0FBSSxHQUFKLElBQUksQ0FBYTtRQUNTLFdBQU0sR0FBTixNQUFNLENBQWlCO0lBQ3hELENBQUM7SUFFSixJQUFJLE9BQU87UUFDVCxPQUFPLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsWUFBWSxJQUFJLEVBQUUsQ0FBQyxDQUFDLElBQUksRUFBRSxDQUFDO0lBQ25ELENBQUM7SUFFRCxlQUFlO1FBTWIsTUFBTSxPQUFPLEdBQUcsSUFBSSxDQUFDLGNBQWMsRUFBRSxDQUFDO1FBQ3RDLE1BQU0sSUFBSSxHQUFHLElBQUksQ0FBQyxPQUFPLEVBQUUsQ0FBQztRQUM1QixNQUFNLE1BQU0sR0FBRyxDQUFDLElBQWlDLEVBQUUsRUFBRSxDQUNuRCxDQUFDLElBQUksSUFBSSxFQUFFLENBQUMsQ0FBQyxNQUFNLENBQUMsQ0FBQyxHQUFHLEVBQUUsRUFBRSxDQUFDLEdBQUcsQ0FBQyxTQUFTLEtBQUssS0FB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QUFFLENBQUMsQ0FBQyxPQUFPLENBQUMsS0FBSyxFQUFFLEVBQUUsQ0FBQyxDQUFDO0lBQzdELENBQUM7SUFFTyxjQUFjO1FBQ3BCLE1BQU0sVUFBVSxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO1FBQ3hDLE9BQU8sVUFBVSxDQUFDLENBQUMsQ0FBQyxFQUFFLGVBQWUsRUFBRSxVQUFVLEVBQUUsQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDO0lBQzNELENBQUM7d0dBM0VVLG1CQUFtQix1RUFJcEIsZ0JBQWdCOzRHQUpmLG1CQUFtQixjQUROLE1BQU07OzRGQUNuQixtQkFBbUI7a0JBRC9CLFVBQVU7bUJBQUMsRUFBRSxVQUFVLEVBQUUsTUFBTSxFQUFFOzswQkFLN0IsTUFBTTsyQkFBQyxnQkFBZ0IiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBJbmplY3QsIEluamVjdGFibGUgfSBmcm9tICdAYW5ndWxhci9jb3JlJztcclxuaW1wb3J0IHsgSHR0cENsaWVudCwgSHR0cEVycm9yUmVzcG9uc2UgfSBmcm9tICdAYW5ndWxhci9jb21tb24vaHR0cCc7XHJcbmltcG9ydCB7IE9ic2VydmFibGUsIGZvcmtKb2luIH0gZnJvbSAncnhqcyc7XHJcbmltcG9ydCB7IG1hcCB9IGZyb20gJ3J4anMvb3BlcmF0b3JzJztcclxuaW1wb3J0IHsgTUVTU0FHSU5HX0NPTkZJRywgTWVzc2FnaW5nQ29uZmlnIH0gZnJvbSAnLi4vbWVzc2FnaW5nLmNvbmZpZyc7XHJcbmltcG9ydCB7IEF1dGhTZXJ2aWNlIH0gZnJvbSAnLi9hdXRoLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBUaWNrZXREb21haW5PcHRpb24gfSBmcm9tICcuLi91dGlscy90aWNrZXQtZm9ybS1vcHRpb25zJztcclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgVGlja2V0TG9nUGF5bG9hZCB7XHJcbiAgdHlwZTogc3RyaW5nO1xyXG4gIHR5cGVfZGV0YWlsOiBzdHJpbmc7XHJcbiAgZGVwYXJ0bWVudDogc3RyaW5nO1xyXG4gIHBsYXRmb3JtOiBzdHJpbmc7XHJcbiAgY29tbWVudHM6IHN0cmluZztcclxuICB1c2VyX3JlcXVlc3RlZDogc3RyaW5nO1xyXG59XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIFRpY2tldExvZ1Jlc3VsdCB7XHJcbiAgdGlja2V0X3JlZjogc3RyaW5nO1xyXG59XHJcblxyXG5ASW5qZWN0YWJsZSh7IHByb3ZpZGVkSW46ICdyb290JyB9KVxyXG5leHBvcnQgY2xhc3MgVGlja2V0TG9nZ2VyU2VydmljZSB7XHJcbiAgY29uc3RydWN0b3IoXHJcbiAgICBwcml2YXRlIGh0dHA6IEh0dHBDbGllbnQsXHJcbiAgICBwcml2YXRlIGF1dGg6IEF1dGhTZXJ2aWNlLFxyXG4gICAgQEluamVjdChNRVNTQUdJTkdfQ09ORklHKSBwcml2YXRlIGNvbmZpZzogTWVzc2FnaW5nQ29uZmlnXHJcbiAgKSB7fVxyXG5cclxuICBnZXQgZW5hYmxlZCgpOiBib29sZWFuIHtcclxuICAgIHJldHVybiAhISh0aGlzLmNvbmZpZy50aWNrZXRBcGlVcmwgfHwgJycpLnRyaW0oKTtcclxuICB9XHJcblxyXG4gIGxvYWRGb3JtT3B0aW9ucygpOiBPYnNlcnZhYmxlPHtcclxuICAgIHR5cGVzOiBUaWNrZXREb21haW5PcHRpb25bXTtcclxuICAgIGRldGFpbHM6IFRpY2tldERvbWFpbk9wdGlvbltdO1xyXG4gICAgZGVwYXJ0bWVudHM6IFRpY2tldERvbWFpbk9wdGlvbltdO1xyXG4gICAgdG9vbHM6IFRpY2tldERvbWFpbk9wdGlvbltdO1xyXG4gIH0+IHtcclxuICAgIGNvbnN0IGhlYWRlcnMgPSB0aGlzLnNlc3Npb25IZWFkZXJzKCk7XHJcbiAgICBjb25zdCBiYXNlID0gdGhpcy5hcGlCYXNlKCk7XHJcbiAgICBjb25zdCBhY3RpdmUgPSAocm93czogVGlja2V0RG9tYWluT3B0aW9uW10gfCBudWxsKSA9PlxyXG4gICAgICAocm93cyB8fCBbXSkuZmlsdGVyKChyb3cpID0+IHJvdy5pc19hY3RpdmUgIT09IGZhbHNlKTtcclxuXHJcbiAgICByZXR1cm4gZm9ya0pvaW4oe1xyXG4gICAgICB0eXBlczogdGhpcy5odHRwLmdldDxUaWNrZXREb21haW5PcHRpb25bXT4oYCR7YmFzZX0vZG9tYWluL3RpY2tldC10eXBlc2AsIHsgaGVhZGVycyB9KSxcclxuICAgICAgZGV0YWlsczogdGhpcy5odHRwLmdldDxUaWNrZXREb21haW5PcHRpb25bXT4oYCR7YmFzZX0vZG9tYWluL3RpY2tldC10eXBlLWRldGFpbHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICAgIGRlcGFydG1lbnRzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vZGVwYXJ0bWVudHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICAgIHRvb2xzOiB0aGlzLmh0dHAuZ2V0PFRpY2tldERvbWFpbk9wdGlvbltdPihgJHtiYXNlfS9kb21haW4vbXktdG9vbHNgLCB7IGhlYWRlcnMgfSksXHJcbiAgICB9KS5waXBlKFxyXG4gICAgICBtYXAoKHJvd3MpID0+ICh7XHJcbiAgICAgICAgdHlwZXM6IGFjdGl2ZShyb3dzLnR5cGVzKSxcclxuICAgICAgICBkZXRhaWxzOiBhY3RpdmUocm93cy5kZXRhaWxzKSxcclxuICAgICAgICBkZXBhcnRtZW50czogYWN0aXZlKHJvd3MuZGVwYXJ0bWVudHMpLFxyXG4gICAgICAgIHRvb2xzOiBhY3RpdmUocm93cy50b29scyksXHJcbiAgICAgIH0pKVxyXG4gICAgKTtcclxuICB9XHJcblxyXG4gIGNyZWF0ZVRpY2tldChwYXlsb2FkOiBUaWNrZXRMb2dQYXlsb2FkKTogT2JzZXJ2YWJsZTxUaWNrZXRMb2dSZXN1bHQ+IHtcclxuICAgIHJldHVybiB0aGlzLmh0dHAucG9zdDxUaWNrZXRMb2dSZXN1bHQ+KGAke3RoaXMuYXBpQmFzZSgpfS90aWNrZXRzYCwgcGF5bG9hZCwge1xyXG4gICAgICBoZWFkZXJzOiB0aGlzLnNlc3Npb25IZWFkZXJzKCksXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIHJlcG9ydGVyRW1haWwoKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IGNvbnRhY3RFbWFpbCA9IHRoaXMuYXV0aC5jdXJyZW50Q29udGFjdD8uZW1haWw/LnRyaW0oKTtcclxuICAgIGlmIChjb250YWN0RW1haWwpIHJldHVybiBjb250YWN0RW1haWw7XHJcbiAgICBjb25zdCBtYXRjaCA9IGRvY3VtZW50LmNvb2tpZS5tYXRjaCgvKD86Xnw7ICl1c2VyX2VtYWlsPShbXjtdKikvKTtcclxuICAgIHJldHVybiBtYXRjaCA/IGRlY29kZVVSSUNvbXBvbmVudChtYXRjaFsxXSkudHJpbSgpIDogJyc7XHJcbiAgfVxyXG5cclxuICBmYWlsdXJlTWVzc2FnZShlcnJvcjogdW5rbm93bik6IHN0cmluZyB7XHJcbiAgICBjb25zdCBzdGF0dXMgPSBlcnJvciBpbnN0YW5jZW9mIEh0dHBFcnJvclJlc3BvbnNlID8gZXJyb3Iuc3RhdHVzIDogMDtcclxuICAgIGNvbnN0IGRldGFpbCA9IGVycm9yIGluc3RhbmNlb2YgSHR0cEVycm9yUmVzcG9uc2VcclxuICAgICAgPyAodHlwZW9mIGVycm9yLmVycm9yPy5kZXRhaWwgPT09ICdzdHJpbmcnID8gZXJyb3IuZXJyb3IuZGV0YWlsIDogJycpXHJcbiAgICAgIDogJyc7XHJcbiAgICBpZiAoZGV0YWlsKSByZXR1cm4gZGV0YWlsO1xyXG4gICAgaWYgKHN0YXR1cyA9PT0gNDAwIHx8IHN0YXR1cyA9PT0gNDAxKSB7XHJcbiAgICAgIHJldHVybiAnWW91ciBzZXNzaW9uIGlzIG5vdCB2YWxpZCBmb3IgdGlja2V0cy4gU2lnbiBvdXQgYW5kIHNpZ24gaW4gYWdhaW4sIHRoZW4gdHJ5IGFnYWluLic7XHJcbiAgICB9XHJcbiAgICBpZiAoc3RhdHVzID09PSA1MDMpIHtcclxuICAgICAgcmV0dXJuICdUaWNrZXRzIGFyZSB1bmF2YWlsYWJsZSBmb3IgYSBtb21lbnQgYmVjYXVzZSB5b3VyIHNpZ24taW4gY291bGQgbm90IGJlIGNoZWNrZWQuIFRyeSBhZ2FpbiBpbiBhIG1pbnV0ZS4nO1xyXG4gICAgfVxyXG4gICAgaWYgKCFzdGF0dXMpIHtcclxuICAgICAgcmV0dXJuICdDb3VsZCBub3QgcmVhY2ggdGhlIHRpY2tldCBzZXJ2aWNlLiBDaGVjayB5b3VyIGNvbm5lY3Rpb24gYW5kIHRyeSBhZ2Fpbi4nO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuICdGYWlsZWQgdG8gY3JlYXRlIHRpY2tldC4gUGxlYXNlIHRyeSBhZ2Fpbi4nO1xyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBhcGlCYXNlKCk6IHN0cmluZyB7XHJcbiAgICByZXR1cm4gKHRoaXMuY29uZmlnLnRpY2tldEFwaVVybCB8fCAnJykucmVwbGFjZSgvXFwvJC8sICcnKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgc2Vzc2lvbkhlYWRlcnMoKTogUmVjb3JkPHN0cmluZywgc3RyaW5nPiB7XHJcbiAgICBjb25zdCBzZXNzaW9uR2lkID0gdGhpcy5hdXRoLnNlc3Npb25HaWQ7XHJcbiAgICByZXR1cm4gc2Vzc2lvbkdpZCA/IHsgJ1gtU2Vzc2lvbi1HSUQnOiBzZXNzaW9uR2lkIH0gOiB7fTtcclxuICB9XHJcbn1cclxuIl19