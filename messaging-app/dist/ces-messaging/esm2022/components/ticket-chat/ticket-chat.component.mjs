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
    subtaskTitle = '';
    memberEmail = '';
    statuses = ['Open', 'In Progress', 'Awaiting Feedback', 'Reopened', 'Closed'];
    previews = new Map();
    sub = new Subscription();
    stopLive = null;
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
        this.stopLive = this.tickets.connectLive((ref) => {
            if (ref === this.ticketRef)
                this.load(ref);
        });
    }
    ngOnDestroy() {
        this.stopLive?.();
        this.sub.unsubscribe();
    }
    get awaitingFeedback() {
        return (this.ticket?.ticket_status || '').toLowerCase() === 'awaiting feedback';
    }
    get members() {
        const raw = this.ticket?.user_information?.members;
        return Array.isArray(raw) ? raw : [];
    }
    changeStatus(next) {
        if (!this.ticket || !next || next === this.ticket.ticket_status)
            return;
        this.busy = true;
        this.error = '';
        this.tickets.setStatus(this.ticket.pk, next).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => {
                this.busy = false;
                this.error = err?.error?.detail || 'Could not change the status.';
            },
        });
    }
    addSubtask() {
        if (!this.ticket || !this.subtaskTitle.trim())
            return;
        this.busy = true;
        this.tickets.addSubtask(this.ticket.pk, this.subtaskTitle.trim()).subscribe({
            next: (updated) => { this.ticket = updated; this.subtaskTitle = ''; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that subtask.'; },
        });
    }
    toggleSubtask(item) {
        if (!this.ticket)
            return;
        this.busy = true;
        this.tickets.setSubtaskDone(this.ticket.pk, item.id, !item.done).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not update that subtask.'; },
        });
    }
    addMember() {
        if (!this.ticket || !this.memberEmail.trim())
            return;
        this.busy = true;
        this.tickets.addMember(this.ticket.pk, this.memberEmail.trim()).subscribe({
            next: (updated) => { this.ticket = updated; this.memberEmail = ''; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that person.'; },
        });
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

        <label class="section-title" for="ticket-status">Status</label>
        <select id="ticket-status" [ngModel]="ticket.ticket_status" (ngModelChange)="changeStatus($event)" [disabled]="busy">
          <option *ngFor="let status of statuses" [value]="status">{{ status }}</option>
        </select>
        <p class="hint" *ngIf="awaitingFeedback">
          Awaiting feedback is with the person who logged this. Tick the steps if you are happy, or send it back to support.
        </p>
        <div class="row-actions" *ngIf="awaitingFeedback">
          <button type="button" class="text-btn" (click)="changeStatus('In Progress')" [disabled]="busy">Send back to support</button>
          <button type="button" class="text-btn" (click)="changeStatus('Closed')" [disabled]="busy">Close ticket</button>
        </div>

        <div class="section-title">Subtasks</div>
        <label class="subtask" *ngFor="let item of ticket.subtasks">
          <input type="checkbox" [checked]="!!item.done" (change)="toggleSubtask(item)" [disabled]="busy" />
          <span [class.done]="item.done">{{ item.title }}</span>
        </label>
        <div class="composer-row">
          <input class="grow" [(ngModel)]="subtaskTitle" placeholder="Add a subtask" [disabled]="busy" />
          <button type="button" class="text-btn" (click)="addSubtask()" [disabled]="busy || !subtaskTitle.trim()">Add</button>
        </div>

        <div class="section-title">People</div>
        <p class="empty" *ngIf="!members.length">Only the logger and assignee can see this so far.</p>
        <p class="ticket-meta" *ngFor="let person of members">{{ person }}</p>
        <div class="composer-row">
          <input class="grow" [(ngModel)]="memberEmail" placeholder="Add someone by email" [disabled]="busy" />
          <button type="button" class="text-btn" (click)="addMember()" [disabled]="busy || !memberEmail.trim()">Add</button>
        </div>

        <div class="section-title">Conversation</div>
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
            placeholder="Message everyone on this ticket..."
            [disabled]="busy"
          ></textarea>
          <button type="button" class="send-btn" (click)="send()" [disabled]="busy || (!draft.trim() && !commentFiles.length)">
            <mat-icon>send</mat-icon>
          </button>
        </div>
        <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </div>
    </div>
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:8px 16px 16px}.ticket-comments,.comment p{margin:8px 0;white-space:pre-wrap;font-size:13px}.section-title{justify-content:space-between;margin-top:16px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.file-row{color:#e2e8f0;padding:4px 0}.comment{margin-top:10px;padding:8px 10px;border-radius:10px;background:#ffffff0f}.comment-image{display:block;max-width:100%;max-height:220px;margin-top:8px;border-radius:8px;cursor:pointer;object-fit:contain}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow{width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d}.row-actions,.subtask{display:flex;gap:8px;align-items:center;margin:6px 0}.subtask .done{text-decoration:line-through;opacity:.7}.composer-row textarea{flex:1;resize:none;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#ffffff0d;color:#fff;padding:8px 10px;font:inherit}.send-btn,.icon-btn{color:#fff}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:12px 0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "pipe", type: i3.DatePipe, name: "date" }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }] });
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

        <label class="section-title" for="ticket-status">Status</label>
        <select id="ticket-status" [ngModel]="ticket.ticket_status" (ngModelChange)="changeStatus($event)" [disabled]="busy">
          <option *ngFor="let status of statuses" [value]="status">{{ status }}</option>
        </select>
        <p class="hint" *ngIf="awaitingFeedback">
          Awaiting feedback is with the person who logged this. Tick the steps if you are happy, or send it back to support.
        </p>
        <div class="row-actions" *ngIf="awaitingFeedback">
          <button type="button" class="text-btn" (click)="changeStatus('In Progress')" [disabled]="busy">Send back to support</button>
          <button type="button" class="text-btn" (click)="changeStatus('Closed')" [disabled]="busy">Close ticket</button>
        </div>

        <div class="section-title">Subtasks</div>
        <label class="subtask" *ngFor="let item of ticket.subtasks">
          <input type="checkbox" [checked]="!!item.done" (change)="toggleSubtask(item)" [disabled]="busy" />
          <span [class.done]="item.done">{{ item.title }}</span>
        </label>
        <div class="composer-row">
          <input class="grow" [(ngModel)]="subtaskTitle" placeholder="Add a subtask" [disabled]="busy" />
          <button type="button" class="text-btn" (click)="addSubtask()" [disabled]="busy || !subtaskTitle.trim()">Add</button>
        </div>

        <div class="section-title">People</div>
        <p class="empty" *ngIf="!members.length">Only the logger and assignee can see this so far.</p>
        <p class="ticket-meta" *ngFor="let person of members">{{ person }}</p>
        <div class="composer-row">
          <input class="grow" [(ngModel)]="memberEmail" placeholder="Add someone by email" [disabled]="busy" />
          <button type="button" class="text-btn" (click)="addMember()" [disabled]="busy || !memberEmail.trim()">Add</button>
        </div>

        <div class="section-title">Conversation</div>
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
            placeholder="Message everyone on this ticket..."
            [disabled]="busy"
          ></textarea>
          <button type="button" class="send-btn" (click)="send()" [disabled]="busy || (!draft.trim() && !commentFiles.length)">
            <mat-icon>send</mat-icon>
          </button>
        </div>
        <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </div>
    </div>
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:8px 16px 16px}.ticket-comments,.comment p{margin:8px 0;white-space:pre-wrap;font-size:13px}.section-title{justify-content:space-between;margin-top:16px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.file-row{color:#e2e8f0;padding:4px 0}.comment{margin-top:10px;padding:8px 10px;border-radius:10px;background:#ffffff0f}.comment-image{display:block;max-width:100%;max-height:220px;margin-top:8px;border-radius:8px;cursor:pointer;object-fit:contain}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow{width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d}.row-actions,.subtask{display:flex;gap:8px;align-items:center;margin:6px 0}.subtask .done{text-decoration:line-through;opacity:.7}.composer-row textarea{flex:1;resize:none;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#ffffff0d;color:#fff;padding:8px 10px;font:inherit}.send-btn,.icon-btn{color:#fff}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:12px 0}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketLinkService }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWNoYXQuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vLi4vc3JjL2xpYi9jb21wb25lbnRzL3RpY2tldC1jaGF0L3RpY2tldC1jaGF0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFxQixNQUFNLGVBQWUsQ0FBQztBQUM3RCxPQUFPLEVBQUUsWUFBWSxFQUFFLE1BQU0saUJBQWlCLENBQUM7QUFDL0MsT0FBTyxFQUFFLFdBQVcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQzdDLE9BQU8sRUFBRSxhQUFhLEVBQUUsTUFBTSx3QkFBd0IsQ0FBQztBQUN2RCxPQUFPLEVBQUUsZUFBZSxFQUFFLE1BQU0sMEJBQTBCLENBQUM7QUFDM0QsT0FBTyxFQUFFLFlBQVksRUFBRSxTQUFTLEVBQUUsTUFBTSxNQUFNLENBQUM7Ozs7Ozs7O0FBSS9DOzs7R0FHRztBQTZMSCxNQUFNLE9BQU8sbUJBQW1CO0lBZ0JwQjtJQUNBO0lBaEJWLFNBQVMsR0FBRyxFQUFFLENBQUM7SUFDZixNQUFNLEdBQXdCLElBQUksQ0FBQztJQUNuQyxPQUFPLEdBQUcsS0FBSyxDQUFDO0lBQ2hCLElBQUksR0FBRyxLQUFLLENBQUM7SUFDYixLQUFLLEdBQUcsRUFBRSxDQUFDO0lBQ1gsS0FBSyxHQUFHLEVBQUUsQ0FBQztJQUNYLFlBQVksR0FBVyxFQUFFLENBQUM7SUFDMUIsWUFBWSxHQUFHLEVBQUUsQ0FBQztJQUNsQixXQUFXLEdBQUcsRUFBRSxDQUFDO0lBQ1IsUUFBUSxHQUFHLENBQUMsTUFBTSxFQUFFLGFBQWEsRUFBRSxtQkFBbUIsRUFBRSxVQUFVLEVBQUUsUUFBUSxDQUFDLENBQUM7SUFDL0UsUUFBUSxHQUFHLElBQUksR0FBRyxFQUFrQixDQUFDO0lBQ3JDLEdBQUcsR0FBRyxJQUFJLFlBQVksRUFBRSxDQUFDO0lBQ3pCLFFBQVEsR0FBd0IsSUFBSSxDQUFDO0lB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Ozs7Ozs7Ozs7Ozs7Ozs7O0dBMEhUIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBPbkRlc3Ryb3ksIE9uSW5pdCB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBNYXRCdXR0b25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9idXR0b24nO1xyXG5pbXBvcnQgeyBTdWJzY3JpcHRpb24sIHN3aXRjaE1hcCB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBNZXNzYWdpbmdTdG9yZVNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy9tZXNzYWdpbmctc3RvcmUuc2VydmljZSc7XHJcbmltcG9ydCB7IExpbmtlZFRpY2tldCwgVGlja2V0TGlua1NlcnZpY2UsIFRpY2tldFN1YnRhc2sgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbGluay5zZXJ2aWNlJztcclxuXHJcbi8qKlxyXG4gKiBUaWNrZXQgb3BlbmVkIGZyb20gdGhlIHdlYnZpZXcgY2hhdC4gVGhlIHNhbWUgcGVyc29uIGNhbiByZWFkIGl0LFxyXG4gKiBhZGQgYSBzZXJ2aWNlIGNvbW1lbnQgKHdpdGggZmlsZXMpLCBhbmQgYWRkIGZpbGVzIHRvIHRoZSB0aWNrZXQuXHJcbiAqL1xyXG5AQ29tcG9uZW50KHtcclxuICBzZWxlY3RvcjogJ2FwcC10aWNrZXQtY2hhdCcsXHJcbiAgc3RhbmRhbG9uZTogdHJ1ZSxcclxuICBpbXBvcnRzOiBbQ29tbW9uTW9kdWxlLCBGb3Jtc01vZHVsZSwgTWF0SWNvbk1vZHVsZSwgTWF0QnV0dG9uTW9kdWxlXSxcclxuICB0ZW1wbGF0ZTogYFxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1jaGF0XCI+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaGVhZGVyXCI+XHJcbiAgICAgICAgPGJ1dHRvbiBtYXQtaWNvbi1idXR0b24gdHlwZT1cImJ1dHRvblwiIChjbGljayk9XCJiYWNrKClcIiB0aXRsZT1cIkJhY2tcIj5cclxuICAgICAgICAgIDxtYXQtaWNvbj5hcnJvd19iYWNrPC9tYXQtaWNvbj5cclxuICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWhlYWRpbmdcIj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXJlZlwiPnt7IHRpY2tldFJlZiB8fCAnVGlja2V0JyB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXN0YXR1c1wiICpuZ0lmPVwidGlja2V0XCI+e3sgdGlja2V0LnRpY2tldF9zdGF0dXMgfX08L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1ib2R5XCIgKm5nSWY9XCJ0aWNrZXQ7IGVsc2UgdGlja2V0U3RhdGVcIj5cclxuICAgICAgICA8cCBjbGFzcz1cInRpY2tldC1tZXRhXCI+XHJcbiAgICAgICAgICB7eyB0aWNrZXQudHlwZSB9fTxuZy1jb250YWluZXIgKm5nSWY9XCJ0aWNrZXQudHlwZV9kZXRhaWwgJiYgdGlja2V0LnR5cGVfZGV0YWlsICE9PSAnTi9BJ1wiPiDigJQge3sgdGlja2V0LnR5cGVfZGV0YWlsIH19PC9uZy1jb250YWluZXI+XHJcbiAgICAgICAgICDCtyB7eyB0aWNrZXQuZGVwYXJ0bWVudCB9fSDCtyB7eyB0aWNrZXQucGxhdGZvcm0gfX1cclxuICAgICAgICA8L3A+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtY29tbWVudHNcIiAqbmdJZj1cInRpY2tldC5jb21tZW50c1wiPnt7IHRpY2tldC5jb21tZW50cyB9fTwvcD5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5cclxuICAgICAgICAgIDxzcGFuPkF0dGFjaG1lbnRzICh7eyB0aWNrZXQuYXR0YWNobWVudHM/Lmxlbmd0aCB8fCAwIH19KTwvc3Bhbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGV4dC1idG5cIiAoY2xpY2spPVwidGlja2V0RmlsZUlucHV0LmNsaWNrKClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPkFkZCBmaWxlczwvYnV0dG9uPlxyXG4gICAgICAgICAgPGlucHV0ICN0aWNrZXRGaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvblRpY2tldEZpbGVzKCRldmVudClcIiAvPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiZW1wdHlcIiAqbmdJZj1cIiF0aWNrZXQuYXR0YWNobWVudHM/Lmxlbmd0aFwiPk5vIGZpbGVzIG9uIHRoaXMgdGlja2V0IHlldC48L3A+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICBjbGFzcz1cImZpbGUtcm93XCJcclxuICAgICAgICAgICpuZ0Zvcj1cImxldCBmaWxlIG9mIHRpY2tldC5hdHRhY2htZW50c1wiXHJcbiAgICAgICAgICAoY2xpY2spPVwiZG93bmxvYWQoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiXHJcbiAgICAgICAgPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmF0dGFjaF9maWxlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIHt7IGZpbGUuZmlsZW5hbWUgfHwgJ0ZpbGUnIH19XHJcbiAgICAgICAgPC9idXR0b24+XHJcblxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIiBmb3I9XCJ0aWNrZXQtc3RhdHVzXCI+U3RhdHVzPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LXN0YXR1c1wiIFtuZ01vZGVsXT1cInRpY2tldC50aWNrZXRfc3RhdHVzXCIgKG5nTW9kZWxDaGFuZ2UpPVwiY2hhbmdlU3RhdHVzKCRldmVudClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgc3RhdHVzIG9mIHN0YXR1c2VzXCIgW3ZhbHVlXT1cInN0YXR1c1wiPnt7IHN0YXR1cyB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiaGludFwiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgQXdhaXRpbmcgZmVlZGJhY2sgaXMgd2l0aCB0aGUgcGVyc29uIHdobyBsb2dnZWQgdGhpcy4gVGljayB0aGUgc3RlcHMgaWYgeW91IGFyZSBoYXBweSwgb3Igc2VuZCBpdCBiYWNrIHRvIHN1cHBvcnQuXHJcbiAgICAgICAgPC9wPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJyb3ctYWN0aW9uc1wiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJjaGFuZ2VTdGF0dXMoJ0luIFByb2dyZXNzJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlNlbmQgYmFjayB0byBzdXBwb3J0PC9idXR0b24+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInRleHQtYnRuXCIgKGNsaWNrKT1cImNoYW5nZVN0YXR1cygnQ2xvc2VkJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPkNsb3NlIHRpY2tldDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwic2VjdGlvbi10aXRsZVwiPlN1YnRhc2tzPC9kaXY+XHJcbiAgICAgICAgPGxhYmVsIGNsYXNzPVwic3VidGFza1wiICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRpY2tldC5zdWJ0YXNrc1wiPlxyXG4gICAgICAgICAgPGlucHV0IHR5cGU9XCJjaGVja2JveFwiIFtjaGVja2VkXT1cIiEhaXRlbS5kb25lXCIgKGNoYW5nZSk9XCJ0b2dnbGVTdWJ0YXNrKGl0ZW0pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiAvPlxyXG4gICAgICAgICAgPHNwYW4gW2NsYXNzLmRvbmVdPVwiaXRlbS5kb25lXCI+e3sgaXRlbS50aXRsZSB9fTwvc3Bhbj5cclxuICAgICAgICA8L2xhYmVsPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJjb21wb3Nlci1yb3dcIj5cclxuICAgICAgICAgIDxpbnB1dCBjbGFzcz1cImdyb3dcIiBbKG5nTW9kZWwpXT1cInN1YnRhc2tUaXRsZVwiIHBsYWNlaG9sZGVyPVwiQWRkIGEgc3VidGFza1wiIFtkaXNhYmxlZF09XCJidXN5XCIgLz5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGV4dC1idG5cIiAoY2xpY2spPVwiYWRkU3VidGFzaygpXCIgW2Rpc2FibGVkXT1cImJ1c3kgfHwgIXN1YnRhc2tUaXRsZS50cmltKClcIj5BZGQ8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5QZW9wbGU8L2Rpdj5cclxuICAgICAgICA8cCBjbGFzcz1cImVtcHR5XCIgKm5nSWY9XCIhbWVtYmVycy5sZW5ndGhcIj5Pbmx5IHRoZSBsb2dnZXIgYW5kIGFzc2lnbmVlIGNhbiBzZWUgdGhpcyBzbyBmYXIuPC9wPlxyXG4gICAgICAgIDxwIGNsYXNzPVwidGlja2V0LW1ldGFcIiAqbmdGb3I9XCJsZXQgcGVyc29uIG9mIG1lbWJlcnNcIj57eyBwZXJzb24gfX08L3A+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImNvbXBvc2VyLXJvd1wiPlxyXG4gICAgICAgICAgPGlucHV0IGNsYXNzPVwiZ3Jvd1wiIFsobmdNb2RlbCldPVwibWVtYmVyRW1haWxcIiBwbGFjZWhvbGRlcj1cIkFkZCBzb21lb25lIGJ5IGVtYWlsXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiAvPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJhZGRNZW1iZXIoKVwiIFtkaXNhYmxlZF09XCJidXN5IHx8ICFtZW1iZXJFbWFpbC50cmltKClcIj5BZGQ8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5Db252ZXJzYXRpb248L2Rpdj5cclxuICAgICAgICA8cCBjbGFzcz1cImVtcHR5XCIgKm5nSWY9XCIhdGlja2V0LnNlcnZpY2VfY29tbWVudHM/Lmxlbmd0aFwiPk5vIGNvbW1lbnRzIHlldC48L3A+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImNvbW1lbnRcIiAqbmdGb3I9XCJsZXQgbXNnIG9mIHRpY2tldC5zZXJ2aWNlX2NvbW1lbnRzXCI+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29tbWVudC10b3BcIj5cclxuICAgICAgICAgICAgPHNwYW4+e3sgbXNnLnVzZXIgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDxzcGFuPnt7IG1zZy50aW1lc3RhbXAgfCBkYXRlOidzaG9ydCcgfX08L3NwYW4+XHJcbiAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgIDxwICpuZ0lmPVwibXNnLm1lc3NhZ2VcIj57eyBtc2cubWVzc2FnZSB9fTwvcD5cclxuICAgICAgICAgIDxuZy1jb250YWluZXIgKm5nRm9yPVwibGV0IGZpbGUgb2YgbXNnLmF0dGFjaG1lbnRzXCI+XHJcbiAgICAgICAgICAgIDxpbWdcclxuICAgICAgICAgICAgICAqbmdJZj1cImlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgJiYgcHJldmlldyhmaWxlLmZpbGVfaWQpIGFzIHNyY1wiXHJcbiAgICAgICAgICAgICAgW3NyY109XCJzcmNcIlxyXG4gICAgICAgICAgICAgIGNsYXNzPVwiY29tbWVudC1pbWFnZVwiXHJcbiAgICAgICAgICAgICAgW2FsdF09XCJmaWxlLmZpbGVuYW1lIHx8ICdJbWFnZSdcIlxyXG4gICAgICAgICAgICAgIChjbGljayk9XCJkb3dubG9hZChmaWxlLmZpbGVfaWQsIGZpbGUuZmlsZW5hbWUpXCJcclxuICAgICAgICAgICAgLz5cclxuICAgICAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgICAgIHR5cGU9XCJidXR0b25cIlxyXG4gICAgICAgICAgICAgIGNsYXNzPVwiZmlsZS1yb3dcIlxyXG4gICAgICAgICAgICAgIChjbGljayk9XCJkb3dubG9hZChmaWxlLmZpbGVfaWQsIGZpbGUuZmlsZW5hbWUpXCJcclxuICAgICAgICAgICAgPlxyXG4gICAgICAgICAgICAgIDxtYXQtaWNvbj57eyBpc0ltYWdlKGZpbGUuZmlsZW5hbWUpID8gJ2Rvd25sb2FkJyA6ICdhdHRhY2hfZmlsZScgfX08L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgIHt7IGZpbGUuZmlsZW5hbWUgfHwgJ0ZpbGUnIH19XHJcbiAgICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgPC9uZy1jb250YWluZXI+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPG5nLXRlbXBsYXRlICN0aWNrZXRTdGF0ZT5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiZW1wdHlcIj57eyBlcnJvciB8fCAobG9hZGluZyA/ICdMb2FkaW5nIHRpY2tldC4uLicgOiAnVGlja2V0IG5vdCBhdmFpbGFibGUuJykgfX08L2Rpdj5cclxuICAgICAgPC9uZy10ZW1wbGF0ZT5cclxuXHJcbiAgICAgIDxkaXYgY2xhc3M9XCJjb21wb3NlclwiICpuZ0lmPVwidGlja2V0XCI+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInBlbmRpbmdcIiAqbmdJZj1cImNvbW1lbnRGaWxlcy5sZW5ndGhcIj5cclxuICAgICAgICAgIDxzcGFuICpuZ0Zvcj1cImxldCBmaWxlIG9mIGNvbW1lbnRGaWxlczsgbGV0IGkgPSBpbmRleFwiPlxyXG4gICAgICAgICAgICB7eyBmaWxlLm5hbWUgfX1cclxuICAgICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgKGNsaWNrKT1cImNvbW1lbnRGaWxlcy5zcGxpY2UoaSwgMSlcIj7DlzwvYnV0dG9uPlxyXG4gICAgICAgICAgPC9zcGFuPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJjb21wb3Nlci1yb3dcIj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiAoY2xpY2spPVwiY29tbWVudEZpbGVJbnB1dC5jbGljaygpXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiB0aXRsZT1cIkF0dGFjaCBmaWxlc1wiPlxyXG4gICAgICAgICAgICA8bWF0LWljb24+YXR0YWNoX2ZpbGU8L21hdC1pY29uPlxyXG4gICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICA8aW5wdXQgI2NvbW1lbnRGaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvbkNvbW1lbnRGaWxlcygkZXZlbnQpXCIgLz5cclxuICAgICAgICAgIDx0ZXh0YXJlYVxyXG4gICAgICAgICAgICBbKG5nTW9kZWwpXT1cImRyYWZ0XCJcclxuICAgICAgICAgICAgcm93cz1cIjJcIlxyXG4gICAgICAgICAgICBwbGFjZWhvbGRlcj1cIk1lc3NhZ2UgZXZlcnlvbmUgb24gdGhpcyB0aWNrZXQuLi5cIlxyXG4gICAgICAgICAgICBbZGlzYWJsZWRdPVwiYnVzeVwiXHJcbiAgICAgICAgICA+PC90ZXh0YXJlYT5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwic2VuZC1idG5cIiAoY2xpY2spPVwic2VuZCgpXCIgW2Rpc2FibGVkXT1cImJ1c3kgfHwgKCFkcmFmdC50cmltKCkgJiYgIWNvbW1lbnRGaWxlcy5sZW5ndGgpXCI+XHJcbiAgICAgICAgICAgIDxtYXQtaWNvbj5zZW5kPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiZXJyb3JcIiAqbmdJZj1cImVycm9yICYmIHRpY2tldFwiPnt7IGVycm9yIH19PC9wPlxyXG4gICAgICA8L2Rpdj5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgOmhvc3QgeyBkaXNwbGF5OiBibG9jazsgaGVpZ2h0OiAxMDAlOyB9XHJcbiAgICAudGlja2V0LWNoYXQge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwNDEzMjI7XHJcbiAgICAgIGNvbG9yOiAjZjhmYWZjO1xyXG4gICAgfVxyXG4gICAgLnRpY2tldC1oZWFkZXIsIC5jb21wb3Nlci1yb3csIC5jb21tZW50LXRvcCwgLnNlY3Rpb24tdGl0bGUsIC5maWxlLXJvdyB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGdhcDogOHB4O1xyXG4gICAgfVxyXG4gICAgLnRpY2tldC1oZWFkZXIgeyBwYWRkaW5nOiA4cHggOHB4IDA7IH1cclxuICAgIC50aWNrZXQtaGVhZGluZyB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IG1pbi13aWR0aDogMDsgfVxyXG4gICAgLnRpY2tldC1yZWYgeyBmb250LXdlaWdodDogNzAwOyB9XHJcbiAgICAudGlja2V0LXN0YXR1cywgLnRpY2tldC1tZXRhLCAuZW1wdHksIC5jb21tZW50LXRvcCBzcGFuOmxhc3QtY2hpbGQgeyBjb2xvcjogcmdiYSgyNTUsMjU1LDI1NSwwLjYpOyBmb250LXNpemU6IDEycHg7IH1cclxuICAgIC50aWNrZXQtYm9keSB7IGZsZXg6IDE7IG92ZXJmbG93OiBhdXRvOyBwYWRkaW5nOiA4cHggMTZweCAxNnB4OyB9XHJcbiAgICAudGlja2V0LWNvbW1lbnRzLCAuY29tbWVudCBwIHsgbWFyZ2luOiA4cHggMDsgd2hpdGUtc3BhY2U6IHByZS13cmFwOyBmb250LXNpemU6IDEzcHg7IH1cclxuICAgIC5zZWN0aW9uLXRpdGxlIHsganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOyBtYXJnaW4tdG9wOiAxNnB4OyBmb250LXNpemU6IDEycHg7IGZvbnQtd2VpZ2h0OiA3MDA7IHRleHQtdHJhbnNmb3JtOiB1cHBlcmNhc2U7IGxldHRlci1zcGFjaW5nOiAwLjA0ZW07IH1cclxuICAgIC50ZXh0LWJ0biwgLmZpbGUtcm93LCAuaWNvbi1idG4sIC5zZW5kLWJ0biwgLnBlbmRpbmcgYnV0dG9uIHtcclxuICAgICAgYm9yZGVyOiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDtcclxuICAgICAgY29sb3I6ICM3ZGQzZmM7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuICAgIC5maWxlLXJvdyB7IGNvbG9yOiAjZTJlOGYwOyBwYWRkaW5nOiA0cHggMDsgfVxyXG4gICAgLmNvbW1lbnQgeyBtYXJnaW4tdG9wOiAxMHB4OyBwYWRkaW5nOiA4cHggMTBweDsgYm9yZGVyLXJhZGl1czogMTBweDsgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjA2KTsgfVxyXG4gICAgLmNvbW1lbnQtaW1hZ2UgeyBkaXNwbGF5OiBibG9jazsgbWF4LXdpZHRoOiAxMDAlOyBtYXgtaGVpZ2h0OiAyMjBweDsgbWFyZ2luLXRvcDogOHB4OyBib3JkZXItcmFkaXVzOiA4cHg7IGN1cnNvcjogcG9pbnRlcjsgb2JqZWN0LWZpdDogY29udGFpbjsgfVxyXG4gICAgLmNvbXBvc2VyIHsgYm9yZGVyLXRvcDogMXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xMik7IHBhZGRpbmc6IDEwcHggMTJweCAxNHB4OyB9XHJcbiAgICBzZWxlY3QsIC5ncm93IHtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDhweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsMjU1LDI1NSwwLjE4KTtcclxuICAgICAgYmFja2dyb3VuZDogIzBkMjU0MDtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgfVxyXG4gICAgc2VsZWN0IG9wdGlvbiB7IGNvbG9yOiAjZmZmOyBiYWNrZ3JvdW5kOiAjMGQyNTQwOyB9XHJcbiAgICAuaGludCB7IGZvbnQtc2l6ZTogMTJweDsgY29sb3I6ICNmY2QzNGQ7IH1cclxuICAgIC5yb3ctYWN0aW9ucywgLnN1YnRhc2sgeyBkaXNwbGF5OiBmbGV4OyBnYXA6IDhweDsgYWxpZ24taXRlbXM6IGNlbnRlcjsgbWFyZ2luOiA2cHggMDsgfVxyXG4gICAgLnN1YnRhc2sgLmRvbmUgeyB0ZXh0LWRlY29yYXRpb246IGxpbmUtdGhyb3VnaDsgb3BhY2l0eTogMC43OyB9XHJcbiAgICAuY29tcG9zZXItcm93IHRleHRhcmVhIHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgcmVzaXplOiBub25lO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAxMHB4O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMTUpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDUpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgcGFkZGluZzogOHB4IDEwcHg7XHJcbiAgICAgIGZvbnQ6IGluaGVyaXQ7XHJcbiAgICB9XHJcbiAgICAuc2VuZC1idG4sIC5pY29uLWJ0biB7IGNvbG9yOiAjZmZmOyB9XHJcbiAgICAucGVuZGluZyB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtd3JhcDogd3JhcDsgZ2FwOiA2cHg7IG1hcmdpbi1ib3R0b206IDhweDsgZm9udC1zaXplOiAxMnB4OyB9XHJcbiAgICAucGVuZGluZyBzcGFuIHsgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjA4KTsgYm9yZGVyLXJhZGl1czogOTk5cHg7IHBhZGRpbmc6IDNweCA4cHg7IH1cclxuICAgIC5lcnJvciB7IGNvbG9yOiAjZmNhNWE1OyBmb250LXNpemU6IDEycHg7IG1hcmdpbjogOHB4IDAgMDsgfVxyXG4gICAgLmVtcHR5IHsgcGFkZGluZzogMTJweCAwOyB9XHJcbiAgYF0sXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRDaGF0Q29tcG9uZW50IGltcGxlbWVudHMgT25Jbml0LCBPbkRlc3Ryb3kge1xyXG4gIHRpY2tldFJlZiA9ICcnO1xyXG4gIHRpY2tldDogTGlua2VkVGlja2V0IHwgbnVsbCA9IG51bGw7XHJcbiAgbG9hZGluZyA9IGZhbHNlO1xyXG4gIGJ1c3kgPSBmYWxzZTtcclxuICBlcnJvciA9ICcnO1xyXG4gIGRyYWZ0ID0gJyc7XHJcbiAgY29tbWVudEZpbGVzOiBGaWxlW10gPSBbXTtcclxuICBzdWJ0YXNrVGl0bGUgPSAnJztcclxuICBtZW1iZXJFbWFpbCA9ICcnO1xyXG4gIHJlYWRvbmx5IHN0YXR1c2VzID0gWydPcGVuJywgJ0luIFByb2dyZXNzJywgJ0F3YWl0aW5nIEZlZWRiYWNrJywgJ1Jlb3BlbmVkJywgJ0Nsb3NlZCddO1xyXG4gIHByaXZhdGUgcHJldmlld3MgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xyXG4gIHByaXZhdGUgc3ViID0gbmV3IFN1YnNjcmlwdGlvbigpO1xyXG4gIHByaXZhdGUgc3RvcExpdmU6ICgoKSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xyXG5cclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgc3RvcmU6IE1lc3NhZ2luZ1N0b3JlU2VydmljZSxcclxuICAgIHByaXZhdGUgdGlja2V0czogVGlja2V0TGlua1NlcnZpY2UsXHJcbiAgKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3ViLmFkZCh0aGlzLnN0b3JlLmFjdGl2ZVRpY2tldFJlZi5zdWJzY3JpYmUoKHJlZikgPT4ge1xyXG4gICAgICBpZiAoIXJlZiB8fCByZWYgPT09IHRoaXMudGlja2V0UmVmICYmIHRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICAgIHRoaXMudGlja2V0UmVmID0gcmVmO1xyXG4gICAgICB0aGlzLmxvYWQocmVmKTtcclxuICAgIH0pKTtcclxuICAgIHRoaXMuc3RvcExpdmUgPSB0aGlzLnRpY2tldHMuY29ubmVjdExpdmUoKHJlZikgPT4ge1xyXG4gICAgICBpZiAocmVmID09PSB0aGlzLnRpY2tldFJlZikgdGhpcy5sb2FkKHJlZik7XHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIG5nT25EZXN0cm95KCk6IHZvaWQge1xyXG4gICAgdGhpcy5zdG9wTGl2ZT8uKCk7XHJcbiAgICB0aGlzLnN1Yi51bnN1YnNjcmliZSgpO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGF3YWl0aW5nRmVlZGJhY2soKTogYm9vbGVhbiB7XHJcbiAgICByZXR1cm4gKHRoaXMudGlja2V0Py50aWNrZXRfc3RhdHVzIHx8ICcnKS50b0xvd2VyQ2FzZSgpID09PSAnYXdhaXRpbmcgZmVlZGJhY2snO1xyXG4gIH1cclxuXHJcbiAgZ2V0IG1lbWJlcnMoKTogc3RyaW5nW10ge1xyXG4gICAgY29uc3QgcmF3ID0gdGhpcy50aWNrZXQ/LnVzZXJfaW5mb3JtYXRpb24/Lm1lbWJlcnM7XHJcbiAgICByZXR1cm4gQXJyYXkuaXNBcnJheShyYXcpID8gcmF3IDogW107XHJcbiAgfVxyXG5cclxuICBjaGFuZ2VTdGF0dXMobmV4dDogc3RyaW5nKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICFuZXh0IHx8IG5leHQgPT09IHRoaXMudGlja2V0LnRpY2tldF9zdGF0dXMpIHJldHVybjtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMuc2V0U3RhdHVzKHRoaXMudGlja2V0LnBrLCBuZXh0KS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4ge1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSBlcnI/LmVycm9yPy5kZXRhaWwgfHwgJ0NvdWxkIG5vdCBjaGFuZ2UgdGhlIHN0YXR1cy4nO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBhZGRTdWJ0YXNrKCk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhdGhpcy5zdWJ0YXNrVGl0bGUudHJpbSgpKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLmFkZFN1YnRhc2sodGhpcy50aWNrZXQucGssIHRoaXMuc3VidGFza1RpdGxlLnRyaW0oKSkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHsgdGhpcy50aWNrZXQgPSB1cGRhdGVkOyB0aGlzLnN1YnRhc2tUaXRsZSA9ICcnOyB0aGlzLmJ1c3kgPSBmYWxzZTsgfSxcclxuICAgICAgZXJyb3I6IChlcnIpID0+IHsgdGhpcy5idXN5ID0gZmFsc2U7IHRoaXMuZXJyb3IgPSBlcnI/LmVycm9yPy5kZXRhaWwgfHwgJ0NvdWxkIG5vdCBhZGQgdGhhdCBzdWJ0YXNrLic7IH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIHRvZ2dsZVN1YnRhc2soaXRlbTogVGlja2V0U3VidGFzayk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMudGlja2V0cy5zZXRTdWJ0YXNrRG9uZSh0aGlzLnRpY2tldC5waywgaXRlbS5pZCwgIWl0ZW0uZG9uZSkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHsgdGhpcy50aWNrZXQgPSB1cGRhdGVkOyB0aGlzLmJ1c3kgPSBmYWxzZTsgfSxcclxuICAgICAgZXJyb3I6IChlcnIpID0+IHsgdGhpcy5idXN5ID0gZmFsc2U7IHRoaXMuZXJyb3IgPSBlcnI/LmVycm9yPy5kZXRhaWwgfHwgJ0NvdWxkIG5vdCB1cGRhdGUgdGhhdCBzdWJ0YXNrLic7IH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGFkZE1lbWJlcigpOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIXRoaXMubWVtYmVyRW1haWwudHJpbSgpKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLmFkZE1lbWJlcih0aGlzLnRpY2tldC5waywgdGhpcy5tZW1iZXJFbWFpbC50cmltKCkpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5tZW1iZXJFbWFpbCA9ICcnOyB0aGlzLmJ1c3kgPSBmYWxzZTsgfSxcclxuICAgICAgZXJyb3I6IChlcnIpID0+IHsgdGhpcy5idXN5ID0gZmFsc2U7IHRoaXMuZXJyb3IgPSBlcnI/LmVycm9yPy5kZXRhaWwgfHwgJ0NvdWxkIG5vdCBhZGQgdGhhdCBwZXJzb24uJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgYmFjaygpOiB2b2lkIHtcclxuICAgIHRoaXMuc3RvcmUuY2xvc2VUaWNrZXQoKTtcclxuICB9XHJcblxyXG4gIG9uQ29tbWVudEZpbGVzKGV2ZW50OiBFdmVudCk6IHZvaWQge1xyXG4gICAgY29uc3QgaW5wdXQgPSBldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudDtcclxuICAgIGlmICghaW5wdXQuZmlsZXM/Lmxlbmd0aCkgcmV0dXJuO1xyXG4gICAgdGhpcy5jb21tZW50RmlsZXMgPSBbLi4udGhpcy5jb21tZW50RmlsZXMsIC4uLkFycmF5LmZyb20oaW5wdXQuZmlsZXMpXTtcclxuICAgIGlucHV0LnZhbHVlID0gJyc7XHJcbiAgfVxyXG5cclxuICBvblRpY2tldEZpbGVzKGV2ZW50OiBFdmVudCk6IHZvaWQge1xyXG4gICAgY29uc3QgaW5wdXQgPSBldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudDtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIWlucHV0LmZpbGVzPy5sZW5ndGgpIHJldHVybjtcclxuICAgIGNvbnN0IGZpbGVzID0gQXJyYXkuZnJvbShpbnB1dC5maWxlcyk7XHJcbiAgICBpbnB1dC52YWx1ZSA9ICcnO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy51cGxvYWRGaWxlcyhmaWxlcykucGlwZShcclxuICAgICAgc3dpdGNoTWFwKCh1cGxvYWRlZCkgPT4gdGhpcy50aWNrZXRzLmFkZEF0dGFjaG1lbnRzKHRoaXMudGlja2V0IS5waywgdXBsb2FkZWQpKSxcclxuICAgICkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkSW1hZ2VQcmV2aWV3cyh1cGRhdGVkKTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6ICgpID0+IHtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gJ0NvdWxkIG5vdCBhZGQgdGhvc2UgZmlsZXMgdG8gdGhlIHRpY2tldC4nO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBzZW5kKCk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCB0aGlzLmJ1c3kpIHJldHVybjtcclxuICAgIGNvbnN0IHRleHQgPSB0aGlzLmRyYWZ0LnRyaW0oKTtcclxuICAgIGlmICghdGV4dCAmJiB0aGlzLmNvbW1lbnRGaWxlcy5sZW5ndGggPT09IDApIHJldHVybjtcclxuICAgIGNvbnN0IGZpbGVzID0gWy4uLnRoaXMuY29tbWVudEZpbGVzXTtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMudXBsb2FkRmlsZXMoZmlsZXMpLnBpcGUoXHJcbiAgICAgIHN3aXRjaE1hcCgodXBsb2FkZWQpID0+IHRoaXMudGlja2V0cy5hZGRDb21tZW50KHRoaXMudGlja2V0IS5waywgdGV4dCwgdXBsb2FkZWQpKSxcclxuICAgICkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7XHJcbiAgICAgICAgdGhpcy5kcmFmdCA9ICcnO1xyXG4gICAgICAgIHRoaXMuY29tbWVudEZpbGVzID0gW107XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkSW1hZ2VQcmV2aWV3cyh1cGRhdGVkKTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6ICgpID0+IHtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gJ0NvdWxkIG5vdCBwb3N0IHRoYXQgY29tbWVudC4nO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBpc0ltYWdlKGZpbGVuYW1lPzogc3RyaW5nKTogYm9vbGVhbiB7XHJcbiAgICByZXR1cm4gISFmaWxlbmFtZSAmJiAvXFwuKHBuZ3xqcGU/Z3xnaWZ8Ym1wfHdlYnB8c3ZnfGljb3x0aWZmKSQvaS50ZXN0KGZpbGVuYW1lKTtcclxuICB9XHJcblxyXG4gIHByZXZpZXcoZmlsZUlkOiBzdHJpbmcpOiBzdHJpbmcgfCBudWxsIHtcclxuICAgIHJldHVybiB0aGlzLnByZXZpZXdzLmdldChmaWxlSWQpIHx8IG51bGw7XHJcbiAgfVxyXG5cclxuICBkb3dubG9hZChmaWxlSWQ6IHN0cmluZywgZmlsZW5hbWU/OiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIHRoaXMudGlja2V0cy5kb3dubG9hZEZpbGUoZmlsZUlkLCBmaWxlbmFtZSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWRJbWFnZVByZXZpZXdzKHRpY2tldDogTGlua2VkVGlja2V0KTogdm9pZCB7XHJcbiAgICBjb25zdCBmaWxlcyA9IFtcclxuICAgICAgLi4uKHRpY2tldC5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICAgIC4uLih0aWNrZXQuc2VydmljZV9jb21tZW50cyB8fCBbXSkuZmxhdE1hcCgobWVzc2FnZSkgPT4gbWVzc2FnZS5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICBdO1xyXG4gICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XHJcbiAgICAgIGlmICghZmlsZS5maWxlX2lkIHx8ICF0aGlzLmlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgfHwgdGhpcy5wcmV2aWV3cy5oYXMoZmlsZS5maWxlX2lkKSkgY29udGludWU7XHJcbiAgICAgIHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgJycpO1xyXG4gICAgICB0aGlzLnRpY2tldHMuZmlsZURhdGFVcmwoZmlsZS5maWxlX2lkKS5zdWJzY3JpYmUoe1xyXG4gICAgICAgIG5leHQ6ICh1cmwpID0+IHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgdXJsKSxcclxuICAgICAgICBlcnJvcjogKCkgPT4gdGhpcy5wcmV2aWV3cy5kZWxldGUoZmlsZS5maWxlX2lkKSxcclxuICAgICAgfSk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWQocmVmOiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIHRoaXMubG9hZGluZyA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldCA9IG51bGw7XHJcbiAgICB0aGlzLnRpY2tldHMuZ2V0VGlja2V0KHJlZikuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHRpY2tldCkgPT4ge1xyXG4gICAgICAgIHRoaXMudGlja2V0ID0gdGlja2V0O1xyXG4gICAgICAgIHRoaXMubG9hZGluZyA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModGlja2V0KTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6ICgpID0+IHtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gYENvdWxkIG5vdCBvcGVuICR7cmVmfS5gO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG59XHJcbiJdfQ==