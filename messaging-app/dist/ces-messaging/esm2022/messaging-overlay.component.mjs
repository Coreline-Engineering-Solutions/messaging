import { Component, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FloatingButtonComponent } from './components/floating-button/floating-button.component';
import { ChatPanelComponent } from './components/chat-panel/chat-panel.component';
import * as i0 from "@angular/core";
import * as i1 from "./services/messaging-store.service";
import * as i2 from "./services/auth.service";
import * as i3 from "./services/ticket-notification.service";
import * as i4 from "@angular/common";
export class MessagingOverlayComponent {
    store;
    auth;
    ticketNotifications;
    isAuthenticated = false;
    constructor(store, auth, ticketNotifications) {
        this.store = store;
        this.auth = auth;
        this.ticketNotifications = ticketNotifications;
    }
    ngOnInit() {
        this.initializeMessagingAuth();
        if (this.auth.isAuthenticated()) {
            this.isAuthenticated = true;
            this.store.initialize();
            this.ticketNotifications.startListening();
        }
        this.auth.session$.subscribe(() => {
            this.isAuthenticated = this.auth.isAuthenticated();
            if (this.isAuthenticated) {
                this.store.initialize();
                this.ticketNotifications.startListening();
            }
            else {
                this.ticketNotifications.stopListening();
            }
        });
    }
    initializeMessagingAuth() {
        // Check if messaging already authenticated
        if (this.auth.isAuthenticated())
            return;
        // Get session from localStorage (host app session)
        const sessionData = localStorage.getItem('session');
        if (!sessionData) {
            return;
        }
        try {
            const parsed = JSON.parse(sessionData);
            const sessionId = parsed.session_id || parsed.sessionId;
            const email = parsed.email || parsed.user_email;
            const userName = parsed.user_name || parsed.name;
            if (!sessionId || !email) {
                return;
            }
            // Create contact from session data
            const tempContactId = email.split('@')[0];
            const contact = {
                contact_id: tempContactId,
                user_gid: sessionId,
                username: userName || tempContactId,
                first_name: userName?.split(' ')[0],
                last_name: userName?.split(' ').slice(1).join(' '),
                email: email,
                company_name: 'CES',
                is_active: true
            };
            // Set messaging session
            this.auth.setSession(sessionId, contact);
        }
        catch {
        }
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingOverlayComponent, deps: [{ token: i1.MessagingStoreService }, { token: i2.AuthService }, { token: i3.TicketNotificationService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: MessagingOverlayComponent, isStandalone: true, selector: "app-messaging-overlay", ngImport: i0, template: `
    <ng-container *ngIf="isAuthenticated">
      <app-floating-button></app-floating-button>
      <app-chat-panel></app-chat-panel>
    </ng-container>
  `, isInline: true, styles: [":host{position:relative;z-index:1000}.cdk-overlay-container{position:fixed;z-index:10000!important;pointer-events:none;top:0;left:0;width:100%;height:100%}.cdk-overlay-pane{position:absolute;pointer-events:auto}.mat-mdc-tooltip{z-index:10001!important;position:relative;display:inline-flex}.mat-mdc-tooltip-surface,.mdc-tooltip__surface{display:block;box-sizing:border-box;padding:5px 8px;border-radius:6px;background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 20px #00000059;font-size:12px;line-height:1.3;white-space:nowrap;text-align:center}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i4.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: FloatingButtonComponent, selector: "app-floating-button" }, { kind: "component", type: ChatPanelComponent, selector: "app-chat-panel" }], encapsulation: i0.ViewEncapsulation.None });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingOverlayComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-messaging-overlay', standalone: true, imports: [CommonModule, FloatingButtonComponent, ChatPanelComponent], template: `
    <ng-container *ngIf="isAuthenticated">
      <app-floating-button></app-floating-button>
      <app-chat-panel></app-chat-panel>
    </ng-container>
  `, encapsulation: ViewEncapsulation.None, styles: [":host{position:relative;z-index:1000}.cdk-overlay-container{position:fixed;z-index:10000!important;pointer-events:none;top:0;left:0;width:100%;height:100%}.cdk-overlay-pane{position:absolute;pointer-events:auto}.mat-mdc-tooltip{z-index:10001!important;position:relative;display:inline-flex}.mat-mdc-tooltip-surface,.mdc-tooltip__surface{display:block;box-sizing:border-box;padding:5px 8px;border-radius:6px;background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 20px #00000059;font-size:12px;line-height:1.3;white-space:nowrap;text-align:center}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.AuthService }, { type: i3.TicketNotificationService }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWVzc2FnaW5nLW92ZXJsYXkuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2xpYi9tZXNzYWdpbmctb3ZlcmxheS5jb21wb25lbnQudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsT0FBTyxFQUFFLFNBQVMsRUFBVSxpQkFBaUIsRUFBRSxNQUFNLGVBQWUsQ0FBQztBQUNyRSxPQUFPLEVBQUUsWUFBWSxFQUFFLE1BQU0saUJBQWlCLENBQUM7QUFDL0MsT0FBTyxFQUFFLHVCQUF1QixFQUFFLE1BQU0sd0RBQXdELENBQUM7QUFDakcsT0FBTyxFQUFFLGtCQUFrQixFQUFFLE1BQU0sOENBQThDLENBQUM7Ozs7OztBQTZEbEYsTUFBTSxPQUFPLHlCQUF5QjtJQUkxQjtJQUNBO0lBQ0E7SUFMVixlQUFlLEdBQUcsS0FBSyxDQUFDO0lBRXhCLFlBQ1UsS0FBNEIsRUFDNUIsSUFBaUIsRUFDakIsbUJBQThDO1FBRjlDLFVBQUssR0FBTCxLQUFLLENBQXVCO1FBQzVCLFNBQUksR0FBSixJQUFJLENBQWE7UUFDakIsd0JBQW1CLEdBQW5CLG1CQUFtQixDQUEyQjtJQUNyRCxDQUFDO0lBRUosUUFBUTtRQUNOLElBQUksQ0FBQyx1QkFBdUIsRUFBRSxDQUFDO1FBRS9CLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxlQUFlLEVBQUUsRUFBRSxDQUFDO1lBQ2hDLElBQUksQ0FBQyxlQUFlLEdBQUcsSUFBSSxDQUFDO1lBQzVCLElBQUksQ0FBQyxLQUFLLENBQUMsVUFBVSxFQUFFLENBQUM7WUFDeEIsSUFBSSxDQUFDLG1CQUFtQixDQUFDLGNBQWMsRUFBRSxDQUFDO1FBQzVDLENBQUM7UUFFRCxJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxTQUFTLENBQUMsR0FBRyxFQUFFO1lBQ2hDLElBQUksQ0FBQyxlQUFlLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxlQUFlLEVBQUUsQ0FBQztZQUNuRCxJQUFJLElBQUksQ0FBQyxlQUFlLEVBQUUsQ0FBQztnQkFDekIsSUFBSSxDQUFDLEtBQUssQ0FBQyxVQUFVLEVBQUUsQ0FBQztnQkFDeEIsSUFBSSxDQUFDLG1CQUFtQixDQUFDLGNBQWMsRUFBRSxDQUFDO1lBQzVDLENBQUM7aUJBQU0sQ0FBQztnQkFDTixJQUFJLENBQUMsbUJBQW1CLENBQUMsYUFBYSxFQUFFLENBQUM7WUFDM0MsQ0FBQztRQUNILENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVPLHVCQUF1QjtRQUM3QiwyQ0FBMkM7UUFDM0MsSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLGVBQWUsRUFBRTtZQUFFLE9BQU87UUFFeEMsbURBQW1EO1FBQ25ELE1BQU0sV0FBVyxHQUFHLFlBQVksQ0FBQyxPQUFPLENBQUMsU0FBUyxDQUFDLENBQUM7UUFDcEQsSUFBSSxDQUFDLFdBQVcsRUFBRSxDQUFDO1lBQ2pCLE9BQU87UUFDVCxDQUFDO1FBRUQsSUFBSSxDQUFDO1lBQ0gsTUFBTSxNQUFNLEdBQUcsSUFBSSxDQUFDLEtBQUssQ0FBQyxXQUFXLENBQUMsQ0FBQztZQUN2QyxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsVUFBVSxJQUFJLE1BQU0sQ0FBQyxTQUFTLENBQUM7WUFDeEQsTUFBTSxLQUFLLEdBQUcsTUFBTSxDQUFDLEtBQUssSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDO1lBQ2hELE1BQU0sUUFBUSxHQUFHLE1BQU0sQ0FBQyxTQUFTLElBQUksTUFBTSxDQUFDLElBQUksQ0FBQztZQUVqRCxJQUFJLENBQUMsU0FBUyxJQUFJLENBQUMsS0FBSyxFQUFFLENBQUM7Z0JBQ3pCLE9BQU87WUFDVCxDQUFDO1lBRUQsbUNBQW1DO1lBQ25DLE1BQU0sYUFBYSxHQUFHLEtBQUssQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUM7WUFFMUMsTUFBTSxPQUFPLEdBQVk7Z0JBQ3ZCLFVBQVUsRUFBRSxhQUFhO2dCQUN6QixRQUFRLEVBQUUsU0FBUztnQkFDbkIsUUFBUSxFQUFFLFFBQVEsSUFBSSxhQUFhO2dCQUNuQyxVQUFVLEVBQUUsUUFBUSxFQUFFLEtBQUssQ0FBQyxHQUFHLENBQUMsQ0FBQyxDQUFDLENBQUM7Z0JBQ25DLFNBQVMsRUFBRSxRQUFRLEVBQUUsS0FBSyxDQUFDLEdBQUcsQ0FBQyxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDO2dCQUNsRCxLQUFLLEVBQUUsS0FBSztnQkFDWixZQUFZLEVBQUUsS0FBSztnQkFDbkIsU0FBUyxFQUFFLElBQUk7YUFDaEIsQ0FBQztZQUVGLHdCQUF3QjtZQUN4QixJQUFJLENBQUMsSUFBSSxDQUFDLFVBQVUsQ0FBQyxTQUFTLEVBQUUsT0FBTyxDQUFDLENBQUM7UUFDM0MsQ0FBQztRQUFDLE1BQU0sQ0FBQztRQUNULENBQUM7SUFDSCxDQUFDO3dHQW5FVSx5QkFBeUI7NEZBQXpCLHlCQUF5QixpRkFuRDFCOzs7OztHQUtULDhvQkFOUyxZQUFZLG1JQUFFLHVCQUF1QixnRUFBRSxrQkFBa0I7OzRGQW9EeEQseUJBQXlCO2tCQXZEckMsU0FBUzsrQkFDRSx1QkFBdUIsY0FDckIsSUFBSSxXQUNQLENBQUMsWUFBWSxFQUFFLHVCQUF1QixFQUFFLGtCQUFrQixDQUFDLFlBQzFEOzs7OztHQUtULGlCQTRDYyxpQkFBaUIsQ0FBQyxJQUFJIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBPbkluaXQsIFZpZXdFbmNhcHN1bGF0aW9uIH0gZnJvbSAnQGFuZ3VsYXIvY29yZSc7XHJcbmltcG9ydCB7IENvbW1vbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2NvbW1vbic7XHJcbmltcG9ydCB7IEZsb2F0aW5nQnV0dG9uQ29tcG9uZW50IH0gZnJvbSAnLi9jb21wb25lbnRzL2Zsb2F0aW5nLWJ1dHRvbi9mbG9hdGluZy1idXR0b24uY29tcG9uZW50JztcclxuaW1wb3J0IHsgQ2hhdFBhbmVsQ29tcG9uZW50IH0gZnJvbSAnLi9jb21wb25lbnRzL2NoYXQtcGFuZWwvY2hhdC1wYW5lbC5jb21wb25lbnQnO1xyXG5pbXBvcnQgeyBNZXNzYWdpbmdTdG9yZVNlcnZpY2UgfSBmcm9tICcuL3NlcnZpY2VzL21lc3NhZ2luZy1zdG9yZS5zZXJ2aWNlJztcclxuaW1wb3J0IHsgQXV0aFNlcnZpY2UgfSBmcm9tICcuL3NlcnZpY2VzL2F1dGguc2VydmljZSc7XHJcbmltcG9ydCB7IFRpY2tldE5vdGlmaWNhdGlvblNlcnZpY2UgfSBmcm9tICcuL3NlcnZpY2VzL3RpY2tldC1ub3RpZmljYXRpb24uc2VydmljZSc7XHJcbmltcG9ydCB7IENvbnRhY3QgfSBmcm9tICcuL21vZGVscy9tZXNzYWdpbmcubW9kZWxzJztcclxuXHJcbkBDb21wb25lbnQoe1xyXG4gIHNlbGVjdG9yOiAnYXBwLW1lc3NhZ2luZy1vdmVybGF5JyxcclxuICBzdGFuZGFsb25lOiB0cnVlLFxyXG4gIGltcG9ydHM6IFtDb21tb25Nb2R1bGUsIEZsb2F0aW5nQnV0dG9uQ29tcG9uZW50LCBDaGF0UGFuZWxDb21wb25lbnRdLFxyXG4gIHRlbXBsYXRlOiBgXHJcbiAgICA8bmctY29udGFpbmVyICpuZ0lmPVwiaXNBdXRoZW50aWNhdGVkXCI+XHJcbiAgICAgIDxhcHAtZmxvYXRpbmctYnV0dG9uPjwvYXBwLWZsb2F0aW5nLWJ1dHRvbj5cclxuICAgICAgPGFwcC1jaGF0LXBhbmVsPjwvYXBwLWNoYXQtcGFuZWw+XHJcbiAgICA8L25nLWNvbnRhaW5lcj5cclxuICBgLFxyXG4gIHN0eWxlczogW2BcclxuICAgIDpob3N0IHtcclxuICAgICAgcG9zaXRpb246IHJlbGF0aXZlO1xyXG4gICAgICB6LWluZGV4OiAxMDAwO1xyXG4gICAgfVxyXG5cclxuICAgIC5jZGstb3ZlcmxheS1jb250YWluZXIge1xyXG4gICAgICBwb3NpdGlvbjogZml4ZWQ7XHJcbiAgICAgIHotaW5kZXg6IDEwMDAwICFpbXBvcnRhbnQ7XHJcbiAgICAgIHBvaW50ZXItZXZlbnRzOiBub25lO1xyXG4gICAgICB0b3A6IDA7XHJcbiAgICAgIGxlZnQ6IDA7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICB9XHJcblxyXG4gICAgLmNkay1vdmVybGF5LXBhbmUge1xyXG4gICAgICBwb3NpdGlvbjogYWJzb2x1dGU7XHJcbiAgICAgIHBvaW50ZXItZXZlbnRzOiBhdXRvO1xyXG4gICAgfVxyXG5cclxuICAgIC5tYXQtbWRjLXRvb2x0aXAge1xyXG4gICAgICB6LWluZGV4OiAxMDAwMSAhaW1wb3J0YW50O1xyXG4gICAgICBwb3NpdGlvbjogcmVsYXRpdmU7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgfVxyXG5cclxuICAgIC5tYXQtbWRjLXRvb2x0aXAtc3VyZmFjZSxcclxuICAgIC5tZGMtdG9vbHRpcF9fc3VyZmFjZSB7XHJcbiAgICAgIGRpc3BsYXk6IGJsb2NrO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgICBwYWRkaW5nOiA1cHggOHB4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA2cHg7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwZjE3MmE7XHJcbiAgICAgIGNvbG9yOiAjZjhmYWZjO1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTYpO1xyXG4gICAgICBib3gtc2hhZG93OiAwIDhweCAyMHB4IHJnYmEoMCwgMCwgMCwgMC4zNSk7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTJweDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDEuMztcclxuICAgICAgd2hpdGUtc3BhY2U6IG5vd3JhcDtcclxuICAgICAgdGV4dC1hbGlnbjogY2VudGVyO1xyXG4gICAgfVxyXG4gIGBdLFxyXG4gIGVuY2Fwc3VsYXRpb246IFZpZXdFbmNhcHN1bGF0aW9uLk5vbmUsXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBNZXNzYWdpbmdPdmVybGF5Q29tcG9uZW50IGltcGxlbWVudHMgT25Jbml0IHtcclxuICBpc0F1dGhlbnRpY2F0ZWQgPSBmYWxzZTtcclxuXHJcbiAgY29uc3RydWN0b3IoXHJcbiAgICBwcml2YXRlIHN0b3JlOiBNZXNzYWdpbmdTdG9yZVNlcnZpY2UsXHJcbiAgICBwcml2YXRlIGF1dGg6IEF1dGhTZXJ2aWNlLFxyXG4gICAgcHJpdmF0ZSB0aWNrZXROb3RpZmljYXRpb25zOiBUaWNrZXROb3RpZmljYXRpb25TZXJ2aWNlXHJcbiAgKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuaW5pdGlhbGl6ZU1lc3NhZ2luZ0F1dGgoKTtcclxuXHJcbiAgICBpZiAodGhpcy5hdXRoLmlzQXV0aGVudGljYXRlZCgpKSB7XHJcbiAgICAgIHRoaXMuaXNBdXRoZW50aWNhdGVkID0gdHJ1ZTtcclxuICAgICAgdGhpcy5zdG9yZS5pbml0aWFsaXplKCk7XHJcbiAgICAgIHRoaXMudGlja2V0Tm90aWZpY2F0aW9ucy5zdGFydExpc3RlbmluZygpO1xyXG4gICAgfVxyXG5cclxuICAgIHRoaXMuYXV0aC5zZXNzaW9uJC5zdWJzY3JpYmUoKCkgPT4ge1xyXG4gICAgICB0aGlzLmlzQXV0aGVudGljYXRlZCA9IHRoaXMuYXV0aC5pc0F1dGhlbnRpY2F0ZWQoKTtcclxuICAgICAgaWYgKHRoaXMuaXNBdXRoZW50aWNhdGVkKSB7XHJcbiAgICAgICAgdGhpcy5zdG9yZS5pbml0aWFsaXplKCk7XHJcbiAgICAgICAgdGhpcy50aWNrZXROb3RpZmljYXRpb25zLnN0YXJ0TGlzdGVuaW5nKCk7XHJcbiAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgdGhpcy50aWNrZXROb3RpZmljYXRpb25zLnN0b3BMaXN0ZW5pbmcoKTtcclxuICAgICAgfVxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGluaXRpYWxpemVNZXNzYWdpbmdBdXRoKCk6IHZvaWQge1xyXG4gICAgLy8gQ2hlY2sgaWYgbWVzc2FnaW5nIGFscmVhZHkgYXV0aGVudGljYXRlZFxyXG4gICAgaWYgKHRoaXMuYXV0aC5pc0F1dGhlbnRpY2F0ZWQoKSkgcmV0dXJuO1xyXG5cclxuICAgIC8vIEdldCBzZXNzaW9uIGZyb20gbG9jYWxTdG9yYWdlIChob3N0IGFwcCBzZXNzaW9uKVxyXG4gICAgY29uc3Qgc2Vzc2lvbkRhdGEgPSBsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnc2Vzc2lvbicpO1xyXG4gICAgaWYgKCFzZXNzaW9uRGF0YSkge1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcblxyXG4gICAgdHJ5IHtcclxuICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShzZXNzaW9uRGF0YSk7XHJcbiAgICAgIGNvbnN0IHNlc3Npb25JZCA9IHBhcnNlZC5zZXNzaW9uX2lkIHx8IHBhcnNlZC5zZXNzaW9uSWQ7XHJcbiAgICAgIGNvbnN0IGVtYWlsID0gcGFyc2VkLmVtYWlsIHx8IHBhcnNlZC51c2VyX2VtYWlsO1xyXG4gICAgICBjb25zdCB1c2VyTmFtZSA9IHBhcnNlZC51c2VyX25hbWUgfHwgcGFyc2VkLm5hbWU7XHJcblxyXG4gICAgICBpZiAoIXNlc3Npb25JZCB8fCAhZW1haWwpIHtcclxuICAgICAgICByZXR1cm47XHJcbiAgICAgIH1cclxuXHJcbiAgICAgIC8vIENyZWF0ZSBjb250YWN0IGZyb20gc2Vzc2lvbiBkYXRhXHJcbiAgICAgIGNvbnN0IHRlbXBDb250YWN0SWQgPSBlbWFpbC5zcGxpdCgnQCcpWzBdO1xyXG4gICAgICBcclxuICAgICAgY29uc3QgY29udGFjdDogQ29udGFjdCA9IHtcclxuICAgICAgICBjb250YWN0X2lkOiB0ZW1wQ29udGFjdElkLFxyXG4gICAgICAgIHVzZXJfZ2lkOiBzZXNzaW9uSWQsXHJcbiAgICAgICAgdXNlcm5hbWU6IHVzZXJOYW1lIHx8IHRlbXBDb250YWN0SWQsXHJcbiAgICAgICAgZmlyc3RfbmFtZTogdXNlck5hbWU/LnNwbGl0KCcgJylbMF0sXHJcbiAgICAgICAgbGFzdF9uYW1lOiB1c2VyTmFtZT8uc3BsaXQoJyAnKS5zbGljZSgxKS5qb2luKCcgJyksXHJcbiAgICAgICAgZW1haWw6IGVtYWlsLFxyXG4gICAgICAgIGNvbXBhbnlfbmFtZTogJ0NFUycsXHJcbiAgICAgICAgaXNfYWN0aXZlOiB0cnVlXHJcbiAgICAgIH07XHJcblxyXG4gICAgICAvLyBTZXQgbWVzc2FnaW5nIHNlc3Npb25cclxuICAgICAgdGhpcy5hdXRoLnNldFNlc3Npb24oc2Vzc2lvbklkLCBjb250YWN0KTtcclxuICAgIH0gY2F0Y2gge1xyXG4gICAgfVxyXG4gIH1cclxufVxyXG4iXX0=