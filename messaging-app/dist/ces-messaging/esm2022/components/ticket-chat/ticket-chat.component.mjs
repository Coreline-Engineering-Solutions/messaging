import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import { MessageInputComponent } from '../message-input/message-input.component';
import { getContactDisplayName } from '../../models/messaging.models';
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
    lightboxOpen = new EventEmitter();
    ticketRef = '';
    ticket = null;
    loading = false;
    busy = false;
    error = '';
    draft = '';
    commentFiles = [];
    subtaskTitle = '';
    peopleQuery = '';
    contacts = [];
    viewerUrl = '';
    viewerName = '';
    viewerId = '';
    pane = 'details';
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
                this.load(ref, true);
        });
        this.sub.add(this.store.visibleContacts.subscribe((rows) => {
            this.contacts = rows || [];
        }));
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
    get contactMatches() {
        const query = this.peopleQuery.trim().toLowerCase();
        if (query.length < 1)
            return [];
        const taken = new Set(this.members.map((email) => email.toLowerCase()));
        return this.contacts.filter((contact) => {
            const email = (contact.email || '').toLowerCase();
            if (!email || taken.has(email))
                return false;
            const label = this.contactLabel(contact).toLowerCase();
            return label.includes(query) || email.includes(query);
        }).slice(0, 6);
    }
    contactLabel(contact) {
        return getContactDisplayName(contact);
    }
    addContact(contact) {
        if (!contact.email)
            return;
        this.peopleQuery = '';
        this.addMember(contact.email);
    }
    addMember(email) {
        if (!this.ticket || !email.trim())
            return;
        this.busy = true;
        this.tickets.addMember(this.ticket.pk, email.trim()).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that person.'; },
        });
    }
    removeMember(email) {
        if (!this.ticket)
            return;
        this.busy = true;
        this.tickets.removeMember(this.ticket.pk, email).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that person.'; },
        });
    }
    growComposer(event) {
        const area = event.target;
        area.style.height = 'auto';
        area.style.height = Math.min(area.scrollHeight, 140) + 'px';
    }
    viewFile(fileId, filename) {
        const open = (url) => {
            if (!url)
                return;
            this.viewerUrl = url;
            this.lightboxOpen.emit(url);
        };
        const ready = this.preview(fileId);
        if (ready) {
            open(ready);
            return;
        }
        this.tickets.fileDataUrl(fileId).subscribe({
            next: (url) => {
                this.previews.set(fileId, url);
                open(url);
            },
            error: () => {
                this.error = 'Could not open that image.';
            },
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
    initials(user) {
        const parts = (user || '?').split(/[\s.@]+/).filter(Boolean);
        return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
    }
    relativeTime(value) {
        const then = new Date(value).getTime();
        if (!Number.isFinite(then))
            return '';
        const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
        if (mins < 1)
            return 'now';
        if (mins < 60)
            return `${mins}m ago`;
        const hours = Math.round(mins / 60);
        if (hours < 24)
            return `${hours}h ago`;
        const days = Math.round(hours / 24);
        return `${days}d ago`;
    }
    canRemoveSubtask(item) {
        const mine = (this.tickets.actor || '').trim().toLowerCase();
        return !!mine && mine === (item.added_by || '').trim().toLowerCase();
    }
    removeSubtask(item) {
        if (!this.ticket || !this.canRemoveSubtask(item))
            return;
        this.busy = true;
        this.tickets.removeSubtask(this.ticket.pk, item.id).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that subtask.'; },
        });
    }
    bubbleColor(user) {
        const colors = ['#0d2540', '#1d4e3a', '#4a2c4a', '#3d3a1f', '#1e3a5f', '#3a2a1a', '#243044', '#12343b'];
        let hash = 0;
        for (const ch of user || '?')
            hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
        return colors[hash % colors.length];
    }
    onText(payload) {
        this.postMessage(payload.text, []);
    }
    onFiles(payload) {
        this.postMessage(payload.text, payload.files);
    }
    postMessage(text, files) {
        if (!this.ticket || this.busy)
            return;
        const body = (text || '').trim();
        if (!body && files.length === 0)
            return;
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addComment(this.ticket.pk, body, uploaded))).subscribe({
            next: (updated) => {
                this.ticket = updated;
                this.busy = false;
                this.loadImagePreviews(updated);
            },
            error: () => {
                this.busy = false;
                this.error = 'Could not post that message.';
            },
        });
    }
    isImage(filename) {
        return !!filename && /\.(png|jpe?g|gif|bmp|webp|svg|ico|tiff?)$/i.test(filename);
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
    load(ref, silent = false) {
        if (!silent) {
            this.loading = true;
            this.error = '';
            this.ticket = null;
        }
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
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketChatComponent, isStandalone: true, selector: "app-ticket-chat", outputs: { lightboxOpen: "lightboxOpen" }, ngImport: i0, template: `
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

      <ng-container *ngIf="ticket; else ticketState">
      <div class="ticket-tabs">
        <button type="button" [class.active]="pane === 'details'" (click)="pane = 'details'">Details</button>
        <button type="button" [class.active]="pane === 'chat'" (click)="pane = 'chat'">Chat</button>
      </div>

      <div class="ticket-body" *ngIf="pane === 'details'">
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
        <div class="attach-grid" *ngIf="ticket.attachments?.length">
          <div class="media-wrapper" *ngFor="let file of ticket.attachments">
            <img *ngIf="isImage(file.filename) && preview(file.file_id) as src" [src]="src" class="media-img" [alt]="file.filename || 'Image'" (click)="viewFile(file.file_id, file.filename)" />
            <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
              <mat-icon>attach_file</mat-icon>
              <span>{{ file.filename || 'File' }}</span>
            </div>
            <div class="attachment-actions">
              <button type="button" *ngIf="isImage(file.filename)" title="Open image" (click)="viewFile(file.file_id, file.filename)"><mat-icon>open_in_full</mat-icon></button>
              <button type="button" title="Download" (click)="download(file.file_id, file.filename)"><mat-icon>download</mat-icon></button>
            </div>
          </div>
        </div>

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
          <button type="button" class="icon-btn" *ngIf="canRemoveSubtask(item)" title="Remove" (click)="removeSubtask(item)" [disabled]="busy">
            <mat-icon>close</mat-icon>
          </button>
        </label>
        <div class="subtask-add">
          <input class="grow" [(ngModel)]="subtaskTitle" placeholder="Add a subtask" [disabled]="busy" />
          <button type="button" class="send-btn" (click)="addSubtask()" [disabled]="busy || !subtaskTitle.trim()" title="Add subtask">
            <mat-icon>send</mat-icon>
          </button>
        </div>

        <div class="section-title">People</div>
        <div class="person" *ngIf="ticket.user_requested">
          <span>{{ ticket.user_requested }}</span>
          <span class="role">Logged it</span>
        </div>
        <div class="person" *ngIf="ticket.person_responsible">
          <span>{{ ticket.person_responsible }}</span>
          <span class="role">Assignee</span>
        </div>
        <div class="person" *ngFor="let person of members">
          <span>{{ person }}</span>
          <button type="button" class="icon-btn" title="Remove" (click)="removeMember(person)" [disabled]="busy">
            <mat-icon>close</mat-icon>
          </button>
        </div>
        <div class="people-search">
          <input class="grow" [(ngModel)]="peopleQuery" placeholder="Search contacts to add" [disabled]="busy" />
          <button type="button" class="contact-hit" *ngFor="let contact of contactMatches" (click)="addContact(contact)">
            {{ contact.email }}
          </button>
        </div>
      </div>

      <div class="chat-pane" *ngIf="pane === 'chat'">
        <p class="empty" *ngIf="!ticket.service_comments?.length">No messages yet.</p>
        <div class="chat-row" *ngFor="let msg of ticket.service_comments">
          <div class="avatar" [style.background]="bubbleColor(msg.user)">{{ initials(msg.user) }}</div>
          <div class="chat-card">
            <div class="chat-top">
              <span class="chat-name">{{ msg.user }}</span>
              <span class="chat-time">{{ relativeTime(msg.timestamp) }}</span>
            </div>
            <div class="chat-bubble" [style.background]="bubbleColor(msg.user)">
              <p *ngIf="msg.message">{{ msg.message }}</p>
              <div class="media-wrapper" *ngFor="let file of msg.attachments">
                <img
                  *ngIf="isImage(file.filename) && preview(file.file_id) as src"
                  [src]="src"
                  class="media-img"
                  [alt]="file.filename || 'Image'"
                  (click)="viewFile(file.file_id, file.filename)"
                />
                <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
                  <mat-icon>attach_file</mat-icon>
                  <span>{{ file.filename || 'File' }}</span>
                </div>
                <div class="attachment-actions">
                  <button type="button" *ngIf="isImage(file.filename)" title="Open image" (click)="viewFile(file.file_id, file.filename)">
                    <mat-icon>open_in_full</mat-icon>
                  </button>
                  <button type="button" title="Download" (click)="download(file.file_id, file.filename)">
                    <mat-icon>download</mat-icon>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <app-message-input
        *ngIf="ticket && pane === 'chat'"
        (messageSent)="onText($event)"
        (messageWithFiles)="onFiles($event)"
      ></app-message-input>
      <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </ng-container>
      <ng-template #ticketState>
        <div class="empty">{{ error || (loading ? 'Loading ticket...' : 'Ticket not available.') }}</div>
      </ng-template>
      <div class="viewer" *ngIf="viewerUrl" (click)="viewerUrl = ''">
        <img [src]="viewerUrl" [alt]="viewerName" (click)="$event.stopPropagation()" />
        <div class="viewer-actions" (click)="$event.stopPropagation()">
          <button type="button" class="icon-btn" title="Download" (click)="download(viewerId, viewerName)"><mat-icon>download</mat-icon></button>
          <button type="button" class="icon-btn" title="Close" (click)="viewerUrl = ''"><mat-icon>close</mat-icon></button>
        </div>
      </div>
    </div>
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-card{flex:1;min-width:0}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.chat-bubble{border-radius:16px;padding:10px 12px;max-width:100%;min-width:0}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{display:flex;align-items:center;gap:6px}.subtask-add .grow{flex:1}.media-wrapper{position:relative;width:96px;height:72px;margin-top:6px;border-radius:8px;overflow:hidden;background:#00000040}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block;background:#0b1c30}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "component", type: MessageInputComponent, selector: "app-message-input", inputs: ["conversationId", "replyTo", "enableMentions", "mentionOptions"], outputs: ["messageSent", "messageWithFiles", "replyCancelled"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-chat', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MessageInputComponent], template: `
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

      <ng-container *ngIf="ticket; else ticketState">
      <div class="ticket-tabs">
        <button type="button" [class.active]="pane === 'details'" (click)="pane = 'details'">Details</button>
        <button type="button" [class.active]="pane === 'chat'" (click)="pane = 'chat'">Chat</button>
      </div>

      <div class="ticket-body" *ngIf="pane === 'details'">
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
        <div class="attach-grid" *ngIf="ticket.attachments?.length">
          <div class="media-wrapper" *ngFor="let file of ticket.attachments">
            <img *ngIf="isImage(file.filename) && preview(file.file_id) as src" [src]="src" class="media-img" [alt]="file.filename || 'Image'" (click)="viewFile(file.file_id, file.filename)" />
            <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
              <mat-icon>attach_file</mat-icon>
              <span>{{ file.filename || 'File' }}</span>
            </div>
            <div class="attachment-actions">
              <button type="button" *ngIf="isImage(file.filename)" title="Open image" (click)="viewFile(file.file_id, file.filename)"><mat-icon>open_in_full</mat-icon></button>
              <button type="button" title="Download" (click)="download(file.file_id, file.filename)"><mat-icon>download</mat-icon></button>
            </div>
          </div>
        </div>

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
          <button type="button" class="icon-btn" *ngIf="canRemoveSubtask(item)" title="Remove" (click)="removeSubtask(item)" [disabled]="busy">
            <mat-icon>close</mat-icon>
          </button>
        </label>
        <div class="subtask-add">
          <input class="grow" [(ngModel)]="subtaskTitle" placeholder="Add a subtask" [disabled]="busy" />
          <button type="button" class="send-btn" (click)="addSubtask()" [disabled]="busy || !subtaskTitle.trim()" title="Add subtask">
            <mat-icon>send</mat-icon>
          </button>
        </div>

        <div class="section-title">People</div>
        <div class="person" *ngIf="ticket.user_requested">
          <span>{{ ticket.user_requested }}</span>
          <span class="role">Logged it</span>
        </div>
        <div class="person" *ngIf="ticket.person_responsible">
          <span>{{ ticket.person_responsible }}</span>
          <span class="role">Assignee</span>
        </div>
        <div class="person" *ngFor="let person of members">
          <span>{{ person }}</span>
          <button type="button" class="icon-btn" title="Remove" (click)="removeMember(person)" [disabled]="busy">
            <mat-icon>close</mat-icon>
          </button>
        </div>
        <div class="people-search">
          <input class="grow" [(ngModel)]="peopleQuery" placeholder="Search contacts to add" [disabled]="busy" />
          <button type="button" class="contact-hit" *ngFor="let contact of contactMatches" (click)="addContact(contact)">
            {{ contact.email }}
          </button>
        </div>
      </div>

      <div class="chat-pane" *ngIf="pane === 'chat'">
        <p class="empty" *ngIf="!ticket.service_comments?.length">No messages yet.</p>
        <div class="chat-row" *ngFor="let msg of ticket.service_comments">
          <div class="avatar" [style.background]="bubbleColor(msg.user)">{{ initials(msg.user) }}</div>
          <div class="chat-card">
            <div class="chat-top">
              <span class="chat-name">{{ msg.user }}</span>
              <span class="chat-time">{{ relativeTime(msg.timestamp) }}</span>
            </div>
            <div class="chat-bubble" [style.background]="bubbleColor(msg.user)">
              <p *ngIf="msg.message">{{ msg.message }}</p>
              <div class="media-wrapper" *ngFor="let file of msg.attachments">
                <img
                  *ngIf="isImage(file.filename) && preview(file.file_id) as src"
                  [src]="src"
                  class="media-img"
                  [alt]="file.filename || 'Image'"
                  (click)="viewFile(file.file_id, file.filename)"
                />
                <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
                  <mat-icon>attach_file</mat-icon>
                  <span>{{ file.filename || 'File' }}</span>
                </div>
                <div class="attachment-actions">
                  <button type="button" *ngIf="isImage(file.filename)" title="Open image" (click)="viewFile(file.file_id, file.filename)">
                    <mat-icon>open_in_full</mat-icon>
                  </button>
                  <button type="button" title="Download" (click)="download(file.file_id, file.filename)">
                    <mat-icon>download</mat-icon>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <app-message-input
        *ngIf="ticket && pane === 'chat'"
        (messageSent)="onText($event)"
        (messageWithFiles)="onFiles($event)"
      ></app-message-input>
      <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </ng-container>
      <ng-template #ticketState>
        <div class="empty">{{ error || (loading ? 'Loading ticket...' : 'Ticket not available.') }}</div>
      </ng-template>
      <div class="viewer" *ngIf="viewerUrl" (click)="viewerUrl = ''">
        <img [src]="viewerUrl" [alt]="viewerName" (click)="$event.stopPropagation()" />
        <div class="viewer-actions" (click)="$event.stopPropagation()">
          <button type="button" class="icon-btn" title="Download" (click)="download(viewerId, viewerName)"><mat-icon>download</mat-icon></button>
          <button type="button" class="icon-btn" title="Close" (click)="viewerUrl = ''"><mat-icon>close</mat-icon></button>
        </div>
      </div>
    </div>
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-card{flex:1;min-width:0}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.chat-bubble{border-radius:16px;padding:10px 12px;max-width:100%;min-width:0}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{display:flex;align-items:center;gap:6px}.subtask-add .grow{flex:1}.media-wrapper{position:relative;width:96px;height:72px;margin-top:6px;border-radius:8px;overflow:hidden;background:#00000040}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block;background:#0b1c30}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketLinkService }], propDecorators: { lightboxOpen: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWNoYXQuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vLi4vc3JjL2xpYi9jb21wb25lbnRzL3RpY2tldC1jaGF0L3RpY2tldC1jaGF0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBcUIsTUFBTSxFQUFFLE1BQU0sZUFBZSxDQUFDO0FBQ25GLE9BQU8sRUFBRSxZQUFZLEVBQUUsTUFBTSxpQkFBaUIsQ0FBQztBQUMvQyxPQUFPLEVBQUUsV0FBVyxFQUFFLE1BQU0sZ0JBQWdCLENBQUM7QUFDN0MsT0FBTyxFQUFFLGFBQWEsRUFBRSxNQUFNLHdCQUF3QixDQUFDO0FBQ3ZELE9BQU8sRUFBRSxlQUFlLEVBQUUsTUFBTSwwQkFBMEIsQ0FBQztBQUMzRCxPQUFPLEVBQUUsWUFBWSxFQUFFLFNBQVMsRUFBRSxNQUFNLE1BQU0sQ0FBQztBQUMvQyxPQUFPLEVBQUUscUJBQXFCLEVBQXNDLE1BQU0sMENBQTBDLENBQUM7QUFFckgsT0FBTyxFQUFXLHFCQUFxQixFQUFFLE1BQU0sK0JBQStCLENBQUM7Ozs7Ozs7O0FBRy9FOzs7R0FHRztBQXNVSCxNQUFNLE9BQU8sbUJBQW1CO0lBc0JwQjtJQUNBO0lBdEJBLFlBQVksR0FBRyxJQUFJLFlBQVksRUFBVSxDQUFDO0lBQ3BELFNBQVMsR0FBRyxFQUFFLENBQUM7SUFDZixNQUFNLEdBQXdCLElBQUksQ0FBQztJQUNuQyxPQUFPLEdBQUcsS0FBSyxDQUFDO0lBQ2hCLElBQUksR0FBRyxLQUFLLENBQUM7SUFDYixLQUFLLEdBQUcsRUFBRSxDQUFDO0lBQ1gsS0FBSyxHQUFHLEVBQUUsQ0FBQztJQUNYLFlBQVksR0FBVyxFQUFFLENBQUM7SUFDMUIsWUFBWSxHQUFHLEVBQUUsQ0FBQztJQUNsQixXQUFXLEdBQUcsRUFBRSxDQUFDO0lBQ2pCLFFBQVEsR0FBYyxFQUFFLENBQUM7SUFDekIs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Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBc0pULHdtS0F2SlMsWUFBWSwrUEFBRSxXQUFXLHlnQ0FBRSxhQUFhLG1MQUFFLGVBQWUsNElBQUUscUJBQXFCOzs0RkFrVS9FLG1CQUFtQjtrQkFyVS9CLFNBQVM7K0JBQ0UsaUJBQWlCLGNBQ2YsSUFBSSxXQUNQLENBQUMsWUFBWSxFQUFFLFdBQVcsRUFBRSxhQUFhLEVBQUUsZUFBZSxFQUFFLHFCQUFxQixDQUFDLFlBQ2pGOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7R0FzSlQ7MEhBNEtTLFlBQVk7c0JBQXJCLE1BQU0iLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBDb21wb25lbnQsIEV2ZW50RW1pdHRlciwgT25EZXN0cm95LCBPbkluaXQsIE91dHB1dCB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBNYXRCdXR0b25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9idXR0b24nO1xyXG5pbXBvcnQgeyBTdWJzY3JpcHRpb24sIHN3aXRjaE1hcCB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBNZXNzYWdlSW5wdXRDb21wb25lbnQsIE1lc3NhZ2VQYXlsb2FkLCBNZXNzYWdlVGV4dFBheWxvYWQgfSBmcm9tICcuLi9tZXNzYWdlLWlucHV0L21lc3NhZ2UtaW5wdXQuY29tcG9uZW50JztcclxuaW1wb3J0IHsgTWVzc2FnaW5nU3RvcmVTZXJ2aWNlIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvbWVzc2FnaW5nLXN0b3JlLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBDb250YWN0LCBnZXRDb250YWN0RGlzcGxheU5hbWUgfSBmcm9tICcuLi8uLi9tb2RlbHMvbWVzc2FnaW5nLm1vZGVscyc7XHJcbmltcG9ydCB7IExpbmtlZFRpY2tldCwgVGlja2V0TGlua1NlcnZpY2UsIFRpY2tldFN1YnRhc2sgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbGluay5zZXJ2aWNlJztcclxuXHJcbi8qKlxyXG4gKiBUaWNrZXQgb3BlbmVkIGZyb20gdGhlIHdlYnZpZXcgY2hhdC4gVGhlIHNhbWUgcGVyc29uIGNhbiByZWFkIGl0LFxyXG4gKiBhZGQgYSBzZXJ2aWNlIGNvbW1lbnQgKHdpdGggZmlsZXMpLCBhbmQgYWRkIGZpbGVzIHRvIHRoZSB0aWNrZXQuXHJcbiAqL1xyXG5AQ29tcG9uZW50KHtcclxuICBzZWxlY3RvcjogJ2FwcC10aWNrZXQtY2hhdCcsXHJcbiAgc3RhbmRhbG9uZTogdHJ1ZSxcclxuICBpbXBvcnRzOiBbQ29tbW9uTW9kdWxlLCBGb3Jtc01vZHVsZSwgTWF0SWNvbk1vZHVsZSwgTWF0QnV0dG9uTW9kdWxlLCBNZXNzYWdlSW5wdXRDb21wb25lbnRdLFxyXG4gIHRlbXBsYXRlOiBgXHJcbiAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWNoYXRcIj5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1oZWFkZXJcIj5cclxuICAgICAgICA8YnV0dG9uIG1hdC1pY29uLWJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgKGNsaWNrKT1cImJhY2soKVwiIHRpdGxlPVwiQmFja1wiPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmFycm93X2JhY2s8L21hdC1pY29uPlxyXG4gICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaGVhZGluZ1wiPlxyXG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtcmVmXCI+e3sgdGlja2V0UmVmIHx8ICdUaWNrZXQnIH19PC9zcGFuPlxyXG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtc3RhdHVzXCIgKm5nSWY9XCJ0aWNrZXRcIj57eyB0aWNrZXQudGlja2V0X3N0YXR1cyB9fTwvc3Bhbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8bmctY29udGFpbmVyICpuZ0lmPVwidGlja2V0OyBlbHNlIHRpY2tldFN0YXRlXCI+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtdGFic1wiPlxyXG4gICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIFtjbGFzcy5hY3RpdmVdPVwicGFuZSA9PT0gJ2RldGFpbHMnXCIgKGNsaWNrKT1cInBhbmUgPSAnZGV0YWlscydcIj5EZXRhaWxzPC9idXR0b24+XHJcbiAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgW2NsYXNzLmFjdGl2ZV09XCJwYW5lID09PSAnY2hhdCdcIiAoY2xpY2spPVwicGFuZSA9ICdjaGF0J1wiPkNoYXQ8L2J1dHRvbj5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWJvZHlcIiAqbmdJZj1cInBhbmUgPT09ICdkZXRhaWxzJ1wiPlxyXG4gICAgICAgIDxwIGNsYXNzPVwidGlja2V0LW1ldGFcIj5cclxuICAgICAgICAgIHt7IHRpY2tldC50eXBlIH19PG5nLWNvbnRhaW5lciAqbmdJZj1cInRpY2tldC50eXBlX2RldGFpbCAmJiB0aWNrZXQudHlwZV9kZXRhaWwgIT09ICdOL0EnXCI+IOKAlCB7eyB0aWNrZXQudHlwZV9kZXRhaWwgfX08L25nLWNvbnRhaW5lcj5cclxuICAgICAgICAgIMK3IHt7IHRpY2tldC5kZXBhcnRtZW50IH19IMK3IHt7IHRpY2tldC5wbGF0Zm9ybSB9fVxyXG4gICAgICAgIDwvcD5cclxuICAgICAgICA8cCBjbGFzcz1cInRpY2tldC1jb21tZW50c1wiICpuZ0lmPVwidGlja2V0LmNvbW1lbnRzXCI+e3sgdGlja2V0LmNvbW1lbnRzIH19PC9wPlxyXG5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwic2VjdGlvbi10aXRsZVwiPlxyXG4gICAgICAgICAgPHNwYW4+QXR0YWNobWVudHMgKHt7IHRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoIHx8IDAgfX0pPC9zcGFuPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJ0aWNrZXRGaWxlSW5wdXQuY2xpY2soKVwiIFtkaXNhYmxlZF09XCJidXN5XCI+QWRkIGZpbGVzPC9idXR0b24+XHJcbiAgICAgICAgICA8aW5wdXQgI3RpY2tldEZpbGVJbnB1dCB0eXBlPVwiZmlsZVwiIG11bHRpcGxlIGhpZGRlbiAoY2hhbmdlKT1cIm9uVGlja2V0RmlsZXMoJGV2ZW50KVwiIC8+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJlbXB0eVwiICpuZ0lmPVwiIXRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoXCI+Tm8gZmlsZXMgb24gdGhpcyB0aWNrZXQgeWV0LjwvcD5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiYXR0YWNoLWdyaWRcIiAqbmdJZj1cInRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoXCI+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwibWVkaWEtd3JhcHBlclwiICpuZ0Zvcj1cImxldCBmaWxlIG9mIHRpY2tldC5hdHRhY2htZW50c1wiPlxyXG4gICAgICAgICAgICA8aW1nICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKSAmJiBwcmV2aWV3KGZpbGUuZmlsZV9pZCkgYXMgc3JjXCIgW3NyY109XCJzcmNcIiBjbGFzcz1cIm1lZGlhLWltZ1wiIFthbHRdPVwiZmlsZS5maWxlbmFtZSB8fCAnSW1hZ2UnXCIgKGNsaWNrKT1cInZpZXdGaWxlKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIiAvPlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmlsZS1mYWxsYmFja1wiICpuZ0lmPVwiIWlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgfHwgIXByZXZpZXcoZmlsZS5maWxlX2lkKVwiPlxyXG4gICAgICAgICAgICAgIDxtYXQtaWNvbj5hdHRhY2hfZmlsZTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgPHNwYW4+e3sgZmlsZS5maWxlbmFtZSB8fCAnRmlsZScgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiYXR0YWNobWVudC1hY3Rpb25zXCI+XHJcbiAgICAgICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgKm5nSWY9XCJpc0ltYWdlKGZpbGUuZmlsZW5hbWUpXCIgdGl0bGU9XCJPcGVuIGltYWdlXCIgKGNsaWNrKT1cInZpZXdGaWxlKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIj48bWF0LWljb24+b3Blbl9pbl9mdWxsPC9tYXQtaWNvbj48L2J1dHRvbj5cclxuICAgICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiB0aXRsZT1cIkRvd25sb2FkXCIgKGNsaWNrKT1cImRvd25sb2FkKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIj48bWF0LWljb24+ZG93bmxvYWQ8L21hdC1pY29uPjwvYnV0dG9uPlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICA8bGFiZWwgY2xhc3M9XCJzZWN0aW9uLXRpdGxlXCIgZm9yPVwidGlja2V0LXN0YXR1c1wiPlN0YXR1czwvbGFiZWw+XHJcbiAgICAgICAgPHNlbGVjdCBpZD1cInRpY2tldC1zdGF0dXNcIiBbbmdNb2RlbF09XCJ0aWNrZXQudGlja2V0X3N0YXR1c1wiIChuZ01vZGVsQ2hhbmdlKT1cImNoYW5nZVN0YXR1cygkZXZlbnQpXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5cclxuICAgICAgICAgIDxvcHRpb24gKm5nRm9yPVwibGV0IHN0YXR1cyBvZiBzdGF0dXNlc1wiIFt2YWx1ZV09XCJzdGF0dXNcIj57eyBzdGF0dXMgfX08L29wdGlvbj5cclxuICAgICAgICA8L3NlbGVjdD5cclxuICAgICAgICA8cCBjbGFzcz1cImhpbnRcIiAqbmdJZj1cImF3YWl0aW5nRmVlZGJhY2tcIj5cclxuICAgICAgICAgIEF3YWl0aW5nIGZlZWRiYWNrIGlzIHdpdGggdGhlIHBlcnNvbiB3aG8gbG9nZ2VkIHRoaXMuIFRpY2sgdGhlIHN0ZXBzIGlmIHlvdSBhcmUgaGFwcHksIG9yIHNlbmQgaXQgYmFjayB0byBzdXBwb3J0LlxyXG4gICAgICAgIDwvcD5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicm93LWFjdGlvbnNcIiAqbmdJZj1cImF3YWl0aW5nRmVlZGJhY2tcIj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGV4dC1idG5cIiAoY2xpY2spPVwiY2hhbmdlU3RhdHVzKCdJbiBQcm9ncmVzcycpXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5TZW5kIGJhY2sgdG8gc3VwcG9ydDwvYnV0dG9uPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJjaGFuZ2VTdGF0dXMoJ0Nsb3NlZCcpXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5DbG9zZSB0aWNrZXQ8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5TdWJ0YXNrczwvZGl2PlxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInN1YnRhc2tcIiAqbmdGb3I9XCJsZXQgaXRlbSBvZiB0aWNrZXQuc3VidGFza3NcIj5cclxuICAgICAgICAgIDxpbnB1dCB0eXBlPVwiY2hlY2tib3hcIiBbY2hlY2tlZF09XCIhIWl0ZW0uZG9uZVwiIChjaGFuZ2UpPVwidG9nZ2xlU3VidGFzayhpdGVtKVwiIFtkaXNhYmxlZF09XCJidXN5XCIgLz5cclxuICAgICAgICAgIDxzcGFuIFtjbGFzcy5kb25lXT1cIml0ZW0uZG9uZVwiPnt7IGl0ZW0udGl0bGUgfX08L3NwYW4+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cImljb24tYnRuXCIgKm5nSWY9XCJjYW5SZW1vdmVTdWJ0YXNrKGl0ZW0pXCIgdGl0bGU9XCJSZW1vdmVcIiAoY2xpY2spPVwicmVtb3ZlU3VidGFzayhpdGVtKVwiIFtkaXNhYmxlZF09XCJidXN5XCI+XHJcbiAgICAgICAgICAgIDxtYXQtaWNvbj5jbG9zZTwvbWF0LWljb24+XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2xhYmVsPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJzdWJ0YXNrLWFkZFwiPlxyXG4gICAgICAgICAgPGlucHV0IGNsYXNzPVwiZ3Jvd1wiIFsobmdNb2RlbCldPVwic3VidGFza1RpdGxlXCIgcGxhY2Vob2xkZXI9XCJBZGQgYSBzdWJ0YXNrXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiAvPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJzZW5kLWJ0blwiIChjbGljayk9XCJhZGRTdWJ0YXNrKClcIiBbZGlzYWJsZWRdPVwiYnVzeSB8fCAhc3VidGFza1RpdGxlLnRyaW0oKVwiIHRpdGxlPVwiQWRkIHN1YnRhc2tcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPnNlbmQ8L21hdC1pY29uPlxyXG4gICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPC9kaXY+XHJcblxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJzZWN0aW9uLXRpdGxlXCI+UGVvcGxlPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInBlcnNvblwiICpuZ0lmPVwidGlja2V0LnVzZXJfcmVxdWVzdGVkXCI+XHJcbiAgICAgICAgICA8c3Bhbj57eyB0aWNrZXQudXNlcl9yZXF1ZXN0ZWQgfX08L3NwYW4+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInJvbGVcIj5Mb2dnZWQgaXQ8L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInBlcnNvblwiICpuZ0lmPVwidGlja2V0LnBlcnNvbl9yZXNwb25zaWJsZVwiPlxyXG4gICAgICAgICAgPHNwYW4+e3sgdGlja2V0LnBlcnNvbl9yZXNwb25zaWJsZSB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicm9sZVwiPkFzc2lnbmVlPC9zcGFuPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJwZXJzb25cIiAqbmdGb3I9XCJsZXQgcGVyc29uIG9mIG1lbWJlcnNcIj5cclxuICAgICAgICAgIDxzcGFuPnt7IHBlcnNvbiB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiB0aXRsZT1cIlJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVNZW1iZXIocGVyc29uKVwiIFtkaXNhYmxlZF09XCJidXN5XCI+XHJcbiAgICAgICAgICAgIDxtYXQtaWNvbj5jbG9zZTwvbWF0LWljb24+XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVvcGxlLXNlYXJjaFwiPlxyXG4gICAgICAgICAgPGlucHV0IGNsYXNzPVwiZ3Jvd1wiIFsobmdNb2RlbCldPVwicGVvcGxlUXVlcnlcIiBwbGFjZWhvbGRlcj1cIlNlYXJjaCBjb250YWN0cyB0byBhZGRcIiBbZGlzYWJsZWRdPVwiYnVzeVwiIC8+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cImNvbnRhY3QtaGl0XCIgKm5nRm9yPVwibGV0IGNvbnRhY3Qgb2YgY29udGFjdE1hdGNoZXNcIiAoY2xpY2spPVwiYWRkQ29udGFjdChjb250YWN0KVwiPlxyXG4gICAgICAgICAgICB7eyBjb250YWN0LmVtYWlsIH19XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8ZGl2IGNsYXNzPVwiY2hhdC1wYW5lXCIgKm5nSWY9XCJwYW5lID09PSAnY2hhdCdcIj5cclxuICAgICAgICA8cCBjbGFzcz1cImVtcHR5XCIgKm5nSWY9XCIhdGlja2V0LnNlcnZpY2VfY29tbWVudHM/Lmxlbmd0aFwiPk5vIG1lc3NhZ2VzIHlldC48L3A+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtcm93XCIgKm5nRm9yPVwibGV0IG1zZyBvZiB0aWNrZXQuc2VydmljZV9jb21tZW50c1wiPlxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImF2YXRhclwiIFtzdHlsZS5iYWNrZ3JvdW5kXT1cImJ1YmJsZUNvbG9yKG1zZy51c2VyKVwiPnt7IGluaXRpYWxzKG1zZy51c2VyKSB9fTwvZGl2PlxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtY2FyZFwiPlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2hhdC10b3BcIj5cclxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNoYXQtbmFtZVwiPnt7IG1zZy51c2VyIH19PC9zcGFuPlxyXG4gICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2hhdC10aW1lXCI+e3sgcmVsYXRpdmVUaW1lKG1zZy50aW1lc3RhbXApIH19PC9zcGFuPlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtYnViYmxlXCIgW3N0eWxlLmJhY2tncm91bmRdPVwiYnViYmxlQ29sb3IobXNnLnVzZXIpXCI+XHJcbiAgICAgICAgICAgICAgPHAgKm5nSWY9XCJtc2cubWVzc2FnZVwiPnt7IG1zZy5tZXNzYWdlIH19PC9wPlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZWRpYS13cmFwcGVyXCIgKm5nRm9yPVwibGV0IGZpbGUgb2YgbXNnLmF0dGFjaG1lbnRzXCI+XHJcbiAgICAgICAgICAgICAgICA8aW1nXHJcbiAgICAgICAgICAgICAgICAgICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKSAmJiBwcmV2aWV3KGZpbGUuZmlsZV9pZCkgYXMgc3JjXCJcclxuICAgICAgICAgICAgICAgICAgW3NyY109XCJzcmNcIlxyXG4gICAgICAgICAgICAgICAgICBjbGFzcz1cIm1lZGlhLWltZ1wiXHJcbiAgICAgICAgICAgICAgICAgIFthbHRdPVwiZmlsZS5maWxlbmFtZSB8fCAnSW1hZ2UnXCJcclxuICAgICAgICAgICAgICAgICAgKGNsaWNrKT1cInZpZXdGaWxlKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIlxyXG4gICAgICAgICAgICAgICAgLz5cclxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWxlLWZhbGxiYWNrXCIgKm5nSWY9XCIhaXNJbWFnZShmaWxlLmZpbGVuYW1lKSB8fCAhcHJldmlldyhmaWxlLmZpbGVfaWQpXCI+XHJcbiAgICAgICAgICAgICAgICAgIDxtYXQtaWNvbj5hdHRhY2hfZmlsZTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICAgIDxzcGFuPnt7IGZpbGUuZmlsZW5hbWUgfHwgJ0ZpbGUnIH19PC9zcGFuPlxyXG4gICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiYXR0YWNobWVudC1hY3Rpb25zXCI+XHJcbiAgICAgICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKVwiIHRpdGxlPVwiT3BlbiBpbWFnZVwiIChjbGljayk9XCJ2aWV3RmlsZShmaWxlLmZpbGVfaWQsIGZpbGUuZmlsZW5hbWUpXCI+XHJcbiAgICAgICAgICAgICAgICAgICAgPG1hdC1pY29uPm9wZW5faW5fZnVsbDwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiB0aXRsZT1cIkRvd25sb2FkXCIgKGNsaWNrKT1cImRvd25sb2FkKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIj5cclxuICAgICAgICAgICAgICAgICAgICA8bWF0LWljb24+ZG93bmxvYWQ8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxhcHAtbWVzc2FnZS1pbnB1dFxyXG4gICAgICAgICpuZ0lmPVwidGlja2V0ICYmIHBhbmUgPT09ICdjaGF0J1wiXHJcbiAgICAgICAgKG1lc3NhZ2VTZW50KT1cIm9uVGV4dCgkZXZlbnQpXCJcclxuICAgICAgICAobWVzc2FnZVdpdGhGaWxlcyk9XCJvbkZpbGVzKCRldmVudClcIlxyXG4gICAgICA+PC9hcHAtbWVzc2FnZS1pbnB1dD5cclxuICAgICAgPHAgY2xhc3M9XCJlcnJvclwiICpuZ0lmPVwiZXJyb3IgJiYgdGlja2V0XCI+e3sgZXJyb3IgfX08L3A+XHJcbiAgICAgIDwvbmctY29udGFpbmVyPlxyXG4gICAgICA8bmctdGVtcGxhdGUgI3RpY2tldFN0YXRlPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJlbXB0eVwiPnt7IGVycm9yIHx8IChsb2FkaW5nID8gJ0xvYWRpbmcgdGlja2V0Li4uJyA6ICdUaWNrZXQgbm90IGF2YWlsYWJsZS4nKSB9fTwvZGl2PlxyXG4gICAgICA8L25nLXRlbXBsYXRlPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidmlld2VyXCIgKm5nSWY9XCJ2aWV3ZXJVcmxcIiAoY2xpY2spPVwidmlld2VyVXJsID0gJydcIj5cclxuICAgICAgICA8aW1nIFtzcmNdPVwidmlld2VyVXJsXCIgW2FsdF09XCJ2aWV3ZXJOYW1lXCIgKGNsaWNrKT1cIiRldmVudC5zdG9wUHJvcGFnYXRpb24oKVwiIC8+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInZpZXdlci1hY3Rpb25zXCIgKGNsaWNrKT1cIiRldmVudC5zdG9wUHJvcGFnYXRpb24oKVwiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJpY29uLWJ0blwiIHRpdGxlPVwiRG93bmxvYWRcIiAoY2xpY2spPVwiZG93bmxvYWQodmlld2VySWQsIHZpZXdlck5hbWUpXCI+PG1hdC1pY29uPmRvd25sb2FkPC9tYXQtaWNvbj48L2J1dHRvbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiB0aXRsZT1cIkNsb3NlXCIgKGNsaWNrKT1cInZpZXdlclVybCA9ICcnXCI+PG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj48L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcbiAgICA8L2Rpdj5cclxuICBgLFxyXG4gIHN0eWxlczogW2BcclxuICAgIDpob3N0IHsgZGlzcGxheTogYmxvY2s7IGhlaWdodDogMTAwJTsgfVxyXG4gICAgLnRpY2tldC1jaGF0IHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgaGVpZ2h0OiAxMDAlO1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjMDQxMzIyO1xyXG4gICAgICBjb2xvcjogI2Y4ZmFmYztcclxuICAgIH1cclxuICAgIC50aWNrZXQtaGVhZGVyLCAuY29tcG9zZXItcm93LCAuY29tbWVudC10b3AsIC5zZWN0aW9uLXRpdGxlLCAuZmlsZS1yb3cge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBnYXA6IDhweDtcclxuICAgIH1cclxuICAgIC50aWNrZXQtaGVhZGVyIHsgcGFkZGluZzogOHB4IDhweCAwOyB9XHJcbiAgICAudGlja2V0LWhlYWRpbmcgeyBkaXNwbGF5OiBmbGV4OyBmbGV4LWRpcmVjdGlvbjogY29sdW1uOyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC50aWNrZXQtcmVmIHsgZm9udC13ZWlnaHQ6IDcwMDsgfVxyXG4gICAgLnRpY2tldC1zdGF0dXMsIC50aWNrZXQtbWV0YSwgLmVtcHR5LCAuY29tbWVudC10b3Agc3BhbjpsYXN0LWNoaWxkIHsgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC42KTsgZm9udC1zaXplOiAxMnB4OyB9XHJcbiAgICAudGlja2V0LWJvZHkgeyBmbGV4OiAxOyBvdmVyZmxvdzogYXV0bzsgcGFkZGluZzogMTJweCAxNnB4IDIwcHg7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IGdhcDogMTBweDsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAudGlja2V0LWNvbW1lbnRzLCAuY29tbWVudCBwIHtcclxuICAgICAgbWFyZ2luOiA2cHggMCAwO1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7XHJcbiAgICAgIG92ZXJmbG93LXdyYXA6IGFueXdoZXJlO1xyXG4gICAgICB3b3JkLWJyZWFrOiBicmVhay13b3JkO1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIG1heC13aWR0aDogMTAwJTtcclxuICAgIH1cclxuICAgIC5zZWN0aW9uLXRpdGxlIHsganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOyBtYXJnaW4tdG9wOiA4cHg7IGZvbnQtc2l6ZTogMTJweDsgZm9udC13ZWlnaHQ6IDcwMDsgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTsgbGV0dGVyLXNwYWNpbmc6IDAuMDRlbTsgfVxyXG4gICAgLnRleHQtYnRuLCAuZmlsZS1yb3csIC5pY29uLWJ0biwgLnNlbmQtYnRuLCAucGVuZGluZyBidXR0b24ge1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogIzdkZDNmYztcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG4gICAgLmF0dGFjaC1ncmlkIHsgZGlzcGxheTogZmxleDsgZmxleC13cmFwOiB3cmFwOyBnYXA6IDhweDsgfVxyXG4gICAgLmZpbGUtbmFtZSB7IGZsZXg6IDE7IG1pbi13aWR0aDogMDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC50aWNrZXQtdGFicyB7IGRpc3BsYXk6IGZsZXg7IGdhcDogNnB4OyBwYWRkaW5nOiA4cHggMTJweCAwOyB9XHJcbiAgICAudGlja2V0LXRhYnMgYnV0dG9uIHtcclxuICAgICAgYm9yZGVyOiAwOyBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDsgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC42NSk7XHJcbiAgICAgIGJvcmRlci1ib3R0b206IDJweCBzb2xpZCB0cmFuc3BhcmVudDsgcGFkZGluZzogOHB4IDEwcHg7IGN1cnNvcjogcG9pbnRlcjsgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgIH1cclxuICAgIC50aWNrZXQtdGFicyBidXR0b24uYWN0aXZlIHsgY29sb3I6ICNmZmY7IGJvcmRlci1ib3R0b20tY29sb3I6ICM3ZmI0ZmY7IH1cclxuICAgIC5jaGF0LXBhbmUgeyBmbGV4OiAxOyBvdmVyZmxvdzogYXV0bzsgcGFkZGluZzogMTJweDsgZGlzcGxheTogZmxleDsgZmxleC1kaXJlY3Rpb246IGNvbHVtbjsgZ2FwOiAxMnB4OyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC5jaGF0LXJvdyB7IGRpc3BsYXk6IGZsZXg7IGdhcDogOHB4OyBhbGlnbi1pdGVtczogZmxleC1zdGFydDsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAuYXZhdGFyIHtcclxuICAgICAgd2lkdGg6IDMycHg7IGhlaWdodDogMzJweDsgYm9yZGVyLXJhZGl1czogNTAlOyBmbGV4OiAwIDAgYXV0bztcclxuICAgICAgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDsgZm9udC13ZWlnaHQ6IDcwMDsgY29sb3I6ICNmZmY7XHJcbiAgICB9XHJcbiAgICAuY2hhdC1jYXJkIHsgZmxleDogMTsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAuY2hhdC10b3AgeyBkaXNwbGF5OiBmbGV4OyBnYXA6IDhweDsgYWxpZ24taXRlbXM6IGJhc2VsaW5lOyBtYXJnaW4tYm90dG9tOiA0cHg7IH1cclxuICAgIC5jaGF0LW5hbWUgeyBmb250LXNpemU6IDEycHg7IGZvbnQtd2VpZ2h0OiA3MDA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB9XHJcbiAgICAuY2hhdC10aW1lIHsgZm9udC1zaXplOiAxMXB4OyBjb2xvcjogcmdiYSgyNTUsMjU1LDI1NSwwLjU1KTsgd2hpdGUtc3BhY2U6IG5vd3JhcDsgfVxyXG4gICAgLmNoYXQtYnViYmxlIHtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTZweDsgcGFkZGluZzogMTBweCAxMnB4OyBtYXgtd2lkdGg6IDEwMCU7IG1pbi13aWR0aDogMDtcclxuICAgIH1cclxuICAgIC5jaGF0LWJ1YmJsZSBwIHsgbWFyZ2luOiAwOyB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB3b3JkLWJyZWFrOiBicmVhay13b3JkOyB9XHJcbiAgICAuc3VidGFzay1hZGQgeyBkaXNwbGF5OiBmbGV4OyBhbGlnbi1pdGVtczogY2VudGVyOyBnYXA6IDZweDsgfVxyXG4gICAgLnN1YnRhc2stYWRkIC5ncm93IHsgZmxleDogMTsgfVxyXG4gICAgLm1lZGlhLXdyYXBwZXIge1xyXG4gICAgICBwb3NpdGlvbjogcmVsYXRpdmU7IHdpZHRoOiA5NnB4OyBoZWlnaHQ6IDcycHg7IG1hcmdpbi10b3A6IDZweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4OyBvdmVyZmxvdzogaGlkZGVuOyBiYWNrZ3JvdW5kOiByZ2JhKDAsMCwwLDAuMjUpO1xyXG4gICAgfVxyXG4gICAgLm1lZGlhLWltZyB7IHdpZHRoOiAxMDAlOyBoZWlnaHQ6IDEwMCU7IG9iamVjdC1maXQ6IGNvbnRhaW47IGN1cnNvcjogem9vbS1pbjsgZGlzcGxheTogYmxvY2s7IGJhY2tncm91bmQ6ICMwYjFjMzA7IH1cclxuICAgIC5maWxlLWZhbGxiYWNrIHsgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsgZ2FwOiA2cHg7IGhlaWdodDogMTAwJTsgcGFkZGluZzogOHB4OyBib3gtc2l6aW5nOiBib3JkZXItYm94OyB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIHtcclxuICAgICAgcG9zaXRpb246IGFic29sdXRlOyB0b3A6IDZweDsgcmlnaHQ6IDZweDsgZGlzcGxheTogZmxleDsgZ2FwOiA0cHg7XHJcbiAgICB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIGJ1dHRvbiB7XHJcbiAgICAgIHdpZHRoOiAyOHB4OyBoZWlnaHQ6IDI4cHg7IGJvcmRlcjogMDsgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDAsMCwwLDAuNTUpOyBjb2xvcjogI2ZmZjsgZGlzcGxheTogaW5saW5lLWZsZXg7IGFsaWduLWl0ZW1zOiBjZW50ZXI7IGp1c3RpZnktY29udGVudDogY2VudGVyOyBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIG1hdC1pY29uIHsgZm9udC1zaXplOiAxNnB4OyB3aWR0aDogMTZweDsgaGVpZ2h0OiAxNnB4OyB9XHJcbiAgICAuY29tcG9zZXItcm93IHtcclxuICAgICAgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGZsZXgtZW5kOyBnYXA6IDRweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjEpOyBib3JkZXItcmFkaXVzOiAyNHB4OyBwYWRkaW5nOiA0cHggNHB4IDRweCAxMnB4O1xyXG4gICAgfVxyXG4gICAgLm1lc3NhZ2UtdGV4dGFyZWEge1xyXG4gICAgICBmbGV4OiAxOyBtaW4td2lkdGg6IDA7IHdpZHRoOiAxMDAlOyBtYXgtaGVpZ2h0OiAxNDBweDsgcmVzaXplOiBub25lOyBvdmVyZmxvdy14OiBoaWRkZW47XHJcbiAgICAgIGJvcmRlcjogMDsgb3V0bGluZTogbm9uZTsgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7IGNvbG9yOiAjZmZmOyBmb250OiBpbmhlcml0OyBsaW5lLWhlaWdodDogMS40O1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB3b3JkLWJyZWFrOiBicmVhay13b3JkOyBwYWRkaW5nOiA4cHggMDtcclxuICAgIH1cclxuICAgIC5jb21wb3NlciB7IGJvcmRlci10b3A6IDFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMTIpOyBwYWRkaW5nOiAxMHB4IDEycHggMTRweDsgfVxyXG4gICAgc2VsZWN0LCAuZ3JvdywgLnBlb3BsZS1zZWFyY2ggaW5wdXQsIC5jb21wb3Nlci1yb3cgaW5wdXQge1xyXG4gICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgbWF4LXdpZHRoOiAxMDAlO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwZDI1NDA7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgIH1cclxuICAgIHNlbGVjdCBvcHRpb24geyBjb2xvcjogI2ZmZjsgYmFja2dyb3VuZDogIzBkMjU0MDsgfVxyXG4gICAgLmhpbnQgeyBmb250LXNpemU6IDEycHg7IGNvbG9yOiAjZmNkMzRkOyBtYXJnaW46IDA7IH1cclxuICAgIC5yb3ctYWN0aW9ucywgLnN1YnRhc2ssIC5wZXJzb24geyBkaXNwbGF5OiBmbGV4OyBnYXA6IDhweDsgYWxpZ24taXRlbXM6IGNlbnRlcjsgfVxyXG4gICAgLnBlcnNvbiB7IGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsgcGFkZGluZzogNHB4IDA7IH1cclxuICAgIC5yb2xlIHsgZm9udC1zaXplOiAxMXB4OyBjb2xvcjogcmdiYSgyNTUsMjU1LDI1NSwwLjU1KTsgfVxyXG4gICAgLnN1YnRhc2sgc3BhbiB7IGZsZXg6IDE7IG1pbi13aWR0aDogMDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC5wZW9wbGUtc2VhcmNoLCAuY29udGFjdC1oaXQgeyBkaXNwbGF5OiBmbGV4OyBmbGV4LWRpcmVjdGlvbjogY29sdW1uOyBnYXA6IDRweDsgfVxyXG4gICAgLmNvbnRhY3QtaGl0IHtcclxuICAgICAgdGV4dC1hbGlnbjogbGVmdDtcclxuICAgICAgYm9yZGVyOiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDYpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG4gICAgLmlucHV0LXNoZWxsIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGZsZXgtZW5kO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LDI1NSwyNTUsMC4xKTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMjRweDtcclxuICAgICAgcGFkZGluZzogNHB4IDRweCA0cHggOHB4O1xyXG4gICAgfVxyXG4gICAgLmlucHV0LXNoZWxsIHRleHRhcmVhIHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgbWF4LWhlaWdodDogMTQwcHg7XHJcbiAgICAgIHJlc2l6ZTogbm9uZTtcclxuICAgICAgb3ZlcmZsb3cteDogaGlkZGVuO1xyXG4gICAgICBvdmVyZmxvdy15OiBhdXRvO1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgcGFkZGluZzogOHB4IDRweDtcclxuICAgICAgZm9udDogaW5oZXJpdDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDEuNDtcclxuICAgICAgd2hpdGUtc3BhY2U6IHByZS13cmFwO1xyXG4gICAgICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTtcclxuICAgICAgd29yZC1icmVhazogYnJlYWstd29yZDtcclxuICAgIH1cclxuICAgIC5zZW5kLWJ0biwgLmljb24tYnRuIHtcclxuICAgICAgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIHdpZHRoOiAzNnB4O1xyXG4gICAgICBoZWlnaHQ6IDM2cHg7XHJcbiAgICAgIGJvcmRlcjogMDtcclxuICAgICAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuODUpO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgIH1cclxuICAgIC5zZW5kLWJ0biBtYXQtaWNvbiwgLmljb24tYnRuIG1hdC1pY29uIHsgZm9udC1zaXplOiAyMHB4OyB3aWR0aDogMjBweDsgaGVpZ2h0OiAyMHB4OyB9XHJcbiAgICAucGVuZGluZyB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtd3JhcDogd3JhcDsgZ2FwOiA2cHg7IG1hcmdpbi1ib3R0b206IDhweDsgZm9udC1zaXplOiAxMnB4OyB9XHJcbiAgICAucGVuZGluZyBzcGFuIHsgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjA4KTsgYm9yZGVyLXJhZGl1czogOTk5cHg7IHBhZGRpbmc6IDNweCA4cHg7IG1heC13aWR0aDogMTAwJTsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC5lcnJvciB7IGNvbG9yOiAjZmNhNWE1OyBmb250LXNpemU6IDEycHg7IG1hcmdpbjogOHB4IDAgMDsgfVxyXG4gICAgLmVtcHR5IHsgcGFkZGluZzogNHB4IDA7IH1cclxuICAgIC52aWV3ZXIge1xyXG4gICAgICBwb3NpdGlvbjogYWJzb2x1dGU7XHJcbiAgICAgIGluc2V0OiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDAsMCwwLDAuODIpO1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA4cHg7XHJcbiAgICAgIHotaW5kZXg6IDU7XHJcbiAgICB9XHJcbiAgICAudmlld2VyIGltZyB7IG1heC13aWR0aDogOTIlOyBtYXgtaGVpZ2h0OiA3NSU7IG9iamVjdC1maXQ6IGNvbnRhaW47IH1cclxuICAgIC52aWV3ZXItYWN0aW9ucyB7IGRpc3BsYXk6IGZsZXg7IGdhcDogOHB4OyB9XHJcbiAgICA6aG9zdCB7IHBvc2l0aW9uOiByZWxhdGl2ZTsgfVxyXG4gIGBdLFxyXG59KVxyXG5leHBvcnQgY2xhc3MgVGlja2V0Q2hhdENvbXBvbmVudCBpbXBsZW1lbnRzIE9uSW5pdCwgT25EZXN0cm95IHtcclxuICBAT3V0cHV0KCkgbGlnaHRib3hPcGVuID0gbmV3IEV2ZW50RW1pdHRlcjxzdHJpbmc+KCk7XHJcbiAgdGlja2V0UmVmID0gJyc7XHJcbiAgdGlja2V0OiBMaW5rZWRUaWNrZXQgfCBudWxsID0gbnVsbDtcclxuICBsb2FkaW5nID0gZmFsc2U7XHJcbiAgYnVzeSA9IGZhbHNlO1xyXG4gIGVycm9yID0gJyc7XHJcbiAgZHJhZnQgPSAnJztcclxuICBjb21tZW50RmlsZXM6IEZpbGVbXSA9IFtdO1xyXG4gIHN1YnRhc2tUaXRsZSA9ICcnO1xyXG4gIHBlb3BsZVF1ZXJ5ID0gJyc7XHJcbiAgY29udGFjdHM6IENvbnRhY3RbXSA9IFtdO1xyXG4gIHZpZXdlclVybCA9ICcnO1xyXG4gIHZpZXdlck5hbWUgPSAnJztcclxuICB2aWV3ZXJJZCA9ICcnO1xyXG4gIHBhbmU6ICdkZXRhaWxzJyB8ICdjaGF0JyA9ICdkZXRhaWxzJztcclxuICByZWFkb25seSBzdGF0dXNlcyA9IFsnT3BlbicsICdJbiBQcm9ncmVzcycsICdBd2FpdGluZyBGZWVkYmFjaycsICdSZW9wZW5lZCcsICdDbG9zZWQnXTtcclxuICBwcml2YXRlIHByZXZpZXdzID0gbmV3IE1hcDxzdHJpbmcsIHN0cmluZz4oKTtcclxuICBwcml2YXRlIHN1YiA9IG5ldyBTdWJzY3JpcHRpb24oKTtcclxuICBwcml2YXRlIHN0b3BMaXZlOiAoKCkgPT4gdm9pZCkgfCBudWxsID0gbnVsbDtcclxuXHJcbiAgY29uc3RydWN0b3IoXHJcbiAgICBwcml2YXRlIHN0b3JlOiBNZXNzYWdpbmdTdG9yZVNlcnZpY2UsXHJcbiAgICBwcml2YXRlIHRpY2tldHM6IFRpY2tldExpbmtTZXJ2aWNlLFxyXG4gICkge31cclxuXHJcbiAgbmdPbkluaXQoKTogdm9pZCB7XHJcbiAgICB0aGlzLnN1Yi5hZGQodGhpcy5zdG9yZS5hY3RpdmVUaWNrZXRSZWYuc3Vic2NyaWJlKChyZWYpID0+IHtcclxuICAgICAgaWYgKCFyZWYgfHwgcmVmID09PSB0aGlzLnRpY2tldFJlZiAmJiB0aGlzLnRpY2tldCkgcmV0dXJuO1xyXG4gICAgICB0aGlzLnRpY2tldFJlZiA9IHJlZjtcclxuICAgICAgdGhpcy5sb2FkKHJlZik7XHJcbiAgICB9KSk7XHJcbiAgICB0aGlzLnN0b3BMaXZlID0gdGhpcy50aWNrZXRzLmNvbm5lY3RMaXZlKChyZWYpID0+IHtcclxuICAgICAgaWYgKHJlZiA9PT0gdGhpcy50aWNrZXRSZWYpIHRoaXMubG9hZChyZWYsIHRydWUpO1xyXG4gICAgfSk7XHJcbiAgICB0aGlzLnN1Yi5hZGQodGhpcy5zdG9yZS52aXNpYmxlQ29udGFjdHMuc3Vic2NyaWJlKChyb3dzKSA9PiB7XHJcbiAgICAgIHRoaXMuY29udGFjdHMgPSByb3dzIHx8IFtdO1xyXG4gICAgfSkpO1xyXG4gIH1cclxuXHJcbiAgbmdPbkRlc3Ryb3koKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3BMaXZlPy4oKTtcclxuICAgIHRoaXMuc3ViLnVuc3Vic2NyaWJlKCk7XHJcbiAgfVxyXG5cclxuICBnZXQgYXdhaXRpbmdGZWVkYmFjaygpOiBib29sZWFuIHtcclxuICAgIHJldHVybiAodGhpcy50aWNrZXQ/LnRpY2tldF9zdGF0dXMgfHwgJycpLnRvTG93ZXJDYXNlKCkgPT09ICdhd2FpdGluZyBmZWVkYmFjayc7XHJcbiAgfVxyXG5cclxuICBnZXQgbWVtYmVycygpOiBzdHJpbmdbXSB7XHJcbiAgICBjb25zdCByYXcgPSB0aGlzLnRpY2tldD8udXNlcl9pbmZvcm1hdGlvbj8ubWVtYmVycztcclxuICAgIHJldHVybiBBcnJheS5pc0FycmF5KHJhdykgPyByYXcgOiBbXTtcclxuICB9XHJcblxyXG4gIGNoYW5nZVN0YXR1cyhuZXh0OiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIW5leHQgfHwgbmV4dCA9PT0gdGhpcy50aWNrZXQudGlja2V0X3N0YXR1cykgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy5zZXRTdGF0dXModGhpcy50aWNrZXQucGssIG5leHQpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGNoYW5nZSB0aGUgc3RhdHVzLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGFkZFN1YnRhc2soKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICF0aGlzLnN1YnRhc2tUaXRsZS50cmltKCkpIHJldHVybjtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLnRpY2tldHMuYWRkU3VidGFzayh0aGlzLnRpY2tldC5waywgdGhpcy5zdWJ0YXNrVGl0bGUudHJpbSgpKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuc3VidGFza1RpdGxlID0gJyc7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGFkZCB0aGF0IHN1YnRhc2suJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgdG9nZ2xlU3VidGFzayhpdGVtOiBUaWNrZXRTdWJ0YXNrKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLnNldFN1YnRhc2tEb25lKHRoaXMudGlja2V0LnBrLCBpdGVtLmlkLCAhaXRlbS5kb25lKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IHVwZGF0ZSB0aGF0IHN1YnRhc2suJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGNvbnRhY3RNYXRjaGVzKCk6IENvbnRhY3RbXSB7XHJcbiAgICBjb25zdCBxdWVyeSA9IHRoaXMucGVvcGxlUXVlcnkudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgICBpZiAocXVlcnkubGVuZ3RoIDwgMSkgcmV0dXJuIFtdO1xyXG4gICAgY29uc3QgdGFrZW4gPSBuZXcgU2V0KHRoaXMubWVtYmVycy5tYXAoKGVtYWlsKSA9PiBlbWFpbC50b0xvd2VyQ2FzZSgpKSk7XHJcbiAgICByZXR1cm4gdGhpcy5jb250YWN0cy5maWx0ZXIoKGNvbnRhY3QpID0+IHtcclxuICAgICAgY29uc3QgZW1haWwgPSAoY29udGFjdC5lbWFpbCB8fCAnJykudG9Mb3dlckNhc2UoKTtcclxuICAgICAgaWYgKCFlbWFpbCB8fCB0YWtlbi5oYXMoZW1haWwpKSByZXR1cm4gZmFsc2U7XHJcbiAgICAgIGNvbnN0IGxhYmVsID0gdGhpcy5jb250YWN0TGFiZWwoY29udGFjdCkudG9Mb3dlckNhc2UoKTtcclxuICAgICAgcmV0dXJuIGxhYmVsLmluY2x1ZGVzKHF1ZXJ5KSB8fCBlbWFpbC5pbmNsdWRlcyhxdWVyeSk7XHJcbiAgICB9KS5zbGljZSgwLCA2KTtcclxuICB9XHJcblxyXG4gIGNvbnRhY3RMYWJlbChjb250YWN0OiBDb250YWN0KTogc3RyaW5nIHtcclxuICAgIHJldHVybiBnZXRDb250YWN0RGlzcGxheU5hbWUoY29udGFjdCk7XHJcbiAgfVxyXG5cclxuICBhZGRDb250YWN0KGNvbnRhY3Q6IENvbnRhY3QpOiB2b2lkIHtcclxuICAgIGlmICghY29udGFjdC5lbWFpbCkgcmV0dXJuO1xyXG4gICAgdGhpcy5wZW9wbGVRdWVyeSA9ICcnO1xyXG4gICAgdGhpcy5hZGRNZW1iZXIoY29udGFjdC5lbWFpbCk7XHJcbiAgfVxyXG5cclxuICBhZGRNZW1iZXIoZW1haWw6IHN0cmluZyk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhZW1haWwudHJpbSgpKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLmFkZE1lbWJlcih0aGlzLnRpY2tldC5waywgZW1haWwudHJpbSgpKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGFkZCB0aGF0IHBlcnNvbi4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICByZW1vdmVNZW1iZXIoZW1haWw6IHN0cmluZyk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMudGlja2V0cy5yZW1vdmVNZW1iZXIodGhpcy50aWNrZXQucGssIGVtYWlsKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IHJlbW92ZSB0aGF0IHBlcnNvbi4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBncm93Q29tcG9zZXIoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBhcmVhID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxUZXh0QXJlYUVsZW1lbnQ7XHJcbiAgICBhcmVhLnN0eWxlLmhlaWdodCA9ICdhdXRvJztcclxuICAgIGFyZWEuc3R5bGUuaGVpZ2h0ID0gTWF0aC5taW4oYXJlYS5zY3JvbGxIZWlnaHQsIDE0MCkgKyAncHgnO1xyXG4gIH1cclxuXHJcbiAgdmlld0ZpbGUoZmlsZUlkOiBzdHJpbmcsIGZpbGVuYW1lPzogc3RyaW5nKTogdm9pZCB7XHJcbiAgICBjb25zdCBvcGVuID0gKHVybDogc3RyaW5nKSA9PiB7XHJcbiAgICAgIGlmICghdXJsKSByZXR1cm47XHJcbiAgICAgIHRoaXMudmlld2VyVXJsID0gdXJsO1xyXG4gICAgICB0aGlzLmxpZ2h0Ym94T3Blbi5lbWl0KHVybCk7XHJcbiAgICB9O1xyXG4gICAgY29uc3QgcmVhZHkgPSB0aGlzLnByZXZpZXcoZmlsZUlkKTtcclxuICAgIGlmIChyZWFkeSkge1xyXG4gICAgICBvcGVuKHJlYWR5KTtcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgdGhpcy50aWNrZXRzLmZpbGVEYXRhVXJsKGZpbGVJZCkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVybCkgPT4ge1xyXG4gICAgICAgIHRoaXMucHJldmlld3Muc2V0KGZpbGVJZCwgdXJsKTtcclxuICAgICAgICBvcGVuKHVybCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3Qgb3BlbiB0aGF0IGltYWdlLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGJhY2soKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3JlLmNsb3NlVGlja2V0KCk7XHJcbiAgfVxyXG5cclxuICBvbkNvbW1lbnRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIWlucHV0LmZpbGVzPy5sZW5ndGgpIHJldHVybjtcclxuICAgIHRoaXMuY29tbWVudEZpbGVzID0gWy4uLnRoaXMuY29tbWVudEZpbGVzLCAuLi5BcnJheS5mcm9tKGlucHV0LmZpbGVzKV07XHJcbiAgICBpbnB1dC52YWx1ZSA9ICcnO1xyXG4gIH1cclxuXHJcbiAgb25UaWNrZXRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICFpbnB1dC5maWxlcz8ubGVuZ3RoKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IEFycmF5LmZyb20oaW5wdXQuZmlsZXMpO1xyXG4gICAgaW5wdXQudmFsdWUgPSAnJztcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMudXBsb2FkRmlsZXMoZmlsZXMpLnBpcGUoXHJcbiAgICAgIHN3aXRjaE1hcCgodXBsb2FkZWQpID0+IHRoaXMudGlja2V0cy5hZGRBdHRhY2htZW50cyh0aGlzLnRpY2tldCEucGssIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgYWRkIHRob3NlIGZpbGVzIHRvIHRoZSB0aWNrZXQuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgaW5pdGlhbHModXNlcjogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IHBhcnRzID0gKHVzZXIgfHwgJz8nKS5zcGxpdCgvW1xccy5AXSsvKS5maWx0ZXIoQm9vbGVhbik7XHJcbiAgICByZXR1cm4gKChwYXJ0c1swXT8uWzBdIHx8ICcnKSArIChwYXJ0c1sxXT8uWzBdIHx8ICcnKSkudG9VcHBlckNhc2UoKSB8fCAnPyc7XHJcbiAgfVxyXG5cclxuICByZWxhdGl2ZVRpbWUodmFsdWU6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICBjb25zdCB0aGVuID0gbmV3IERhdGUodmFsdWUpLmdldFRpbWUoKTtcclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKHRoZW4pKSByZXR1cm4gJyc7XHJcbiAgICBjb25zdCBtaW5zID0gTWF0aC5tYXgoMCwgTWF0aC5yb3VuZCgoRGF0ZS5ub3coKSAtIHRoZW4pIC8gNjAwMDApKTtcclxuICAgIGlmIChtaW5zIDwgMSkgcmV0dXJuICdub3cnO1xyXG4gICAgaWYgKG1pbnMgPCA2MCkgcmV0dXJuIGAke21pbnN9bSBhZ29gO1xyXG4gICAgY29uc3QgaG91cnMgPSBNYXRoLnJvdW5kKG1pbnMgLyA2MCk7XHJcbiAgICBpZiAoaG91cnMgPCAyNCkgcmV0dXJuIGAke2hvdXJzfWggYWdvYDtcclxuICAgIGNvbnN0IGRheXMgPSBNYXRoLnJvdW5kKGhvdXJzIC8gMjQpO1xyXG4gICAgcmV0dXJuIGAke2RheXN9ZCBhZ29gO1xyXG4gIH1cclxuXHJcbiAgY2FuUmVtb3ZlU3VidGFzayhpdGVtOiBUaWNrZXRTdWJ0YXNrKTogYm9vbGVhbiB7XHJcbiAgICBjb25zdCBtaW5lID0gKHRoaXMudGlja2V0cy5hY3RvciB8fCAnJykudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgICByZXR1cm4gISFtaW5lICYmIG1pbmUgPT09IChpdGVtLmFkZGVkX2J5IHx8ICcnKS50cmltKCkudG9Mb3dlckNhc2UoKTtcclxuICB9XHJcblxyXG4gIHJlbW92ZVN1YnRhc2soaXRlbTogVGlja2V0U3VidGFzayk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhdGhpcy5jYW5SZW1vdmVTdWJ0YXNrKGl0ZW0pKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLnJlbW92ZVN1YnRhc2sodGhpcy50aWNrZXQucGssIGl0ZW0uaWQpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgcmVtb3ZlIHRoYXQgc3VidGFzay4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBidWJibGVDb2xvcih1c2VyOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgY29uc3QgY29sb3JzID0gWycjMGQyNTQwJywgJyMxZDRlM2EnLCAnIzRhMmM0YScsICcjM2QzYTFmJywgJyMxZTNhNWYnLCAnIzNhMmExYScsICcjMjQzMDQ0JywgJyMxMjM0M2InXTtcclxuICAgIGxldCBoYXNoID0gMDtcclxuICAgIGZvciAoY29uc3QgY2ggb2YgdXNlciB8fCAnPycpIGhhc2ggPSAoaGFzaCAqIDMzICsgY2guY2hhckNvZGVBdCgwKSkgPj4+IDA7XHJcbiAgICByZXR1cm4gY29sb3JzW2hhc2ggJSBjb2xvcnMubGVuZ3RoXTtcclxuICB9XHJcblxyXG4gIG9uVGV4dChwYXlsb2FkOiBNZXNzYWdlVGV4dFBheWxvYWQpOiB2b2lkIHtcclxuICAgIHRoaXMucG9zdE1lc3NhZ2UocGF5bG9hZC50ZXh0LCBbXSk7XHJcbiAgfVxyXG5cclxuICBvbkZpbGVzKHBheWxvYWQ6IE1lc3NhZ2VQYXlsb2FkKTogdm9pZCB7XHJcbiAgICB0aGlzLnBvc3RNZXNzYWdlKHBheWxvYWQudGV4dCwgcGF5bG9hZC5maWxlcyk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIHBvc3RNZXNzYWdlKHRleHQ6IHN0cmluZywgZmlsZXM6IEZpbGVbXSk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCB0aGlzLmJ1c3kpIHJldHVybjtcclxuICAgIGNvbnN0IGJvZHkgPSAodGV4dCB8fCAnJykudHJpbSgpO1xyXG4gICAgaWYgKCFib2R5ICYmIGZpbGVzLmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy51cGxvYWRGaWxlcyhmaWxlcykucGlwZShcclxuICAgICAgc3dpdGNoTWFwKCh1cGxvYWRlZCkgPT4gdGhpcy50aWNrZXRzLmFkZENvbW1lbnQodGhpcy50aWNrZXQhLnBrLCBib2R5LCB1cGxvYWRlZCkpLFxyXG4gICAgKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4ge1xyXG4gICAgICAgIHRoaXMudGlja2V0ID0gdXBkYXRlZDtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRJbWFnZVByZXZpZXdzKHVwZGF0ZWQpO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKCkgPT4ge1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSAnQ291bGQgbm90IHBvc3QgdGhhdCBtZXNzYWdlLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGlzSW1hZ2UoZmlsZW5hbWU/OiBzdHJpbmcpOiBib29sZWFuIHtcclxuICAgIHJldHVybiAhIWZpbGVuYW1lICYmIC9cXC4ocG5nfGpwZT9nfGdpZnxibXB8d2VicHxzdmd8aWNvfHRpZmY/KSQvaS50ZXN0KGZpbGVuYW1lKTtcclxuICB9XHJcblxyXG4gIHByZXZpZXcoZmlsZUlkOiBzdHJpbmcpOiBzdHJpbmcgfCBudWxsIHtcclxuICAgIHJldHVybiB0aGlzLnByZXZpZXdzLmdldChmaWxlSWQpIHx8IG51bGw7XHJcbiAgfVxyXG5cclxuICBkb3dubG9hZChmaWxlSWQ6IHN0cmluZywgZmlsZW5hbWU/OiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIHRoaXMudGlja2V0cy5kb3dubG9hZEZpbGUoZmlsZUlkLCBmaWxlbmFtZSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWRJbWFnZVByZXZpZXdzKHRpY2tldDogTGlua2VkVGlja2V0KTogdm9pZCB7XHJcbiAgICBjb25zdCBmaWxlcyA9IFtcclxuICAgICAgLi4uKHRpY2tldC5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICAgIC4uLih0aWNrZXQuc2VydmljZV9jb21tZW50cyB8fCBbXSkuZmxhdE1hcCgobWVzc2FnZSkgPT4gbWVzc2FnZS5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICBdO1xyXG4gICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XHJcbiAgICAgIGlmICghZmlsZS5maWxlX2lkIHx8ICF0aGlzLmlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgfHwgdGhpcy5wcmV2aWV3cy5oYXMoZmlsZS5maWxlX2lkKSkgY29udGludWU7XHJcbiAgICAgIHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgJycpO1xyXG4gICAgICB0aGlzLnRpY2tldHMuZmlsZURhdGFVcmwoZmlsZS5maWxlX2lkKS5zdWJzY3JpYmUoe1xyXG4gICAgICAgIG5leHQ6ICh1cmwpID0+IHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgdXJsKSxcclxuICAgICAgICBlcnJvcjogKCkgPT4gdGhpcy5wcmV2aWV3cy5kZWxldGUoZmlsZS5maWxlX2lkKSxcclxuICAgICAgfSk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWQocmVmOiBzdHJpbmcsIHNpbGVudCA9IGZhbHNlKTogdm9pZCB7XHJcbiAgICBpZiAoIXNpbGVudCkge1xyXG4gICAgICB0aGlzLmxvYWRpbmcgPSB0cnVlO1xyXG4gICAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICAgIHRoaXMudGlja2V0ID0gbnVsbDtcclxuICAgIH1cclxuICAgIHRoaXMudGlja2V0cy5nZXRUaWNrZXQocmVmKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodGlja2V0KSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB0aWNrZXQ7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkSW1hZ2VQcmV2aWV3cyh0aWNrZXQpO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKCkgPT4ge1xyXG4gICAgICAgIHRoaXMubG9hZGluZyA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSBgQ291bGQgbm90IG9wZW4gJHtyZWZ9LmA7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcbn1cclxuIl19