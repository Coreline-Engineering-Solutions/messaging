import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import * as i0 from "@angular/core";
import * as i1 from "../../services/messaging-store.service";
import * as i2 from "../../services/ticket-link.service";
import * as i3 from "@angular/common";
import * as i4 from "@angular/forms";
import * as i5 from "@angular/material/icon";
import * as i6 from "@angular/material/button";
/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
export class TicketChatComponent {
    store;
    tickets;
    ticketRef = '';
    ticket = null;
    loading = false;
    busy = false;
    error = '';
    draft = '';
    commentFiles = [];
    previews = new Map();
    sub = new Subscription();
    constructor(store, tickets) {
        this.store = store;
        this.tickets = tickets;
    }
    ngOnInit() {
        this.sub.add(this.store.activeTicketRef.subscribe((ref) => {
            if (!ref || ref === this.ticketRef && this.ticket)
                return;
            this.ticketRef = ref;
            this.load(ref);
        }));
    }
    ngOnDestroy() {
        this.sub.unsubscribe();
    }
    back() {
        this.store.closeTicket();
    }
    onCommentFiles(event) {
        const input = event.target;
        if (!input.files?.length)
            return;
        this.commentFiles = [...this.commentFiles, ...Array.from(input.files)];
        input.value = '';
    }
    onTicketFiles(event) {
        const input = event.target;
        if (!this.ticket || !input.files?.length)
            return;
        const files = Array.from(input.files);
        input.value = '';
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addAttachments(this.ticket.pk, uploaded))).subscribe({
            next: (updated) => {
                this.ticket = updated;
                this.busy = false;
                this.loadImagePreviews(updated);
            },
            error: () => {
                this.busy = false;
                this.error = 'Could not add those files to the ticket.';
            },
        });
    }
    send() {
        if (!this.ticket || this.busy)
            return;
        const text = this.draft.trim();
        if (!text && this.commentFiles.length === 0)
            return;
        const files = [...this.commentFiles];
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addComment(this.ticket.pk, text, uploaded))).subscribe({
            next: (updated) => {
                this.ticket = updated;
                this.draft = '';
                this.commentFiles = [];
                this.busy = false;
                this.loadImagePreviews(updated);
            },
            error: () => {
                this.busy = false;
                this.error = 'Could not post that comment.';
            },
        });
    }
    isImage(filename) {
        return !!filename && /\.(png|jpe?g|gif|bmp|webp|svg|ico|tiff)$/i.test(filename);
    }
    preview(fileId) {
        return this.previews.get(fileId) || null;
    }
    download(fileId, filename) {
        this.tickets.downloadFile(fileId, filename);
    }
    loadImagePreviews(ticket) {
        const files = [
            ...(ticket.attachments || []),
            ...(ticket.service_comments || []).flatMap((message) => message.attachments || []),
        ];
        for (const file of files) {
            if (!file.file_id || !this.isImage(file.filename) || this.previews.has(file.file_id))
                continue;
            this.previews.set(file.file_id, '');
            this.tickets.fileDataUrl(file.file_id).subscribe({
                next: (url) => this.previews.set(file.file_id, url),
                error: () => this.previews.delete(file.file_id),
            });
        }
    }
    load(ref) {
        this.loading = true;
        this.error = '';
        this.ticket = null;
        this.tickets.getTicket(ref).subscribe({
            next: (ticket) => {
                this.ticket = ticket;
                this.loading = false;
                this.loadImagePreviews(ticket);
            },
            error: () => {
                this.loading = false;
                this.error = `Could not open ${ref}.`;
            },
        });
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, deps: [{ token: i1.MessagingStoreService }, { token: i2.TicketLinkService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketChatComponent, isStandalone: true, selector: "app-ticket-chat", ngImport: i0, template: `
    <div class="ticket-chat">
      <div class="ticket-header">
        <button mat-icon-button type="button" (click)="back()" title="Back">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <div class="ticket-heading">
          <span class="ticket-ref">{{ ticketRef || 'Ticket' }}</span>
          <span class="ticket-status" *ngIf="ticket">{{ ticket.ticket_status }}</span>
        </div>
      </div>

      <div class="ticket-body" *ngIf="ticket; else ticketState">
        <p class="ticket-meta">
          {{ ticket.type }}<ng-container *ngIf="ticket.type_detail && ticket.type_detail !== 'N/A'"> — {{ ticket.type_detail }}</ng-container>
          · {{ ticket.department }} · {{ ticket.platform }}
        </p>
        <p class="ticket-comments" *ngIf="ticket.comments">{{ ticket.comments }}</p>

        <div class="section-title">
          <span>Attachments ({{ ticket.attachments?.length || 0 }})</span>
          <button type="button" class="text-btn" (click)="ticketFileInput.click()" [disabled]="busy">Add files</button>
          <input #ticketFileInput type="file" multiple hidden (change)="onTicketFiles($event)" />
        </div>
        <p class="empty" *ngIf="!ticket.attachments?.length">No files on this ticket yet.</p>
        <button
          type="button"
          class="file-row"
          *ngFor="let file of ticket.attachments"
          (click)="download(file.file_id, file.filename)"
        >
          <mat-icon>attach_file</mat-icon>
          {{ file.filename || 'File' }}
        </button>

        <div class="section-title">Service comments</div>
        <p class="empty" *ngIf="!ticket.service_comments?.length">No comments yet.</p>
        <div class="comment" *ngFor="let msg of ticket.service_comments">
          <div class="comment-top">
            <span>{{ msg.user }}</span>
            <span>{{ msg.timestamp | date:'short' }}</span>
          </div>
          <p *ngIf="msg.message">{{ msg.message }}</p>
          <ng-container *ngFor="let file of msg.attachments">
            <img
              *ngIf="isImage(file.filename) && preview(file.file_id) as src"
              [src]="src"
              class="comment-image"
              [alt]="file.filename || 'Image'"
              (click)="download(file.file_id, file.filename)"
            />
            <button
              type="button"
              class="file-row"
              (click)="download(file.file_id, file.filename)"
            >
              <mat-icon>{{ isImage(file.filename) ? 'download' : 'attach_file' }}</mat-icon>
              {{ file.filename || 'File' }}
            </button>
          </ng-container>
        </div>
      </div>

      <ng-template #ticketState>
        <div class="empty">{{ error || (loading ? 'Loading ticket...' : 'Ticket not available.') }}</div>
      </ng-template>

      <div class="composer" *ngIf="ticket">
        <div class="pending" *ngIf="commentFiles.length">
          <span *ngFor="let file of commentFiles; let i = index">
            {{ file.name }}
            <button type="button" (click)="commentFiles.splice(i, 1)">×</button>
          </span>
        </div>
        <div class="composer-row">
          <button type="button" class="icon-btn" (click)="commentFileInput.click()" [disabled]="busy" title="Attach files">
            <mat-icon>attach_file</mat-icon>
          </button>
          <input #commentFileInput type="file" multiple hidden (change)="onCommentFiles($event)" />
          <textarea
            [(ngModel)]="draft"
            rows="2"
            placeholder="Comment on this ticket..."
            [disabled]="busy"
          ></textarea>
          <button type="button" class="send-btn" (click)="send()" [disabled]="busy || (!draft.trim() && !commentFiles.length)">
            <mat-icon>send</mat-icon>
          </button>
        </div>
        <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </div>
    </div>
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:8px 16px 16px}.ticket-comments,.comment p{margin:8px 0;white-space:pre-wrap;font-size:13px}.section-title{justify-content:space-between;margin-top:16px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.file-row{color:#e2e8f0;padding:4px 0}.comment{margin-top:10px;padding:8px 10px;border-radius:10px;background:#ffffff0f}.comment-image{display:block;max-width:100%;max-height:220px;margin-top:8px;border-radius:8px;cursor:pointer;object-fit:contain}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}.composer-row textarea{flex:1;resize:none;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#ffffff0d;color:#fff;padding:8px 10px;font:inherit}.send-btn,.icon-btn{color:#fff}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:12px 0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "pipe", type: i3.DatePipe, name: "date" }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-chat', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule], template: `
    <div class="ticket-chat">
      <div class="ticket-header">
        <button mat-icon-button type="button" (click)="back()" title="Back">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <div class="ticket-heading">
          <span class="ticket-ref">{{ ticketRef || 'Ticket' }}</span>
          <span class="ticket-status" *ngIf="ticket">{{ ticket.ticket_status }}</span>
        </div>
      </div>

      <div class="ticket-body" *ngIf="ticket; else ticketState">
        <p class="ticket-meta">
          {{ ticket.type }}<ng-container *ngIf="ticket.type_detail && ticket.type_detail !== 'N/A'"> — {{ ticket.type_detail }}</ng-container>
          · {{ ticket.department }} · {{ ticket.platform }}
        </p>
        <p class="ticket-comments" *ngIf="ticket.comments">{{ ticket.comments }}</p>

        <div class="section-title">
          <span>Attachments ({{ ticket.attachments?.length || 0 }})</span>
          <button type="button" class="text-btn" (click)="ticketFileInput.click()" [disabled]="busy">Add files</button>
          <input #ticketFileInput type="file" multiple hidden (change)="onTicketFiles($event)" />
        </div>
        <p class="empty" *ngIf="!ticket.attachments?.length">No files on this ticket yet.</p>
        <button
          type="button"
          class="file-row"
          *ngFor="let file of ticket.attachments"
          (click)="download(file.file_id, file.filename)"
        >
          <mat-icon>attach_file</mat-icon>
          {{ file.filename || 'File' }}
        </button>

        <div class="section-title">Service comments</div>
        <p class="empty" *ngIf="!ticket.service_comments?.length">No comments yet.</p>
        <div class="comment" *ngFor="let msg of ticket.service_comments">
          <div class="comment-top">
            <span>{{ msg.user }}</span>
            <span>{{ msg.timestamp | date:'short' }}</span>
          </div>
          <p *ngIf="msg.message">{{ msg.message }}</p>
          <ng-container *ngFor="let file of msg.attachments">
            <img
              *ngIf="isImage(file.filename) && preview(file.file_id) as src"
              [src]="src"
              class="comment-image"
              [alt]="file.filename || 'Image'"
              (click)="download(file.file_id, file.filename)"
            />
            <button
              type="button"
              class="file-row"
              (click)="download(file.file_id, file.filename)"
            >
              <mat-icon>{{ isImage(file.filename) ? 'download' : 'attach_file' }}</mat-icon>
              {{ file.filename || 'File' }}
            </button>
          </ng-container>
        </div>
      </div>

      <ng-template #ticketState>
        <div class="empty">{{ error || (loading ? 'Loading ticket...' : 'Ticket not available.') }}</div>
      </ng-template>

      <div class="composer" *ngIf="ticket">
        <div class="pending" *ngIf="commentFiles.length">
          <span *ngFor="let file of commentFiles; let i = index">
            {{ file.name }}
            <button type="button" (click)="commentFiles.splice(i, 1)">×</button>
          </span>
        </div>
        <div class="composer-row">
          <button type="button" class="icon-btn" (click)="commentFileInput.click()" [disabled]="busy" title="Attach files">
            <mat-icon>attach_file</mat-icon>
          </button>
          <input #commentFileInput type="file" multiple hidden (change)="onCommentFiles($event)" />
          <textarea
            [(ngModel)]="draft"
            rows="2"
            placeholder="Comment on this ticket..."
            [disabled]="busy"
          ></textarea>
          <button type="button" class="send-btn" (click)="send()" [disabled]="busy || (!draft.trim() && !commentFiles.length)">
            <mat-icon>send</mat-icon>
          </button>
        </div>
        <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </div>
    </div>
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:8px 16px 16px}.ticket-comments,.comment p{margin:8px 0;white-space:pre-wrap;font-size:13px}.section-title{justify-content:space-between;margin-top:16px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.file-row{color:#e2e8f0;padding:4px 0}.comment{margin-top:10px;padding:8px 10px;border-radius:10px;background:#ffffff0f}.comment-image{display:block;max-width:100%;max-height:220px;margin-top:8px;border-radius:8px;cursor:pointer;object-fit:contain}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}.composer-row textarea{flex:1;resize:none;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#ffffff0d;color:#fff;padding:8px 10px;font:inherit}.send-btn,.icon-btn{color:#fff}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:12px 0}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketLinkService }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWNoYXQuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vLi4vc3JjL2xpYi9jb21wb25lbnRzL3RpY2tldC1jaGF0L3RpY2tldC1jaGF0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFxQixNQUFNLGVBQWUsQ0FBQztBQUM3RCxPQUFPLEVBQUUsWUFBWSxFQUFFLE1BQU0saUJBQWlCLENBQUM7QUFDL0MsT0FBTyxFQUFFLFdBQVcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQzdDLE9BQU8sRUFBRSxhQUFhLEVBQUUsTUFBTSx3QkFBd0IsQ0FBQztBQUN2RCxPQUFPLEVBQUUsZUFBZSxFQUFFLE1BQU0sMEJBQTBCLENBQUM7QUFDM0QsT0FBTyxFQUFFLFlBQVksRUFBRSxTQUFTLEVBQUUsTUFBTSxNQUFNLENBQUM7Ozs7Ozs7O0FBSS9DOzs7R0FHRztBQWtKSCxNQUFNLE9BQU8sbUJBQW1CO0lBWXBCO0lBQ0E7SUFaVixTQUFTLEdBQUcsRUFBRSxDQUFDO0lBQ2YsTUFBTSxHQUF3QixJQUFJLENBQUM7SUFDbkMsT0FBTyxHQUFHLEtBQUssQ0FBQztJQUNoQixJQUFJLEdBQUcsS0FBSyxDQUFDO0lBQ2IsS0FBSyxHQUFHLEVBQUUsQ0FBQztJQUNYLEtBQUssR0FBRyxFQUFFLENBQUM7SUFDWCxZQUFZLEdBQVcsRUFBRSxDQUFDO0lBQ2xCLFFBQVEsR0FBRyxJQUFJLEdBQUcsRUFBa0IsQ0FBQztJQUNyQyxHQUFHLEdBQUcsSUFBSSxZQUFZLEVBQUUsQ0FBQztJQUVqQyxZQUNVLEtBQTRCLEVBQzVCLE9BQTBCO1FBRDFCLFVBQUssR0FBTCxLQUFLLENBQXVCO1FBQzVCLFlBQU8sR0FBUCxPQUFPLENBQW1CO0lBQ2pDLENBQUM7SUFFSixRQUFRO1FBQ04sSUFBSSxDQUFDLEdBQUcsQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxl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LEVBQUUsQ0FBQyxNQUFNLEVBQUUsRUFBRTtnQkFDZixJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztnQkFDckIsSUFBSSxDQUFDLE9BQU8sR0FBRyxLQUFLLENBQUM7Z0JBQ3JCLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxNQUFNLENBQUMsQ0FBQztZQUNqQyxDQUFDO1lBQ0QsS0FBSyxFQUFFLEdBQUcsRUFBRTtnQkFDVixJQUFJLENBQUMsT0FBTyxHQUFHLEtBQUssQ0FBQztnQkFDckIsSUFBSSxDQUFDLEtBQUssR0FBRyxrQkFBa0IsR0FBRyxHQUFHLENBQUM7WUFDeEMsQ0FBQztTQUNGLENBQUMsQ0FBQztJQUNMLENBQUM7d0dBL0hVLG1CQUFtQjs0RkFBbkIsbUJBQW1CLDJFQTdJcEI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBNEZULGluREE3RlMsWUFBWSxrVEFBRSxXQUFXLDhtQkFBRSxhQUFhLG1MQUFFLGVBQWU7OzRGQThJeEQsbUJBQW1CO2tCQWpKL0IsU0FBUzsrQkFDRSxpQkFBaUIsY0FDZixJQUFJLFdBQ1AsQ0FBQyxZQUFZLEVBQUUsV0FBVyxFQUFFLGFBQWEsRUFBRSxlQUFlLENBQUMsWUFDMUQ7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBNEZUIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBPbkRlc3Ryb3ksIE9uSW5pdCB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBNYXRCdXR0b25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9idXR0b24nO1xyXG5pbXBvcnQgeyBTdWJzY3JpcHRpb24sIHN3aXRjaE1hcCB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBNZXNzYWdpbmdTdG9yZVNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy9tZXNzYWdpbmctc3RvcmUuc2VydmljZSc7XHJcbmltcG9ydCB7IExpbmtlZFRpY2tldCwgVGlja2V0TGlua1NlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbGluay5zZXJ2aWNlJztcclxuXHJcbi8qKlxyXG4gKiBUaWNrZXQgb3BlbmVkIGZyb20gdGhlIHdlYnZpZXcgY2hhdC4gVGhlIHNhbWUgcGVyc29uIGNhbiByZWFkIGl0LFxyXG4gKiBhZGQgYSBzZXJ2aWNlIGNvbW1lbnQgKHdpdGggZmlsZXMpLCBhbmQgYWRkIGZpbGVzIHRvIHRoZSB0aWNrZXQuXHJcbiAqL1xyXG5AQ29tcG9uZW50KHtcclxuICBzZWxlY3RvcjogJ2FwcC10aWNrZXQtY2hhdCcsXHJcbiAgc3RhbmRhbG9uZTogdHJ1ZSxcclxuICBpbXBvcnRzOiBbQ29tbW9uTW9kdWxlLCBGb3Jtc01vZHVsZSwgTWF0SWNvbk1vZHVsZSwgTWF0QnV0dG9uTW9kdWxlXSxcclxuICB0ZW1wbGF0ZTogYFxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1jaGF0XCI+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaGVhZGVyXCI+XHJcbiAgICAgICAgPGJ1dHRvbiBtYXQtaWNvbi1idXR0b24gdHlwZT1cImJ1dHRvblwiIChjbGljayk9XCJiYWNrKClcIiB0aXRsZT1cIkJhY2tcIj5cclxuICAgICAgICAgIDxtYXQtaWNvbj5hcnJvd19iYWNrPC9tYXQtaWNvbj5cclxuICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWhlYWRpbmdcIj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXJlZlwiPnt7IHRpY2tldFJlZiB8fCAnVGlja2V0JyB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXN0YXR1c1wiICpuZ0lmPVwidGlja2V0XCI+e3sgdGlja2V0LnRpY2tldF9zdGF0dXMgfX08L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1ib2R5XCIgKm5nSWY9XCJ0aWNrZXQ7IGVsc2UgdGlja2V0U3RhdGVcIj5cclxuICAgICAgICA8cCBjbGFzcz1cInRpY2tldC1tZXRhXCI+XHJcbiAgICAgICAgICB7eyB0aWNrZXQudHlwZSB9fTxuZy1jb250YWluZXIgKm5nSWY9XCJ0aWNrZXQudHlwZV9kZXRhaWwgJiYgdGlja2V0LnR5cGVfZGV0YWlsICE9PSAnTi9BJ1wiPiDigJQge3sgdGlja2V0LnR5cGVfZGV0YWlsIH19PC9uZy1jb250YWluZXI+XHJcbiAgICAgICAgICDCtyB7eyB0aWNrZXQuZGVwYXJ0bWVudCB9fSDCtyB7eyB0aWNrZXQucGxhdGZvcm0gfX1cclxuICAgICAgICA8L3A+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtY29tbWVudHNcIiAqbmdJZj1cInRpY2tldC5jb21tZW50c1wiPnt7IHRpY2tldC5jb21tZW50cyB9fTwvcD5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5cclxuICAgICAgICAgIDxzcGFuPkF0dGFjaG1lbnRzICh7eyB0aWNrZXQuYXR0YWNobWVudHM/Lmxlbmd0aCB8fCAwIH19KTwvc3Bhbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGV4dC1idG5cIiAoY2xpY2spPVwidGlja2V0RmlsZUlucHV0LmNsaWNrKClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPkFkZCBmaWxlczwvYnV0dG9uPlxyXG4gICAgICAgICAgPGlucHV0ICN0aWNrZXRGaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvblRpY2tldEZpbGVzKCRldmVudClcIiAvPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiZW1wdHlcIiAqbmdJZj1cIiF0aWNrZXQuYXR0YWNobWVudHM/Lmxlbmd0aFwiPk5vIGZpbGVzIG9uIHRoaXMgdGlja2V0IHlldC48L3A+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICBjbGFzcz1cImZpbGUtcm93XCJcclxuICAgICAgICAgICpuZ0Zvcj1cImxldCBmaWxlIG9mIHRpY2tldC5hdHRhY2htZW50c1wiXHJcbiAgICAgICAgICAoY2xpY2spPVwiZG93bmxvYWQoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiXHJcbiAgICAgICAgPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmF0dGFjaF9maWxlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIHt7IGZpbGUuZmlsZW5hbWUgfHwgJ0ZpbGUnIH19XHJcbiAgICAgICAgPC9idXR0b24+XHJcblxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJzZWN0aW9uLXRpdGxlXCI+U2VydmljZSBjb21tZW50czwvZGl2PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiZW1wdHlcIiAqbmdJZj1cIiF0aWNrZXQuc2VydmljZV9jb21tZW50cz8ubGVuZ3RoXCI+Tm8gY29tbWVudHMgeWV0LjwvcD5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiY29tbWVudFwiICpuZ0Zvcj1cImxldCBtc2cgb2YgdGlja2V0LnNlcnZpY2VfY29tbWVudHNcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJjb21tZW50LXRvcFwiPlxyXG4gICAgICAgICAgICA8c3Bhbj57eyBtc2cudXNlciB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgPHNwYW4+e3sgbXNnLnRpbWVzdGFtcCB8IGRhdGU6J3Nob3J0JyB9fTwvc3Bhbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPHAgKm5nSWY9XCJtc2cubWVzc2FnZVwiPnt7IG1zZy5tZXNzYWdlIH19PC9wPlxyXG4gICAgICAgICAgPG5nLWNvbnRhaW5lciAqbmdGb3I9XCJsZXQgZmlsZSBvZiBtc2cuYXR0YWNobWVudHNcIj5cclxuICAgICAgICAgICAgPGltZ1xyXG4gICAgICAgICAgICAgICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKSAmJiBwcmV2aWV3KGZpbGUuZmlsZV9pZCkgYXMgc3JjXCJcclxuICAgICAgICAgICAgICBbc3JjXT1cInNyY1wiXHJcbiAgICAgICAgICAgICAgY2xhc3M9XCJjb21tZW50LWltYWdlXCJcclxuICAgICAgICAgICAgICBbYWx0XT1cImZpbGUuZmlsZW5hbWUgfHwgJ0ltYWdlJ1wiXHJcbiAgICAgICAgICAgICAgKGNsaWNrKT1cImRvd25sb2FkKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIlxyXG4gICAgICAgICAgICAvPlxyXG4gICAgICAgICAgICA8YnV0dG9uXHJcbiAgICAgICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICAgICAgY2xhc3M9XCJmaWxlLXJvd1wiXHJcbiAgICAgICAgICAgICAgKGNsaWNrKT1cImRvd25sb2FkKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIlxyXG4gICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgPG1hdC1pY29uPnt7IGlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgPyAnZG93bmxvYWQnIDogJ2F0dGFjaF9maWxlJyB9fTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAge3sgZmlsZS5maWxlbmFtZSB8fCAnRmlsZScgfX1cclxuICAgICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICA8L25nLWNvbnRhaW5lcj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8bmctdGVtcGxhdGUgI3RpY2tldFN0YXRlPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJlbXB0eVwiPnt7IGVycm9yIHx8IChsb2FkaW5nID8gJ0xvYWRpbmcgdGlja2V0Li4uJyA6ICdUaWNrZXQgbm90IGF2YWlsYWJsZS4nKSB9fTwvZGl2PlxyXG4gICAgICA8L25nLXRlbXBsYXRlPlxyXG5cclxuICAgICAgPGRpdiBjbGFzcz1cImNvbXBvc2VyXCIgKm5nSWY9XCJ0aWNrZXRcIj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVuZGluZ1wiICpuZ0lmPVwiY29tbWVudEZpbGVzLmxlbmd0aFwiPlxyXG4gICAgICAgICAgPHNwYW4gKm5nRm9yPVwibGV0IGZpbGUgb2YgY29tbWVudEZpbGVzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICAgIHt7IGZpbGUubmFtZSB9fVxyXG4gICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiAoY2xpY2spPVwiY29tbWVudEZpbGVzLnNwbGljZShpLCAxKVwiPsOXPC9idXR0b24+XHJcbiAgICAgICAgICA8L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImNvbXBvc2VyLXJvd1wiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJpY29uLWJ0blwiIChjbGljayk9XCJjb21tZW50RmlsZUlucHV0LmNsaWNrKClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiIHRpdGxlPVwiQXR0YWNoIGZpbGVzXCI+XHJcbiAgICAgICAgICAgIDxtYXQtaWNvbj5hdHRhY2hfZmlsZTwvbWF0LWljb24+XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgIDxpbnB1dCAjY29tbWVudEZpbGVJbnB1dCB0eXBlPVwiZmlsZVwiIG11bHRpcGxlIGhpZGRlbiAoY2hhbmdlKT1cIm9uQ29tbWVudEZpbGVzKCRldmVudClcIiAvPlxyXG4gICAgICAgICAgPHRleHRhcmVhXHJcbiAgICAgICAgICAgIFsobmdNb2RlbCldPVwiZHJhZnRcIlxyXG4gICAgICAgICAgICByb3dzPVwiMlwiXHJcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiQ29tbWVudCBvbiB0aGlzIHRpY2tldC4uLlwiXHJcbiAgICAgICAgICAgIFtkaXNhYmxlZF09XCJidXN5XCJcclxuICAgICAgICAgID48L3RleHRhcmVhPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJzZW5kLWJ0blwiIChjbGljayk9XCJzZW5kKClcIiBbZGlzYWJsZWRdPVwiYnVzeSB8fCAoIWRyYWZ0LnRyaW0oKSAmJiAhY29tbWVudEZpbGVzLmxlbmd0aClcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPnNlbmQ8L21hdC1pY29uPlxyXG4gICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJlcnJvclwiICpuZ0lmPVwiZXJyb3IgJiYgdGlja2V0XCI+e3sgZXJyb3IgfX08L3A+XHJcbiAgICAgIDwvZGl2PlxyXG4gICAgPC9kaXY+XHJcbiAgYCxcclxuICBzdHlsZXM6IFtgXHJcbiAgICA6aG9zdCB7IGRpc3BsYXk6IGJsb2NrOyBoZWlnaHQ6IDEwMCU7IH1cclxuICAgIC50aWNrZXQtY2hhdCB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XHJcbiAgICAgIGhlaWdodDogMTAwJTtcclxuICAgICAgYmFja2dyb3VuZDogIzA0MTMyMjtcclxuICAgICAgY29sb3I6ICNmOGZhZmM7XHJcbiAgICB9XHJcbiAgICAudGlja2V0LWhlYWRlciwgLmNvbXBvc2VyLXJvdywgLmNvbW1lbnQtdG9wLCAuc2VjdGlvbi10aXRsZSwgLmZpbGUtcm93IHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA4cHg7XHJcbiAgICB9XHJcbiAgICAudGlja2V0LWhlYWRlciB7IHBhZGRpbmc6IDhweCA4cHggMDsgfVxyXG4gICAgLnRpY2tldC1oZWFkaW5nIHsgZGlzcGxheTogZmxleDsgZmxleC1kaXJlY3Rpb246IGNvbHVtbjsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAudGlja2V0LXJlZiB7IGZvbnQtd2VpZ2h0OiA3MDA7IH1cclxuICAgIC50aWNrZXQtc3RhdHVzLCAudGlja2V0LW1ldGEsIC5lbXB0eSwgLmNvbW1lbnQtdG9wIHNwYW46bGFzdC1jaGlsZCB7IGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuNik7IGZvbnQtc2l6ZTogMTJweDsgfVxyXG4gICAgLnRpY2tldC1ib2R5IHsgZmxleDogMTsgb3ZlcmZsb3c6IGF1dG87IHBhZGRpbmc6IDhweCAxNnB4IDE2cHg7IH1cclxuICAgIC50aWNrZXQtY29tbWVudHMsIC5jb21tZW50IHAgeyBtYXJnaW46IDhweCAwOyB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7IGZvbnQtc2l6ZTogMTNweDsgfVxyXG4gICAgLnNlY3Rpb24tdGl0bGUgeyBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47IG1hcmdpbi10b3A6IDE2cHg7IGZvbnQtc2l6ZTogMTJweDsgZm9udC13ZWlnaHQ6IDcwMDsgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTsgbGV0dGVyLXNwYWNpbmc6IDAuMDRlbTsgfVxyXG4gICAgLnRleHQtYnRuLCAuZmlsZS1yb3csIC5pY29uLWJ0biwgLnNlbmQtYnRuLCAucGVuZGluZyBidXR0b24ge1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogIzdkZDNmYztcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG4gICAgLmZpbGUtcm93IHsgY29sb3I6ICNlMmU4ZjA7IHBhZGRpbmc6IDRweCAwOyB9XHJcbiAgICAuY29tbWVudCB7IG1hcmdpbi10b3A6IDEwcHg7IHBhZGRpbmc6IDhweCAxMHB4OyBib3JkZXItcmFkaXVzOiAxMHB4OyBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDYpOyB9XHJcbiAgICAuY29tbWVudC1pbWFnZSB7IGRpc3BsYXk6IGJsb2NrOyBtYXgtd2lkdGg6IDEwMCU7IG1heC1oZWlnaHQ6IDIyMHB4OyBtYXJnaW4tdG9wOiA4cHg7IGJvcmRlci1yYWRpdXM6IDhweDsgY3Vyc29yOiBwb2ludGVyOyBvYmplY3QtZml0OiBjb250YWluOyB9XHJcbiAgICAuY29tcG9zZXIgeyBib3JkZXItdG9wOiAxcHggc29saWQgcmdiYSgyNTUsMjU1LDI1NSwwLjEyKTsgcGFkZGluZzogMTBweCAxMnB4IDE0cHg7IH1cclxuICAgIC5jb21wb3Nlci1yb3cgdGV4dGFyZWEge1xyXG4gICAgICBmbGV4OiAxO1xyXG4gICAgICByZXNpemU6IG5vbmU7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LDI1NSwyNTUsMC4wNSk7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgZm9udDogaW5oZXJpdDtcclxuICAgIH1cclxuICAgIC5zZW5kLWJ0biwgLmljb24tYnRuIHsgY29sb3I6ICNmZmY7IH1cclxuICAgIC5wZW5kaW5nIHsgZGlzcGxheTogZmxleDsgZmxleC13cmFwOiB3cmFwOyBnYXA6IDZweDsgbWFyZ2luLWJvdHRvbTogOHB4OyBmb250LXNpemU6IDEycHg7IH1cclxuICAgIC5wZW5kaW5nIHNwYW4geyBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDgpOyBib3JkZXItcmFkaXVzOiA5OTlweDsgcGFkZGluZzogM3B4IDhweDsgfVxyXG4gICAgLmVycm9yIHsgY29sb3I6ICNmY2E1YTU7IGZvbnQtc2l6ZTogMTJweDsgbWFyZ2luOiA4cHggMCAwOyB9XHJcbiAgICAuZW1wdHkgeyBwYWRkaW5nOiAxMnB4IDA7IH1cclxuICBgXSxcclxufSlcclxuZXhwb3J0IGNsYXNzIFRpY2tldENoYXRDb21wb25lbnQgaW1wbGVtZW50cyBPbkluaXQsIE9uRGVzdHJveSB7XHJcbiAgdGlja2V0UmVmID0gJyc7XHJcbiAgdGlja2V0OiBMaW5rZWRUaWNrZXQgfCBudWxsID0gbnVsbDtcclxuICBsb2FkaW5nID0gZmFsc2U7XHJcbiAgYnVzeSA9IGZhbHNlO1xyXG4gIGVycm9yID0gJyc7XHJcbiAgZHJhZnQgPSAnJztcclxuICBjb21tZW50RmlsZXM6IEZpbGVbXSA9IFtdO1xyXG4gIHByaXZhdGUgcHJldmlld3MgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xyXG4gIHByaXZhdGUgc3ViID0gbmV3IFN1YnNjcmlwdGlvbigpO1xyXG5cclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgc3RvcmU6IE1lc3NhZ2luZ1N0b3JlU2VydmljZSxcclxuICAgIHByaXZhdGUgdGlja2V0czogVGlja2V0TGlua1NlcnZpY2UsXHJcbiAgKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3ViLmFkZCh0aGlzLnN0b3JlLmFjdGl2ZVRpY2tldFJlZi5zdWJzY3JpYmUoKHJlZikgPT4ge1xyXG4gICAgICBpZiAoIXJlZiB8fCByZWYgPT09IHRoaXMudGlja2V0UmVmICYmIHRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICAgIHRoaXMudGlja2V0UmVmID0gcmVmO1xyXG4gICAgICB0aGlzLmxvYWQocmVmKTtcclxuICAgIH0pKTtcclxuICB9XHJcblxyXG4gIG5nT25EZXN0cm95KCk6IHZvaWQge1xyXG4gICAgdGhpcy5zdWIudW5zdWJzY3JpYmUoKTtcclxuICB9XHJcblxyXG4gIGJhY2soKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3JlLmNsb3NlVGlja2V0KCk7XHJcbiAgfVxyXG5cclxuICBvbkNvbW1lbnRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIWlucHV0LmZpbGVzPy5sZW5ndGgpIHJldHVybjtcclxuICAgIHRoaXMuY29tbWVudEZpbGVzID0gWy4uLnRoaXMuY29tbWVudEZpbGVzLCAuLi5BcnJheS5mcm9tKGlucHV0LmZpbGVzKV07XHJcbiAgICBpbnB1dC52YWx1ZSA9ICcnO1xyXG4gIH1cclxuXHJcbiAgb25UaWNrZXRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICFpbnB1dC5maWxlcz8ubGVuZ3RoKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IEFycmF5LmZyb20oaW5wdXQuZmlsZXMpO1xyXG4gICAgaW5wdXQudmFsdWUgPSAnJztcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMudXBsb2FkRmlsZXMoZmlsZXMpLnBpcGUoXHJcbiAgICAgIHN3aXRjaE1hcCgodXBsb2FkZWQpID0+IHRoaXMudGlja2V0cy5hZGRBdHRhY2htZW50cyh0aGlzLnRpY2tldCEucGssIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgYWRkIHRob3NlIGZpbGVzIHRvIHRoZSB0aWNrZXQuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgc2VuZCgpOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgdGhpcy5idXN5KSByZXR1cm47XHJcbiAgICBjb25zdCB0ZXh0ID0gdGhpcy5kcmFmdC50cmltKCk7XHJcbiAgICBpZiAoIXRleHQgJiYgdGhpcy5jb21tZW50RmlsZXMubGVuZ3RoID09PSAwKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IFsuLi50aGlzLmNvbW1lbnRGaWxlc107XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy5lcnJvciA9ICcnO1xyXG4gICAgdGhpcy50aWNrZXRzLnVwbG9hZEZpbGVzKGZpbGVzKS5waXBlKFxyXG4gICAgICBzd2l0Y2hNYXAoKHVwbG9hZGVkKSA9PiB0aGlzLnRpY2tldHMuYWRkQ29tbWVudCh0aGlzLnRpY2tldCEucGssIHRleHQsIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuZHJhZnQgPSAnJztcclxuICAgICAgICB0aGlzLmNvbW1lbnRGaWxlcyA9IFtdO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgcG9zdCB0aGF0IGNvbW1lbnQuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgaXNJbWFnZShmaWxlbmFtZT86IHN0cmluZyk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICEhZmlsZW5hbWUgJiYgL1xcLihwbmd8anBlP2d8Z2lmfGJtcHx3ZWJwfHN2Z3xpY298dGlmZikkL2kudGVzdChmaWxlbmFtZSk7XHJcbiAgfVxyXG5cclxuICBwcmV2aWV3KGZpbGVJZDogc3RyaW5nKTogc3RyaW5nIHwgbnVsbCB7XHJcbiAgICByZXR1cm4gdGhpcy5wcmV2aWV3cy5nZXQoZmlsZUlkKSB8fCBudWxsO1xyXG4gIH1cclxuXHJcbiAgZG93bmxvYWQoZmlsZUlkOiBzdHJpbmcsIGZpbGVuYW1lPzogc3RyaW5nKTogdm9pZCB7XHJcbiAgICB0aGlzLnRpY2tldHMuZG93bmxvYWRGaWxlKGZpbGVJZCwgZmlsZW5hbWUpO1xyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBsb2FkSW1hZ2VQcmV2aWV3cyh0aWNrZXQ6IExpbmtlZFRpY2tldCk6IHZvaWQge1xyXG4gICAgY29uc3QgZmlsZXMgPSBbXHJcbiAgICAgIC4uLih0aWNrZXQuYXR0YWNobWVudHMgfHwgW10pLFxyXG4gICAgICAuLi4odGlja2V0LnNlcnZpY2VfY29tbWVudHMgfHwgW10pLmZsYXRNYXAoKG1lc3NhZ2UpID0+IG1lc3NhZ2UuYXR0YWNobWVudHMgfHwgW10pLFxyXG4gICAgXTtcclxuICAgIGZvciAoY29uc3QgZmlsZSBvZiBmaWxlcykge1xyXG4gICAgICBpZiAoIWZpbGUuZmlsZV9pZCB8fCAhdGhpcy5pc0ltYWdlKGZpbGUuZmlsZW5hbWUpIHx8IHRoaXMucHJldmlld3MuaGFzKGZpbGUuZmlsZV9pZCkpIGNvbnRpbnVlO1xyXG4gICAgICB0aGlzLnByZXZpZXdzLnNldChmaWxlLmZpbGVfaWQsICcnKTtcclxuICAgICAgdGhpcy50aWNrZXRzLmZpbGVEYXRhVXJsKGZpbGUuZmlsZV9pZCkuc3Vic2NyaWJlKHtcclxuICAgICAgICBuZXh0OiAodXJsKSA9PiB0aGlzLnByZXZpZXdzLnNldChmaWxlLmZpbGVfaWQsIHVybCksXHJcbiAgICAgICAgZXJyb3I6ICgpID0+IHRoaXMucHJldmlld3MuZGVsZXRlKGZpbGUuZmlsZV9pZCksXHJcbiAgICAgIH0pO1xyXG4gICAgfVxyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBsb2FkKHJlZjogc3RyaW5nKTogdm9pZCB7XHJcbiAgICB0aGlzLmxvYWRpbmcgPSB0cnVlO1xyXG4gICAgdGhpcy5lcnJvciA9ICcnO1xyXG4gICAgdGhpcy50aWNrZXQgPSBudWxsO1xyXG4gICAgdGhpcy50aWNrZXRzLmdldFRpY2tldChyZWYpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh0aWNrZXQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHRpY2tldDtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRJbWFnZVByZXZpZXdzKHRpY2tldCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9IGBDb3VsZCBub3Qgb3BlbiAke3JlZn0uYDtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxufVxyXG4iXX0=