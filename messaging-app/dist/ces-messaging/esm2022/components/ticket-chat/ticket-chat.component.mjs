import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import { MessageInputComponent } from '../message-input/message-input.component';
import { getContactDisplayName } from '../../models/messaging.models';
import { dragHasFiles, filesFromClipboard } from '../../utils/clipboard-files';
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
    dropHover = false;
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
        this.stopLive = this.tickets.connectLive((event) => {
            if (event.ticket_ref === this.ticketRef)
                this.load(event.ticket_ref, true);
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
    onPaste(event) {
        const target = event.target;
        if (target?.closest('textarea, input'))
            return;
        const files = filesFromClipboard(event);
        if (!files.length)
            return;
        event.preventDefault();
        this.takeFiles(files);
    }
    onDragOver(event) {
        if (!dragHasFiles(event))
            return;
        event.preventDefault();
        if (event.dataTransfer)
            event.dataTransfer.dropEffect = 'copy';
        this.dropHover = true;
    }
    onDragLeave(event) {
        const next = event.relatedTarget;
        if (next && event.currentTarget.contains(next))
            return;
        this.dropHover = false;
    }
    onDrop(event) {
        if (!dragHasFiles(event))
            return;
        event.preventDefault();
        this.dropHover = false;
        this.takeFiles(Array.from(event.dataTransfer?.files || []));
    }
    takeFiles(files) {
        if (!files.length || !this.ticket)
            return;
        if (this.pane === 'chat') {
            this.postMessage('', files);
            return;
        }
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
                this.error = 'Could not add those files.';
            },
        });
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
    <div
      class="ticket-chat"
      [class.drop-hover]="dropHover"
      (paste)="onPaste($event)"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
      (wheel)="$event.stopPropagation()"
    >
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
        [showTicketPicker]="false"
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
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "component", type: MessageInputComponent, selector: "app-message-input", inputs: ["conversationId", "replyTo", "enableMentions", "mentionOptions", "showTicketPicker"], outputs: ["messageSent", "messageWithFiles", "replyCancelled"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-chat', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MessageInputComponent], template: `
    <div
      class="ticket-chat"
      [class.drop-hover]="dropHover"
      (paste)="onPaste($event)"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
      (wheel)="$event.stopPropagation()"
    >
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
        [showTicketPicker]="false"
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
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketLinkService }], propDecorators: { lightboxOpen: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWNoYXQuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vLi4vc3JjL2xpYi9jb21wb25lbnRzL3RpY2tldC1jaGF0L3RpY2tldC1jaGF0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBcUIsTUFBTSxFQUFFLE1BQU0sZUFBZSxDQUFDO0FBQ25GLE9BQU8sRUFBRSxZQUFZLEVBQUUsTUFBTSxpQkFBaUIsQ0FBQztBQUMvQyxPQUFPLEVBQUUsV0FBVyxFQUFFLE1BQU0sZ0JBQWdCLENBQUM7QUFDN0MsT0FBTyxFQUFFLGFBQWEsRUFBRSxNQUFNLHdCQUF3QixDQUFDO0FBQ3ZELE9BQU8sRUFBRSxlQUFlLEVBQUUsTUFBTSwwQkFBMEIsQ0FBQztBQUMzRCxPQUFPLEVBQUUsWUFBWSxFQUFFLFNBQVMsRUFBRSxNQUFNLE1BQU0sQ0FBQztBQUMvQyxPQUFPLEVBQUUscUJBQXFCLEVBQXNDLE1BQU0sMENBQTBDLENBQUM7QUFFckgsT0FBTyxFQUFXLHFCQUFxQixFQUFFLE1BQU0sK0JBQStCLENBQUM7QUFDL0UsT0FBTyxFQUFFLFlBQVksRUFBRSxrQkFBa0IsRUFBRSxNQUFNLDZCQUE2QixDQUFDOzs7Ozs7OztBQUcvRTs7O0dBR0c7QUEyVkgsTUFBTSxPQUFPLG1CQUFtQjtJQXVCcEI7SUFDQTtJQXZCQSxZQUFZLEdBQUcsSUFBSSxZQUFZLEVBQVUsQ0FBQztJQUNwRCxTQUFTLEdBQUcsRUFBRSxDQUFDO0lBQ2YsTUFBTSxHQUF3QixJQUFJLENBQUM7SUFDbkMsT0FBTyxHQUFHLEtBQUssQ0FBQztJQUNoQixJQUFJLEdBQUcsS0FBSyxDQUFDO0lBQ2IsS0FBSyxHQUFHLEVBQUUsQ0FBQztJQUNYLEtBQUssR0FBRyxFQUFFLENBQUM7SUFDWCxZQUFZLEdBQVcsRUFBRSxDQUFDO0lBQzFCLFlBQVksR0FBRyxFQUFFLENBQUM7SUFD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Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7R0ErSlQsdTlLQWhLUyxZQUFZLCtQQUFFLFdBQVcseWdDQUFFLGFBQWEsbUxBQUUsZUFBZSw0SUFBRSxxQkFBcUI7OzRGQXVWL0UsbUJBQW1CO2tCQTFWL0IsU0FBUzsrQkFDRSxpQkFBaUIsY0FDZixJQUFJLFdBQ1AsQ0FBQyxZQUFZLEVBQUUsV0FBVyxFQUFFLGFBQWEsRUFBRSxlQUFlLEVBQUUscUJBQXFCLENBQUMsWUFDakY7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQStKVDswSEF3TFMsWUFBWTtzQkFBckIsTUFBTSIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IENvbXBvbmVudCwgRXZlbnRFbWl0dGVyLCBPbkRlc3Ryb3ksIE9uSW5pdCwgT3V0cHV0IH0gZnJvbSAnQGFuZ3VsYXIvY29yZSc7XHJcbmltcG9ydCB7IENvbW1vbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2NvbW1vbic7XHJcbmltcG9ydCB7IEZvcm1zTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvZm9ybXMnO1xyXG5pbXBvcnQgeyBNYXRJY29uTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvbWF0ZXJpYWwvaWNvbic7XHJcbmltcG9ydCB7IE1hdEJ1dHRvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2J1dHRvbic7XHJcbmltcG9ydCB7IFN1YnNjcmlwdGlvbiwgc3dpdGNoTWFwIH0gZnJvbSAncnhqcyc7XHJcbmltcG9ydCB7IE1lc3NhZ2VJbnB1dENvbXBvbmVudCwgTWVzc2FnZVBheWxvYWQsIE1lc3NhZ2VUZXh0UGF5bG9hZCB9IGZyb20gJy4uL21lc3NhZ2UtaW5wdXQvbWVzc2FnZS1pbnB1dC5jb21wb25lbnQnO1xyXG5pbXBvcnQgeyBNZXNzYWdpbmdTdG9yZVNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy9tZXNzYWdpbmctc3RvcmUuc2VydmljZSc7XHJcbmltcG9ydCB7IENvbnRhY3QsIGdldENvbnRhY3REaXNwbGF5TmFtZSB9IGZyb20gJy4uLy4uL21vZGVscy9tZXNzYWdpbmcubW9kZWxzJztcclxuaW1wb3J0IHsgZHJhZ0hhc0ZpbGVzLCBmaWxlc0Zyb21DbGlwYm9hcmQgfSBmcm9tICcuLi8uLi91dGlscy9jbGlwYm9hcmQtZmlsZXMnO1xyXG5pbXBvcnQgeyBMaW5rZWRUaWNrZXQsIFRpY2tldExpbmtTZXJ2aWNlLCBUaWNrZXRTdWJ0YXNrIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvdGlja2V0LWxpbmsuc2VydmljZSc7XHJcblxyXG4vKipcclxuICogVGlja2V0IG9wZW5lZCBmcm9tIHRoZSB3ZWJ2aWV3IGNoYXQuIFRoZSBzYW1lIHBlcnNvbiBjYW4gcmVhZCBpdCxcclxuICogYWRkIGEgc2VydmljZSBjb21tZW50ICh3aXRoIGZpbGVzKSwgYW5kIGFkZCBmaWxlcyB0byB0aGUgdGlja2V0LlxyXG4gKi9cclxuQENvbXBvbmVudCh7XHJcbiAgc2VsZWN0b3I6ICdhcHAtdGlja2V0LWNoYXQnLFxyXG4gIHN0YW5kYWxvbmU6IHRydWUsXHJcbiAgaW1wb3J0czogW0NvbW1vbk1vZHVsZSwgRm9ybXNNb2R1bGUsIE1hdEljb25Nb2R1bGUsIE1hdEJ1dHRvbk1vZHVsZSwgTWVzc2FnZUlucHV0Q29tcG9uZW50XSxcclxuICB0ZW1wbGF0ZTogYFxyXG4gICAgPGRpdlxyXG4gICAgICBjbGFzcz1cInRpY2tldC1jaGF0XCJcclxuICAgICAgW2NsYXNzLmRyb3AtaG92ZXJdPVwiZHJvcEhvdmVyXCJcclxuICAgICAgKHBhc3RlKT1cIm9uUGFzdGUoJGV2ZW50KVwiXHJcbiAgICAgIChkcmFnb3Zlcik9XCJvbkRyYWdPdmVyKCRldmVudClcIlxyXG4gICAgICAoZHJhZ2xlYXZlKT1cIm9uRHJhZ0xlYXZlKCRldmVudClcIlxyXG4gICAgICAoZHJvcCk9XCJvbkRyb3AoJGV2ZW50KVwiXHJcbiAgICAgICh3aGVlbCk9XCIkZXZlbnQuc3RvcFByb3BhZ2F0aW9uKClcIlxyXG4gICAgPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWhlYWRlclwiPlxyXG4gICAgICAgIDxidXR0b24gbWF0LWljb24tYnV0dG9uIHR5cGU9XCJidXR0b25cIiAoY2xpY2spPVwiYmFjaygpXCIgdGl0bGU9XCJCYWNrXCI+XHJcbiAgICAgICAgICA8bWF0LWljb24+YXJyb3dfYmFjazwvbWF0LWljb24+XHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1oZWFkaW5nXCI+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInRpY2tldC1yZWZcIj57eyB0aWNrZXRSZWYgfHwgJ1RpY2tldCcgfX08L3NwYW4+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInRpY2tldC1zdGF0dXNcIiAqbmdJZj1cInRpY2tldFwiPnt7IHRpY2tldC50aWNrZXRfc3RhdHVzIH19PC9zcGFuPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxuZy1jb250YWluZXIgKm5nSWY9XCJ0aWNrZXQ7IGVsc2UgdGlja2V0U3RhdGVcIj5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC10YWJzXCI+XHJcbiAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgW2NsYXNzLmFjdGl2ZV09XCJwYW5lID09PSAnZGV0YWlscydcIiAoY2xpY2spPVwicGFuZSA9ICdkZXRhaWxzJ1wiPkRldGFpbHM8L2J1dHRvbj5cclxuICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBbY2xhc3MuYWN0aXZlXT1cInBhbmUgPT09ICdjaGF0J1wiIChjbGljayk9XCJwYW5lID0gJ2NoYXQnXCI+Q2hhdDwvYnV0dG9uPlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtYm9keVwiICpuZ0lmPVwicGFuZSA9PT0gJ2RldGFpbHMnXCI+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbWV0YVwiPlxyXG4gICAgICAgICAge3sgdGlja2V0LnR5cGUgfX08bmctY29udGFpbmVyICpuZ0lmPVwidGlja2V0LnR5cGVfZGV0YWlsICYmIHRpY2tldC50eXBlX2RldGFpbCAhPT0gJ04vQSdcIj4g4oCUIHt7IHRpY2tldC50eXBlX2RldGFpbCB9fTwvbmctY29udGFpbmVyPlxyXG4gICAgICAgICAgwrcge3sgdGlja2V0LmRlcGFydG1lbnQgfX0gwrcge3sgdGlja2V0LnBsYXRmb3JtIH19XHJcbiAgICAgICAgPC9wPlxyXG4gICAgICAgIDxwIGNsYXNzPVwidGlja2V0LWNvbW1lbnRzXCIgKm5nSWY9XCJ0aWNrZXQuY29tbWVudHNcIj57eyB0aWNrZXQuY29tbWVudHMgfX08L3A+XHJcblxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJzZWN0aW9uLXRpdGxlXCI+XHJcbiAgICAgICAgICA8c3Bhbj5BdHRhY2htZW50cyAoe3sgdGlja2V0LmF0dGFjaG1lbnRzPy5sZW5ndGggfHwgMCB9fSk8L3NwYW4+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInRleHQtYnRuXCIgKGNsaWNrKT1cInRpY2tldEZpbGVJbnB1dC5jbGljaygpXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5BZGQgZmlsZXM8L2J1dHRvbj5cclxuICAgICAgICAgIDxpbnB1dCAjdGlja2V0RmlsZUlucHV0IHR5cGU9XCJmaWxlXCIgbXVsdGlwbGUgaGlkZGVuIChjaGFuZ2UpPVwib25UaWNrZXRGaWxlcygkZXZlbnQpXCIgLz5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgICA8cCBjbGFzcz1cImVtcHR5XCIgKm5nSWY9XCIhdGlja2V0LmF0dGFjaG1lbnRzPy5sZW5ndGhcIj5ObyBmaWxlcyBvbiB0aGlzIHRpY2tldCB5ZXQuPC9wPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJhdHRhY2gtZ3JpZFwiICpuZ0lmPVwidGlja2V0LmF0dGFjaG1lbnRzPy5sZW5ndGhcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZWRpYS13cmFwcGVyXCIgKm5nRm9yPVwibGV0IGZpbGUgb2YgdGlja2V0LmF0dGFjaG1lbnRzXCI+XHJcbiAgICAgICAgICAgIDxpbWcgKm5nSWY9XCJpc0ltYWdlKGZpbGUuZmlsZW5hbWUpICYmIHByZXZpZXcoZmlsZS5maWxlX2lkKSBhcyBzcmNcIiBbc3JjXT1cInNyY1wiIGNsYXNzPVwibWVkaWEtaW1nXCIgW2FsdF09XCJmaWxlLmZpbGVuYW1lIHx8ICdJbWFnZSdcIiAoY2xpY2spPVwidmlld0ZpbGUoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiIC8+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWxlLWZhbGxiYWNrXCIgKm5nSWY9XCIhaXNJbWFnZShmaWxlLmZpbGVuYW1lKSB8fCAhcHJldmlldyhmaWxlLmZpbGVfaWQpXCI+XHJcbiAgICAgICAgICAgICAgPG1hdC1pY29uPmF0dGFjaF9maWxlPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICA8c3Bhbj57eyBmaWxlLmZpbGVuYW1lIHx8ICdGaWxlJyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJhdHRhY2htZW50LWFjdGlvbnNcIj5cclxuICAgICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiAqbmdJZj1cImlzSW1hZ2UoZmlsZS5maWxlbmFtZSlcIiB0aXRsZT1cIk9wZW4gaW1hZ2VcIiAoY2xpY2spPVwidmlld0ZpbGUoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiPjxtYXQtaWNvbj5vcGVuX2luX2Z1bGw8L21hdC1pY29uPjwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIHRpdGxlPVwiRG93bmxvYWRcIiAoY2xpY2spPVwiZG93bmxvYWQoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiPjxtYXQtaWNvbj5kb3dubG9hZDwvbWF0LWljb24+PC9idXR0b24+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPC9kaXY+XHJcblxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIiBmb3I9XCJ0aWNrZXQtc3RhdHVzXCI+U3RhdHVzPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LXN0YXR1c1wiIFtuZ01vZGVsXT1cInRpY2tldC50aWNrZXRfc3RhdHVzXCIgKG5nTW9kZWxDaGFuZ2UpPVwiY2hhbmdlU3RhdHVzKCRldmVudClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgc3RhdHVzIG9mIHN0YXR1c2VzXCIgW3ZhbHVlXT1cInN0YXR1c1wiPnt7IHN0YXR1cyB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiaGludFwiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgQXdhaXRpbmcgZmVlZGJhY2sgaXMgd2l0aCB0aGUgcGVyc29uIHdobyBsb2dnZWQgdGhpcy4gVGljayB0aGUgc3RlcHMgaWYgeW91IGFyZSBoYXBweSwgb3Igc2VuZCBpdCBiYWNrIHRvIHN1cHBvcnQuXHJcbiAgICAgICAgPC9wPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJyb3ctYWN0aW9uc1wiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJjaGFuZ2VTdGF0dXMoJ0luIFByb2dyZXNzJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlNlbmQgYmFjayB0byBzdXBwb3J0PC9idXR0b24+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInRleHQtYnRuXCIgKGNsaWNrKT1cImNoYW5nZVN0YXR1cygnQ2xvc2VkJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPkNsb3NlIHRpY2tldDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwic2VjdGlvbi10aXRsZVwiPlN1YnRhc2tzPC9kaXY+XHJcbiAgICAgICAgPGxhYmVsIGNsYXNzPVwic3VidGFza1wiICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRpY2tldC5zdWJ0YXNrc1wiPlxyXG4gICAgICAgICAgPGlucHV0IHR5cGU9XCJjaGVja2JveFwiIFtjaGVja2VkXT1cIiEhaXRlbS5kb25lXCIgKGNoYW5nZSk9XCJ0b2dnbGVTdWJ0YXNrKGl0ZW0pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiAvPlxyXG4gICAgICAgICAgPHNwYW4gW2NsYXNzLmRvbmVdPVwiaXRlbS5kb25lXCI+e3sgaXRlbS50aXRsZSB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiAqbmdJZj1cImNhblJlbW92ZVN1YnRhc2soaXRlbSlcIiB0aXRsZT1cIlJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVTdWJ0YXNrKGl0ZW0pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvbGFiZWw+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInN1YnRhc2stYWRkXCI+XHJcbiAgICAgICAgICA8aW5wdXQgY2xhc3M9XCJncm93XCIgWyhuZ01vZGVsKV09XCJzdWJ0YXNrVGl0bGVcIiBwbGFjZWhvbGRlcj1cIkFkZCBhIHN1YnRhc2tcIiBbZGlzYWJsZWRdPVwiYnVzeVwiIC8+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInNlbmQtYnRuXCIgKGNsaWNrKT1cImFkZFN1YnRhc2soKVwiIFtkaXNhYmxlZF09XCJidXN5IHx8ICFzdWJ0YXNrVGl0bGUudHJpbSgpXCIgdGl0bGU9XCJBZGQgc3VidGFza1wiPlxyXG4gICAgICAgICAgICA8bWF0LWljb24+c2VuZDwvbWF0LWljb24+XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5QZW9wbGU8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVyc29uXCIgKm5nSWY9XCJ0aWNrZXQudXNlcl9yZXF1ZXN0ZWRcIj5cclxuICAgICAgICAgIDxzcGFuPnt7IHRpY2tldC51c2VyX3JlcXVlc3RlZCB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicm9sZVwiPkxvZ2dlZCBpdDwvc3Bhbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVyc29uXCIgKm5nSWY9XCJ0aWNrZXQucGVyc29uX3Jlc3BvbnNpYmxlXCI+XHJcbiAgICAgICAgICA8c3Bhbj57eyB0aWNrZXQucGVyc29uX3Jlc3BvbnNpYmxlIH19PC9zcGFuPlxyXG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJyb2xlXCI+QXNzaWduZWU8L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInBlcnNvblwiICpuZ0Zvcj1cImxldCBwZXJzb24gb2YgbWVtYmVyc1wiPlxyXG4gICAgICAgICAgPHNwYW4+e3sgcGVyc29uIH19PC9zcGFuPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJpY29uLWJ0blwiIHRpdGxlPVwiUmVtb3ZlXCIgKGNsaWNrKT1cInJlbW92ZU1lbWJlcihwZXJzb24pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJwZW9wbGUtc2VhcmNoXCI+XHJcbiAgICAgICAgICA8aW5wdXQgY2xhc3M9XCJncm93XCIgWyhuZ01vZGVsKV09XCJwZW9wbGVRdWVyeVwiIHBsYWNlaG9sZGVyPVwiU2VhcmNoIGNvbnRhY3RzIHRvIGFkZFwiIFtkaXNhYmxlZF09XCJidXN5XCIgLz5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiY29udGFjdC1oaXRcIiAqbmdGb3I9XCJsZXQgY29udGFjdCBvZiBjb250YWN0TWF0Y2hlc1wiIChjbGljayk9XCJhZGRDb250YWN0KGNvbnRhY3QpXCI+XHJcbiAgICAgICAgICAgIHt7IGNvbnRhY3QuZW1haWwgfX1cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxkaXYgY2xhc3M9XCJjaGF0LXBhbmVcIiAqbmdJZj1cInBhbmUgPT09ICdjaGF0J1wiPlxyXG4gICAgICAgIDxwIGNsYXNzPVwiZW1wdHlcIiAqbmdJZj1cIiF0aWNrZXQuc2VydmljZV9jb21tZW50cz8ubGVuZ3RoXCI+Tm8gbWVzc2FnZXMgeWV0LjwvcD5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiY2hhdC1yb3dcIiAqbmdGb3I9XCJsZXQgbXNnIG9mIHRpY2tldC5zZXJ2aWNlX2NvbW1lbnRzXCI+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiYXZhdGFyXCIgW3N0eWxlLmJhY2tncm91bmRdPVwiYnViYmxlQ29sb3IobXNnLnVzZXIpXCI+e3sgaW5pdGlhbHMobXNnLnVzZXIpIH19PC9kaXY+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2hhdC1jYXJkXCI+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjaGF0LXRvcFwiPlxyXG4gICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2hhdC1uYW1lXCI+e3sgbXNnLnVzZXIgfX08L3NwYW4+XHJcbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjaGF0LXRpbWVcIj57eyByZWxhdGl2ZVRpbWUobXNnLnRpbWVzdGFtcCkgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2hhdC1idWJibGVcIiBbc3R5bGUuYmFja2dyb3VuZF09XCJidWJibGVDb2xvcihtc2cudXNlcilcIj5cclxuICAgICAgICAgICAgICA8cCAqbmdJZj1cIm1zZy5tZXNzYWdlXCI+e3sgbXNnLm1lc3NhZ2UgfX08L3A+XHJcbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIm1lZGlhLXdyYXBwZXJcIiAqbmdGb3I9XCJsZXQgZmlsZSBvZiBtc2cuYXR0YWNobWVudHNcIj5cclxuICAgICAgICAgICAgICAgIDxpbWdcclxuICAgICAgICAgICAgICAgICAgKm5nSWY9XCJpc0ltYWdlKGZpbGUuZmlsZW5hbWUpICYmIHByZXZpZXcoZmlsZS5maWxlX2lkKSBhcyBzcmNcIlxyXG4gICAgICAgICAgICAgICAgICBbc3JjXT1cInNyY1wiXHJcbiAgICAgICAgICAgICAgICAgIGNsYXNzPVwibWVkaWEtaW1nXCJcclxuICAgICAgICAgICAgICAgICAgW2FsdF09XCJmaWxlLmZpbGVuYW1lIHx8ICdJbWFnZSdcIlxyXG4gICAgICAgICAgICAgICAgICAoY2xpY2spPVwidmlld0ZpbGUoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiXHJcbiAgICAgICAgICAgICAgICAvPlxyXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpbGUtZmFsbGJhY2tcIiAqbmdJZj1cIiFpc0ltYWdlKGZpbGUuZmlsZW5hbWUpIHx8ICFwcmV2aWV3KGZpbGUuZmlsZV9pZClcIj5cclxuICAgICAgICAgICAgICAgICAgPG1hdC1pY29uPmF0dGFjaF9maWxlPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICAgICAgPHNwYW4+e3sgZmlsZS5maWxlbmFtZSB8fCAnRmlsZScgfX08L3NwYW4+XHJcbiAgICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJhdHRhY2htZW50LWFjdGlvbnNcIj5cclxuICAgICAgICAgICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgKm5nSWY9XCJpc0ltYWdlKGZpbGUuZmlsZW5hbWUpXCIgdGl0bGU9XCJPcGVuIGltYWdlXCIgKGNsaWNrKT1cInZpZXdGaWxlKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIj5cclxuICAgICAgICAgICAgICAgICAgICA8bWF0LWljb24+b3Blbl9pbl9mdWxsPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIHRpdGxlPVwiRG93bmxvYWRcIiAoY2xpY2spPVwiZG93bmxvYWQoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiPlxyXG4gICAgICAgICAgICAgICAgICAgIDxtYXQtaWNvbj5kb3dubG9hZDwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGFwcC1tZXNzYWdlLWlucHV0XHJcbiAgICAgICAgKm5nSWY9XCJ0aWNrZXQgJiYgcGFuZSA9PT0gJ2NoYXQnXCJcclxuICAgICAgICBbc2hvd1RpY2tldFBpY2tlcl09XCJmYWxzZVwiXHJcbiAgICAgICAgKG1lc3NhZ2VTZW50KT1cIm9uVGV4dCgkZXZlbnQpXCJcclxuICAgICAgICAobWVzc2FnZVdpdGhGaWxlcyk9XCJvbkZpbGVzKCRldmVudClcIlxyXG4gICAgICA+PC9hcHAtbWVzc2FnZS1pbnB1dD5cclxuICAgICAgPHAgY2xhc3M9XCJlcnJvclwiICpuZ0lmPVwiZXJyb3IgJiYgdGlja2V0XCI+e3sgZXJyb3IgfX08L3A+XHJcbiAgICAgIDwvbmctY29udGFpbmVyPlxyXG4gICAgICA8bmctdGVtcGxhdGUgI3RpY2tldFN0YXRlPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJlbXB0eVwiPnt7IGVycm9yIHx8IChsb2FkaW5nID8gJ0xvYWRpbmcgdGlja2V0Li4uJyA6ICdUaWNrZXQgbm90IGF2YWlsYWJsZS4nKSB9fTwvZGl2PlxyXG4gICAgICA8L25nLXRlbXBsYXRlPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidmlld2VyXCIgKm5nSWY9XCJ2aWV3ZXJVcmxcIiAoY2xpY2spPVwidmlld2VyVXJsID0gJydcIj5cclxuICAgICAgICA8aW1nIFtzcmNdPVwidmlld2VyVXJsXCIgW2FsdF09XCJ2aWV3ZXJOYW1lXCIgKGNsaWNrKT1cIiRldmVudC5zdG9wUHJvcGFnYXRpb24oKVwiIC8+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInZpZXdlci1hY3Rpb25zXCIgKGNsaWNrKT1cIiRldmVudC5zdG9wUHJvcGFnYXRpb24oKVwiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJpY29uLWJ0blwiIHRpdGxlPVwiRG93bmxvYWRcIiAoY2xpY2spPVwiZG93bmxvYWQodmlld2VySWQsIHZpZXdlck5hbWUpXCI+PG1hdC1pY29uPmRvd25sb2FkPC9tYXQtaWNvbj48L2J1dHRvbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiB0aXRsZT1cIkNsb3NlXCIgKGNsaWNrKT1cInZpZXdlclVybCA9ICcnXCI+PG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj48L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcbiAgICA8L2Rpdj5cclxuICBgLFxyXG4gIHN0eWxlczogW2BcclxuICAgIDpob3N0IHsgZGlzcGxheTogYmxvY2s7IGhlaWdodDogMTAwJTsgfVxyXG4gICAgLnRpY2tldC1jaGF0IHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgaGVpZ2h0OiAxMDAlO1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjMDQxMzIyO1xyXG4gICAgICBjb2xvcjogI2Y4ZmFmYztcclxuICAgIH1cclxuICAgIC50aWNrZXQtaGVhZGVyLCAuY29tcG9zZXItcm93LCAuY29tbWVudC10b3AsIC5zZWN0aW9uLXRpdGxlLCAuZmlsZS1yb3cge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBnYXA6IDhweDtcclxuICAgIH1cclxuICAgIC50aWNrZXQtaGVhZGVyIHsgcGFkZGluZzogOHB4IDhweCAwOyB9XHJcbiAgICAudGlja2V0LWhlYWRpbmcgeyBkaXNwbGF5OiBmbGV4OyBmbGV4LWRpcmVjdGlvbjogY29sdW1uOyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC50aWNrZXQtcmVmIHsgZm9udC13ZWlnaHQ6IDcwMDsgfVxyXG4gICAgLnRpY2tldC1zdGF0dXMsIC50aWNrZXQtbWV0YSwgLmVtcHR5LCAuY29tbWVudC10b3Agc3BhbjpsYXN0LWNoaWxkIHsgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC42KTsgZm9udC1zaXplOiAxMnB4OyB9XHJcbiAgICAudGlja2V0LWJvZHkgeyBmbGV4OiAxOyBvdmVyZmxvdzogYXV0bzsgcGFkZGluZzogMTJweCAxNnB4IDIwcHg7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IGdhcDogMTBweDsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAudGlja2V0LWNvbW1lbnRzLCAuY29tbWVudCBwIHtcclxuICAgICAgbWFyZ2luOiA2cHggMCAwO1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7XHJcbiAgICAgIG92ZXJmbG93LXdyYXA6IGFueXdoZXJlO1xyXG4gICAgICB3b3JkLWJyZWFrOiBicmVhay13b3JkO1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIG1heC13aWR0aDogMTAwJTtcclxuICAgIH1cclxuICAgIC5zZWN0aW9uLXRpdGxlIHsganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOyBtYXJnaW4tdG9wOiA4cHg7IGZvbnQtc2l6ZTogMTJweDsgZm9udC13ZWlnaHQ6IDcwMDsgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTsgbGV0dGVyLXNwYWNpbmc6IDAuMDRlbTsgfVxyXG4gICAgLnRleHQtYnRuLCAuZmlsZS1yb3csIC5pY29uLWJ0biwgLnNlbmQtYnRuLCAucGVuZGluZyBidXR0b24ge1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogIzdkZDNmYztcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG4gICAgLmF0dGFjaC1ncmlkIHsgZGlzcGxheTogZmxleDsgZmxleC13cmFwOiB3cmFwOyBnYXA6IDhweDsgfVxyXG4gICAgLmZpbGUtbmFtZSB7IGZsZXg6IDE7IG1pbi13aWR0aDogMDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC50aWNrZXQtdGFicyB7IGRpc3BsYXk6IGZsZXg7IGdhcDogNnB4OyBwYWRkaW5nOiA4cHggMTJweCAwOyB9XHJcbiAgICAudGlja2V0LXRhYnMgYnV0dG9uIHtcclxuICAgICAgYm9yZGVyOiAwOyBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDsgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC42NSk7XHJcbiAgICAgIGJvcmRlci1ib3R0b206IDJweCBzb2xpZCB0cmFuc3BhcmVudDsgcGFkZGluZzogOHB4IDEwcHg7IGN1cnNvcjogcG9pbnRlcjsgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgIH1cclxuICAgIC50aWNrZXQtdGFicyBidXR0b24uYWN0aXZlIHsgY29sb3I6ICNmZmY7IGJvcmRlci1ib3R0b20tY29sb3I6ICM3ZmI0ZmY7IH1cclxuICAgIC5jaGF0LXBhbmUgeyBmbGV4OiAxOyBvdmVyZmxvdzogYXV0bzsgcGFkZGluZzogMTJweDsgZGlzcGxheTogZmxleDsgZmxleC1kaXJlY3Rpb246IGNvbHVtbjsgZ2FwOiAxMnB4OyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC5jaGF0LXJvdyB7IGRpc3BsYXk6IGZsZXg7IGdhcDogOHB4OyBhbGlnbi1pdGVtczogZmxleC1zdGFydDsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAuYXZhdGFyIHtcclxuICAgICAgd2lkdGg6IDMycHg7IGhlaWdodDogMzJweDsgYm9yZGVyLXJhZGl1czogNTAlOyBmbGV4OiAwIDAgYXV0bztcclxuICAgICAgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDsgZm9udC13ZWlnaHQ6IDcwMDsgY29sb3I6ICNmZmY7XHJcbiAgICB9XHJcbiAgICAuY2hhdC1jYXJkIHsgZmxleDogMCAxIGF1dG87IG1heC13aWR0aDogY2FsYygxMDAlIC0gNDBweCk7IG1pbi13aWR0aDogMDsgfVxyXG4gICAgLmNoYXQtdG9wIHsgZGlzcGxheTogZmxleDsgZ2FwOiA4cHg7IGFsaWduLWl0ZW1zOiBiYXNlbGluZTsgbWFyZ2luLWJvdHRvbTogNHB4OyB9XHJcbiAgICAuY2hhdC1uYW1lIHsgZm9udC1zaXplOiAxMnB4OyBmb250LXdlaWdodDogNzAwOyBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsgfVxyXG4gICAgLmNoYXQtdGltZSB7IGZvbnQtc2l6ZTogMTFweDsgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC41NSk7IHdoaXRlLXNwYWNlOiBub3dyYXA7IH1cclxuICAgIC50aWNrZXQtYm9keSwgLmNoYXQtcGFuZSB7IG92ZXJzY3JvbGwtYmVoYXZpb3I6IGNvbnRhaW47IH1cclxuICAgIC5jaGF0LWNhcmQgeyBmbGV4OiAwIDEgYXV0bzsgbWF4LXdpZHRoOiBjYWxjKDEwMCUgLSA0MHB4KTsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAuY2hhdC1idWJibGUge1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtYmxvY2s7XHJcbiAgICAgIHdpZHRoOiBmaXQtY29udGVudDtcclxuICAgICAgbWF4LXdpZHRoOiAxMDAlO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAxNnB4OyBwYWRkaW5nOiAxMHB4IDEycHg7XHJcbiAgICB9XHJcbiAgICAuY2hhdC1idWJibGUgcCB7IG1hcmdpbjogMDsgd2hpdGUtc3BhY2U6IHByZS13cmFwOyBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsgd29yZC1icmVhazogYnJlYWstd29yZDsgfVxyXG4gICAgLnN1YnRhc2stYWRkIHsgcG9zaXRpb246IHJlbGF0aXZlOyB9XHJcbiAgICAuc3VidGFzay1hZGQgLmdyb3cgeyB3aWR0aDogMTAwJTsgcGFkZGluZy1yaWdodDogMzZweDsgfVxyXG4gICAgLnN1YnRhc2stYWRkIC5zZW5kLWJ0biB7XHJcbiAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTsgcmlnaHQ6IDRweDsgdG9wOiA1MCU7IHRyYW5zZm9ybTogdHJhbnNsYXRlWSgtNTAlKTtcclxuICAgICAgd2lkdGg6IDI4cHg7IGhlaWdodDogMjhweDtcclxuICAgIH1cclxuICAgIC5tZWRpYS13cmFwcGVyIHtcclxuICAgICAgcG9zaXRpb246IHJlbGF0aXZlOyB3aWR0aDogMjIwcHg7IG1heC13aWR0aDogMTAwJTsgaGVpZ2h0OiAxNjBweDsgbWFyZ2luLXRvcDogNnB4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7IG92ZXJmbG93OiBoaWRkZW47IGJhY2tncm91bmQ6ICMwYjFjMzA7XHJcbiAgICB9XHJcbiAgICAuYXR0YWNoLWdyaWQgLm1lZGlhLXdyYXBwZXIgeyB3aWR0aDogMjAwcHg7IGhlaWdodDogMTUwcHg7IH1cclxuICAgIC5tZWRpYS1pbWcgeyB3aWR0aDogMTAwJTsgaGVpZ2h0OiAxMDAlOyBvYmplY3QtZml0OiBjb250YWluOyBjdXJzb3I6IHpvb20taW47IGRpc3BsYXk6IGJsb2NrOyB9XHJcbiAgICAuZHJvcC1ob3ZlciB7IG91dGxpbmU6IDJweCBkYXNoZWQgcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjcpOyBvdXRsaW5lLW9mZnNldDogLTZweDsgfVxyXG4gICAgLmZpbGUtZmFsbGJhY2sgeyBkaXNwbGF5OiBmbGV4OyBhbGlnbi1pdGVtczogY2VudGVyOyBnYXA6IDZweDsgaGVpZ2h0OiAxMDAlOyBwYWRkaW5nOiA4cHg7IGJveC1zaXppbmc6IGJvcmRlci1ib3g7IH1cclxuICAgIC5hdHRhY2htZW50LWFjdGlvbnMge1xyXG4gICAgICBwb3NpdGlvbjogYWJzb2x1dGU7IHRvcDogNnB4OyByaWdodDogNnB4OyBkaXNwbGF5OiBmbGV4OyBnYXA6IDRweDtcclxuICAgIH1cclxuICAgIC5hdHRhY2htZW50LWFjdGlvbnMgYnV0dG9uIHtcclxuICAgICAgd2lkdGg6IDI4cHg7IGhlaWdodDogMjhweDsgYm9yZGVyOiAwOyBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMCwwLDAsMC41NSk7IGNvbG9yOiAjZmZmOyBkaXNwbGF5OiBpbmxpbmUtZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsganVzdGlmeS1jb250ZW50OiBjZW50ZXI7IGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuICAgIC5hdHRhY2htZW50LWFjdGlvbnMgbWF0LWljb24geyBmb250LXNpemU6IDE2cHg7IHdpZHRoOiAxNnB4OyBoZWlnaHQ6IDE2cHg7IH1cclxuICAgIC5jb21wb3Nlci1yb3cge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4OyBhbGlnbi1pdGVtczogZmxleC1lbmQ7IGdhcDogNHB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMSk7IGJvcmRlci1yYWRpdXM6IDI0cHg7IHBhZGRpbmc6IDRweCA0cHggNHB4IDEycHg7XHJcbiAgICB9XHJcbiAgICAubWVzc2FnZS10ZXh0YXJlYSB7XHJcbiAgICAgIGZsZXg6IDE7IG1pbi13aWR0aDogMDsgd2lkdGg6IDEwMCU7IG1heC1oZWlnaHQ6IDE0MHB4OyByZXNpemU6IG5vbmU7IG92ZXJmbG93LXg6IGhpZGRlbjtcclxuICAgICAgYm9yZGVyOiAwOyBvdXRsaW5lOiBub25lOyBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDsgY29sb3I6ICNmZmY7IGZvbnQ6IGluaGVyaXQ7IGxpbmUtaGVpZ2h0OiAxLjQ7XHJcbiAgICAgIHdoaXRlLXNwYWNlOiBwcmUtd3JhcDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IHdvcmQtYnJlYWs6IGJyZWFrLXdvcmQ7IHBhZGRpbmc6IDhweCAwO1xyXG4gICAgfVxyXG4gICAgLmNvbXBvc2VyIHsgYm9yZGVyLXRvcDogMXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xMik7IHBhZGRpbmc6IDEwcHggMTJweCAxNHB4OyB9XHJcbiAgICBzZWxlY3QsIC5ncm93LCAucGVvcGxlLXNlYXJjaCBpbnB1dCwgLmNvbXBvc2VyLXJvdyBpbnB1dCB7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBtYXgtd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDhweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsMjU1LDI1NSwwLjE4KTtcclxuICAgICAgYmFja2dyb3VuZDogIzBkMjU0MDtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgfVxyXG4gICAgc2VsZWN0IG9wdGlvbiB7IGNvbG9yOiAjZmZmOyBiYWNrZ3JvdW5kOiAjMGQyNTQwOyB9XHJcbiAgICAuaGludCB7IGZvbnQtc2l6ZTogMTJweDsgY29sb3I6ICNmY2QzNGQ7IG1hcmdpbjogMDsgfVxyXG4gICAgLnJvdy1hY3Rpb25zLCAuc3VidGFzaywgLnBlcnNvbiB7IGRpc3BsYXk6IGZsZXg7IGdhcDogOHB4OyBhbGlnbi1pdGVtczogY2VudGVyOyB9XHJcbiAgICAucGVyc29uIHsganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOyBwYWRkaW5nOiA0cHggMDsgfVxyXG4gICAgLnJvbGUgeyBmb250LXNpemU6IDExcHg7IGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuNTUpOyB9XHJcbiAgICAuc3VidGFzayBzcGFuIHsgZmxleDogMTsgbWluLXdpZHRoOiAwOyBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsgfVxyXG4gICAgLnBlb3BsZS1zZWFyY2gsIC5jb250YWN0LWhpdCB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IGdhcDogNHB4OyB9XHJcbiAgICAuY29udGFjdC1oaXQge1xyXG4gICAgICB0ZXh0LWFsaWduOiBsZWZ0O1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LDI1NSwyNTUsMC4wNik7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcbiAgICAuaW5wdXQtc2hlbGwge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogZmxleC1lbmQ7XHJcbiAgICAgIGdhcDogNHB4O1xyXG4gICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgYm94LXNpemluZzogYm9yZGVyLWJveDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjEpO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAyNHB4O1xyXG4gICAgICBwYWRkaW5nOiA0cHggNHB4IDRweCA4cHg7XHJcbiAgICB9XHJcbiAgICAuaW5wdXQtc2hlbGwgdGV4dGFyZWEge1xyXG4gICAgICBmbGV4OiAxO1xyXG4gICAgICBtaW4td2lkdGg6IDA7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBtYXgtaGVpZ2h0OiAxNDBweDtcclxuICAgICAgcmVzaXplOiBub25lO1xyXG4gICAgICBvdmVyZmxvdy14OiBoaWRkZW47XHJcbiAgICAgIG92ZXJmbG93LXk6IGF1dG87XHJcbiAgICAgIGJvcmRlcjogMDtcclxuICAgICAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBwYWRkaW5nOiA4cHggNHB4O1xyXG4gICAgICBmb250OiBpbmhlcml0O1xyXG4gICAgICBsaW5lLWhlaWdodDogMS40O1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7XHJcbiAgICAgIG92ZXJmbG93LXdyYXA6IGFueXdoZXJlO1xyXG4gICAgICB3b3JkLWJyZWFrOiBicmVhay13b3JkO1xyXG4gICAgfVxyXG4gICAgLnNlbmQtYnRuLCAuaWNvbi1idG4ge1xyXG4gICAgICBmbGV4OiAwIDAgYXV0bztcclxuICAgICAgd2lkdGg6IDM2cHg7XHJcbiAgICAgIGhlaWdodDogMzZweDtcclxuICAgICAgYm9yZGVyOiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LDI1NSwyNTUsMC44NSk7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgfVxyXG4gICAgLnNlbmQtYnRuIG1hdC1pY29uLCAuaWNvbi1idG4gbWF0LWljb24geyBmb250LXNpemU6IDIwcHg7IHdpZHRoOiAyMHB4OyBoZWlnaHQ6IDIwcHg7IH1cclxuICAgIC5wZW5kaW5nIHsgZGlzcGxheTogZmxleDsgZmxleC13cmFwOiB3cmFwOyBnYXA6IDZweDsgbWFyZ2luLWJvdHRvbTogOHB4OyBmb250LXNpemU6IDEycHg7IH1cclxuICAgIC5wZW5kaW5nIHNwYW4geyBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDgpOyBib3JkZXItcmFkaXVzOiA5OTlweDsgcGFkZGluZzogM3B4IDhweDsgbWF4LXdpZHRoOiAxMDAlOyBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsgfVxyXG4gICAgLmVycm9yIHsgY29sb3I6ICNmY2E1YTU7IGZvbnQtc2l6ZTogMTJweDsgbWFyZ2luOiA4cHggMCAwOyB9XHJcbiAgICAuZW1wdHkgeyBwYWRkaW5nOiA0cHggMDsgfVxyXG4gICAgLnZpZXdlciB7XHJcbiAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTtcclxuICAgICAgaW5zZXQ6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMCwwLDAsMC44Mik7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBnYXA6IDhweDtcclxuICAgICAgei1pbmRleDogNTtcclxuICAgIH1cclxuICAgIC52aWV3ZXIgaW1nIHsgbWF4LXdpZHRoOiA5MiU7IG1heC1oZWlnaHQ6IDc1JTsgb2JqZWN0LWZpdDogY29udGFpbjsgfVxyXG4gICAgLnZpZXdlci1hY3Rpb25zIHsgZGlzcGxheTogZmxleDsgZ2FwOiA4cHg7IH1cclxuICAgIDpob3N0IHsgcG9zaXRpb246IHJlbGF0aXZlOyB9XHJcbiAgYF0sXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRDaGF0Q29tcG9uZW50IGltcGxlbWVudHMgT25Jbml0LCBPbkRlc3Ryb3kge1xyXG4gIEBPdXRwdXQoKSBsaWdodGJveE9wZW4gPSBuZXcgRXZlbnRFbWl0dGVyPHN0cmluZz4oKTtcclxuICB0aWNrZXRSZWYgPSAnJztcclxuICB0aWNrZXQ6IExpbmtlZFRpY2tldCB8IG51bGwgPSBudWxsO1xyXG4gIGxvYWRpbmcgPSBmYWxzZTtcclxuICBidXN5ID0gZmFsc2U7XHJcbiAgZXJyb3IgPSAnJztcclxuICBkcmFmdCA9ICcnO1xyXG4gIGNvbW1lbnRGaWxlczogRmlsZVtdID0gW107XHJcbiAgc3VidGFza1RpdGxlID0gJyc7XHJcbiAgcGVvcGxlUXVlcnkgPSAnJztcclxuICBjb250YWN0czogQ29udGFjdFtdID0gW107XHJcbiAgdmlld2VyVXJsID0gJyc7XHJcbiAgdmlld2VyTmFtZSA9ICcnO1xyXG4gIHZpZXdlcklkID0gJyc7XHJcbiAgZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgcGFuZTogJ2RldGFpbHMnIHwgJ2NoYXQnID0gJ2RldGFpbHMnO1xyXG4gIHJlYWRvbmx5IHN0YXR1c2VzID0gWydPcGVuJywgJ0luIFByb2dyZXNzJywgJ0F3YWl0aW5nIEZlZWRiYWNrJywgJ1Jlb3BlbmVkJywgJ0Nsb3NlZCddO1xyXG4gIHByaXZhdGUgcHJldmlld3MgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xyXG4gIHByaXZhdGUgc3ViID0gbmV3IFN1YnNjcmlwdGlvbigpO1xyXG4gIHByaXZhdGUgc3RvcExpdmU6ICgoKSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xyXG5cclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgc3RvcmU6IE1lc3NhZ2luZ1N0b3JlU2VydmljZSxcclxuICAgIHByaXZhdGUgdGlja2V0czogVGlja2V0TGlua1NlcnZpY2UsXHJcbiAgKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3ViLmFkZCh0aGlzLnN0b3JlLmFjdGl2ZVRpY2tldFJlZi5zdWJzY3JpYmUoKHJlZikgPT4ge1xyXG4gICAgICBpZiAoIXJlZiB8fCByZWYgPT09IHRoaXMudGlja2V0UmVmICYmIHRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICAgIHRoaXMudGlja2V0UmVmID0gcmVmO1xyXG4gICAgICB0aGlzLmxvYWQocmVmKTtcclxuICAgIH0pKTtcclxuICAgIHRoaXMuc3RvcExpdmUgPSB0aGlzLnRpY2tldHMuY29ubmVjdExpdmUoKGV2ZW50KSA9PiB7XHJcbiAgICAgIGlmIChldmVudC50aWNrZXRfcmVmID09PSB0aGlzLnRpY2tldFJlZikgdGhpcy5sb2FkKGV2ZW50LnRpY2tldF9yZWYsIHRydWUpO1xyXG4gICAgfSk7XHJcbiAgICB0aGlzLnN1Yi5hZGQodGhpcy5zdG9yZS52aXNpYmxlQ29udGFjdHMuc3Vic2NyaWJlKChyb3dzKSA9PiB7XHJcbiAgICAgIHRoaXMuY29udGFjdHMgPSByb3dzIHx8IFtdO1xyXG4gICAgfSkpO1xyXG4gIH1cclxuXHJcbiAgbmdPbkRlc3Ryb3koKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3BMaXZlPy4oKTtcclxuICAgIHRoaXMuc3ViLnVuc3Vic2NyaWJlKCk7XHJcbiAgfVxyXG5cclxuICBnZXQgYXdhaXRpbmdGZWVkYmFjaygpOiBib29sZWFuIHtcclxuICAgIHJldHVybiAodGhpcy50aWNrZXQ/LnRpY2tldF9zdGF0dXMgfHwgJycpLnRvTG93ZXJDYXNlKCkgPT09ICdhd2FpdGluZyBmZWVkYmFjayc7XHJcbiAgfVxyXG5cclxuICBnZXQgbWVtYmVycygpOiBzdHJpbmdbXSB7XHJcbiAgICBjb25zdCByYXcgPSB0aGlzLnRpY2tldD8udXNlcl9pbmZvcm1hdGlvbj8ubWVtYmVycztcclxuICAgIHJldHVybiBBcnJheS5pc0FycmF5KHJhdykgPyByYXcgOiBbXTtcclxuICB9XHJcblxyXG4gIGNoYW5nZVN0YXR1cyhuZXh0OiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIW5leHQgfHwgbmV4dCA9PT0gdGhpcy50aWNrZXQudGlja2V0X3N0YXR1cykgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy5zZXRTdGF0dXModGhpcy50aWNrZXQucGssIG5leHQpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGNoYW5nZSB0aGUgc3RhdHVzLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGFkZFN1YnRhc2soKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICF0aGlzLnN1YnRhc2tUaXRsZS50cmltKCkpIHJldHVybjtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLnRpY2tldHMuYWRkU3VidGFzayh0aGlzLnRpY2tldC5waywgdGhpcy5zdWJ0YXNrVGl0bGUudHJpbSgpKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuc3VidGFza1RpdGxlID0gJyc7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGFkZCB0aGF0IHN1YnRhc2suJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgdG9nZ2xlU3VidGFzayhpdGVtOiBUaWNrZXRTdWJ0YXNrKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLnNldFN1YnRhc2tEb25lKHRoaXMudGlja2V0LnBrLCBpdGVtLmlkLCAhaXRlbS5kb25lKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IHVwZGF0ZSB0aGF0IHN1YnRhc2suJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGNvbnRhY3RNYXRjaGVzKCk6IENvbnRhY3RbXSB7XHJcbiAgICBjb25zdCBxdWVyeSA9IHRoaXMucGVvcGxlUXVlcnkudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgICBpZiAocXVlcnkubGVuZ3RoIDwgMSkgcmV0dXJuIFtdO1xyXG4gICAgY29uc3QgdGFrZW4gPSBuZXcgU2V0KHRoaXMubWVtYmVycy5tYXAoKGVtYWlsKSA9PiBlbWFpbC50b0xvd2VyQ2FzZSgpKSk7XHJcbiAgICByZXR1cm4gdGhpcy5jb250YWN0cy5maWx0ZXIoKGNvbnRhY3QpID0+IHtcclxuICAgICAgY29uc3QgZW1haWwgPSAoY29udGFjdC5lbWFpbCB8fCAnJykudG9Mb3dlckNhc2UoKTtcclxuICAgICAgaWYgKCFlbWFpbCB8fCB0YWtlbi5oYXMoZW1haWwpKSByZXR1cm4gZmFsc2U7XHJcbiAgICAgIGNvbnN0IGxhYmVsID0gdGhpcy5jb250YWN0TGFiZWwoY29udGFjdCkudG9Mb3dlckNhc2UoKTtcclxuICAgICAgcmV0dXJuIGxhYmVsLmluY2x1ZGVzKHF1ZXJ5KSB8fCBlbWFpbC5pbmNsdWRlcyhxdWVyeSk7XHJcbiAgICB9KS5zbGljZSgwLCA2KTtcclxuICB9XHJcblxyXG4gIGNvbnRhY3RMYWJlbChjb250YWN0OiBDb250YWN0KTogc3RyaW5nIHtcclxuICAgIHJldHVybiBnZXRDb250YWN0RGlzcGxheU5hbWUoY29udGFjdCk7XHJcbiAgfVxyXG5cclxuICBhZGRDb250YWN0KGNvbnRhY3Q6IENvbnRhY3QpOiB2b2lkIHtcclxuICAgIGlmICghY29udGFjdC5lbWFpbCkgcmV0dXJuO1xyXG4gICAgdGhpcy5wZW9wbGVRdWVyeSA9ICcnO1xyXG4gICAgdGhpcy5hZGRNZW1iZXIoY29udGFjdC5lbWFpbCk7XHJcbiAgfVxyXG5cclxuICBhZGRNZW1iZXIoZW1haWw6IHN0cmluZyk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhZW1haWwudHJpbSgpKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLmFkZE1lbWJlcih0aGlzLnRpY2tldC5waywgZW1haWwudHJpbSgpKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IGFkZCB0aGF0IHBlcnNvbi4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICByZW1vdmVNZW1iZXIoZW1haWw6IHN0cmluZyk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMudGlja2V0cy5yZW1vdmVNZW1iZXIodGhpcy50aWNrZXQucGssIGVtYWlsKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IHJlbW92ZSB0aGF0IHBlcnNvbi4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBncm93Q29tcG9zZXIoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBhcmVhID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxUZXh0QXJlYUVsZW1lbnQ7XHJcbiAgICBhcmVhLnN0eWxlLmhlaWdodCA9ICdhdXRvJztcclxuICAgIGFyZWEuc3R5bGUuaGVpZ2h0ID0gTWF0aC5taW4oYXJlYS5zY3JvbGxIZWlnaHQsIDE0MCkgKyAncHgnO1xyXG4gIH1cclxuXHJcbiAgdmlld0ZpbGUoZmlsZUlkOiBzdHJpbmcsIGZpbGVuYW1lPzogc3RyaW5nKTogdm9pZCB7XHJcbiAgICBjb25zdCBvcGVuID0gKHVybDogc3RyaW5nKSA9PiB7XHJcbiAgICAgIGlmICghdXJsKSByZXR1cm47XHJcbiAgICAgIHRoaXMudmlld2VyVXJsID0gdXJsO1xyXG4gICAgICB0aGlzLmxpZ2h0Ym94T3Blbi5lbWl0KHVybCk7XHJcbiAgICB9O1xyXG4gICAgY29uc3QgcmVhZHkgPSB0aGlzLnByZXZpZXcoZmlsZUlkKTtcclxuICAgIGlmIChyZWFkeSkge1xyXG4gICAgICBvcGVuKHJlYWR5KTtcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgdGhpcy50aWNrZXRzLmZpbGVEYXRhVXJsKGZpbGVJZCkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVybCkgPT4ge1xyXG4gICAgICAgIHRoaXMucHJldmlld3Muc2V0KGZpbGVJZCwgdXJsKTtcclxuICAgICAgICBvcGVuKHVybCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3Qgb3BlbiB0aGF0IGltYWdlLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGJhY2soKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3JlLmNsb3NlVGlja2V0KCk7XHJcbiAgfVxyXG5cclxuICBvbkNvbW1lbnRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIWlucHV0LmZpbGVzPy5sZW5ndGgpIHJldHVybjtcclxuICAgIHRoaXMuY29tbWVudEZpbGVzID0gWy4uLnRoaXMuY29tbWVudEZpbGVzLCAuLi5BcnJheS5mcm9tKGlucHV0LmZpbGVzKV07XHJcbiAgICBpbnB1dC52YWx1ZSA9ICcnO1xyXG4gIH1cclxuXHJcbiAgb25UaWNrZXRGaWxlcyhldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICFpbnB1dC5maWxlcz8ubGVuZ3RoKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IEFycmF5LmZyb20oaW5wdXQuZmlsZXMpO1xyXG4gICAgaW5wdXQudmFsdWUgPSAnJztcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMudXBsb2FkRmlsZXMoZmlsZXMpLnBpcGUoXHJcbiAgICAgIHN3aXRjaE1hcCgodXBsb2FkZWQpID0+IHRoaXMudGlja2V0cy5hZGRBdHRhY2htZW50cyh0aGlzLnRpY2tldCEucGssIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgYWRkIHRob3NlIGZpbGVzIHRvIHRoZSB0aWNrZXQuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgaW5pdGlhbHModXNlcjogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IHBhcnRzID0gKHVzZXIgfHwgJz8nKS5zcGxpdCgvW1xccy5AXSsvKS5maWx0ZXIoQm9vbGVhbik7XHJcbiAgICByZXR1cm4gKChwYXJ0c1swXT8uWzBdIHx8ICcnKSArIChwYXJ0c1sxXT8uWzBdIHx8ICcnKSkudG9VcHBlckNhc2UoKSB8fCAnPyc7XHJcbiAgfVxyXG5cclxuICByZWxhdGl2ZVRpbWUodmFsdWU6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICBjb25zdCB0aGVuID0gbmV3IERhdGUodmFsdWUpLmdldFRpbWUoKTtcclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKHRoZW4pKSByZXR1cm4gJyc7XHJcbiAgICBjb25zdCBtaW5zID0gTWF0aC5tYXgoMCwgTWF0aC5yb3VuZCgoRGF0ZS5ub3coKSAtIHRoZW4pIC8gNjAwMDApKTtcclxuICAgIGlmIChtaW5zIDwgMSkgcmV0dXJuICdub3cnO1xyXG4gICAgaWYgKG1pbnMgPCA2MCkgcmV0dXJuIGAke21pbnN9bSBhZ29gO1xyXG4gICAgY29uc3QgaG91cnMgPSBNYXRoLnJvdW5kKG1pbnMgLyA2MCk7XHJcbiAgICBpZiAoaG91cnMgPCAyNCkgcmV0dXJuIGAke2hvdXJzfWggYWdvYDtcclxuICAgIGNvbnN0IGRheXMgPSBNYXRoLnJvdW5kKGhvdXJzIC8gMjQpO1xyXG4gICAgcmV0dXJuIGAke2RheXN9ZCBhZ29gO1xyXG4gIH1cclxuXHJcbiAgY2FuUmVtb3ZlU3VidGFzayhpdGVtOiBUaWNrZXRTdWJ0YXNrKTogYm9vbGVhbiB7XHJcbiAgICBjb25zdCBtaW5lID0gKHRoaXMudGlja2V0cy5hY3RvciB8fCAnJykudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgICByZXR1cm4gISFtaW5lICYmIG1pbmUgPT09IChpdGVtLmFkZGVkX2J5IHx8ICcnKS50cmltKCkudG9Mb3dlckNhc2UoKTtcclxuICB9XHJcblxyXG4gIHJlbW92ZVN1YnRhc2soaXRlbTogVGlja2V0U3VidGFzayk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhdGhpcy5jYW5SZW1vdmVTdWJ0YXNrKGl0ZW0pKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLnJlbW92ZVN1YnRhc2sodGhpcy50aWNrZXQucGssIGl0ZW0uaWQpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgcmVtb3ZlIHRoYXQgc3VidGFzay4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBidWJibGVDb2xvcih1c2VyOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgY29uc3QgY29sb3JzID0gWycjMGQyNTQwJywgJyMxZDRlM2EnLCAnIzRhMmM0YScsICcjM2QzYTFmJywgJyMxZTNhNWYnLCAnIzNhMmExYScsICcjMjQzMDQ0JywgJyMxMjM0M2InXTtcclxuICAgIGxldCBoYXNoID0gMDtcclxuICAgIGZvciAoY29uc3QgY2ggb2YgdXNlciB8fCAnPycpIGhhc2ggPSAoaGFzaCAqIDMzICsgY2guY2hhckNvZGVBdCgwKSkgPj4+IDA7XHJcbiAgICByZXR1cm4gY29sb3JzW2hhc2ggJSBjb2xvcnMubGVuZ3RoXTtcclxuICB9XHJcblxyXG4gIG9uUGFzdGUoZXZlbnQ6IENsaXBib2FyZEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCB0YXJnZXQgPSBldmVudC50YXJnZXQgYXMgSFRNTEVsZW1lbnQgfCBudWxsO1xyXG4gICAgaWYgKHRhcmdldD8uY2xvc2VzdCgndGV4dGFyZWEsIGlucHV0JykpIHJldHVybjtcclxuICAgIGNvbnN0IGZpbGVzID0gZmlsZXNGcm9tQ2xpcGJvYXJkKGV2ZW50KTtcclxuICAgIGlmICghZmlsZXMubGVuZ3RoKSByZXR1cm47XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgdGhpcy50YWtlRmlsZXMoZmlsZXMpO1xyXG4gIH1cclxuXHJcbiAgb25EcmFnT3ZlcihldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBpZiAoIWRyYWdIYXNGaWxlcyhldmVudCkpIHJldHVybjtcclxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XHJcbiAgICBpZiAoZXZlbnQuZGF0YVRyYW5zZmVyKSBldmVudC5kYXRhVHJhbnNmZXIuZHJvcEVmZmVjdCA9ICdjb3B5JztcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gdHJ1ZTtcclxuICB9XHJcblxyXG4gIG9uRHJhZ0xlYXZlKGV2ZW50OiBEcmFnRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IG5leHQgPSBldmVudC5yZWxhdGVkVGFyZ2V0IGFzIE5vZGUgfCBudWxsO1xyXG4gICAgaWYgKG5leHQgJiYgKGV2ZW50LmN1cnJlbnRUYXJnZXQgYXMgSFRNTEVsZW1lbnQpLmNvbnRhaW5zKG5leHQpKSByZXR1cm47XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gIH1cclxuXHJcbiAgb25Ecm9wKGV2ZW50OiBEcmFnRXZlbnQpOiB2b2lkIHtcclxuICAgIGlmICghZHJhZ0hhc0ZpbGVzKGV2ZW50KSkgcmV0dXJuO1xyXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgICB0aGlzLnRha2VGaWxlcyhBcnJheS5mcm9tKGV2ZW50LmRhdGFUcmFuc2Zlcj8uZmlsZXMgfHwgW10pKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgdGFrZUZpbGVzKGZpbGVzOiBGaWxlW10pOiB2b2lkIHtcclxuICAgIGlmICghZmlsZXMubGVuZ3RoIHx8ICF0aGlzLnRpY2tldCkgcmV0dXJuO1xyXG4gICAgaWYgKHRoaXMucGFuZSA9PT0gJ2NoYXQnKSB7XHJcbiAgICAgIHRoaXMucG9zdE1lc3NhZ2UoJycsIGZpbGVzKTtcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy51cGxvYWRGaWxlcyhmaWxlcykucGlwZShcclxuICAgICAgc3dpdGNoTWFwKCh1cGxvYWRlZCkgPT4gdGhpcy50aWNrZXRzLmFkZEF0dGFjaG1lbnRzKHRoaXMudGlja2V0IS5waywgdXBsb2FkZWQpKSxcclxuICAgICkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkSW1hZ2VQcmV2aWV3cyh1cGRhdGVkKTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6ICgpID0+IHtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gJ0NvdWxkIG5vdCBhZGQgdGhvc2UgZmlsZXMuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgb25UZXh0KHBheWxvYWQ6IE1lc3NhZ2VUZXh0UGF5bG9hZCk6IHZvaWQge1xyXG4gICAgdGhpcy5wb3N0TWVzc2FnZShwYXlsb2FkLnRleHQsIFtdKTtcclxuICB9XHJcblxyXG4gIG9uRmlsZXMocGF5bG9hZDogTWVzc2FnZVBheWxvYWQpOiB2b2lkIHtcclxuICAgIHRoaXMucG9zdE1lc3NhZ2UocGF5bG9hZC50ZXh0LCBwYXlsb2FkLmZpbGVzKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgcG9zdE1lc3NhZ2UodGV4dDogc3RyaW5nLCBmaWxlczogRmlsZVtdKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8IHRoaXMuYnVzeSkgcmV0dXJuO1xyXG4gICAgY29uc3QgYm9keSA9ICh0ZXh0IHx8ICcnKS50cmltKCk7XHJcbiAgICBpZiAoIWJvZHkgJiYgZmlsZXMubGVuZ3RoID09PSAwKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy5lcnJvciA9ICcnO1xyXG4gICAgdGhpcy50aWNrZXRzLnVwbG9hZEZpbGVzKGZpbGVzKS5waXBlKFxyXG4gICAgICBzd2l0Y2hNYXAoKHVwbG9hZGVkKSA9PiB0aGlzLnRpY2tldHMuYWRkQ29tbWVudCh0aGlzLnRpY2tldCEucGssIGJvZHksIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgcG9zdCB0aGF0IG1lc3NhZ2UuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgaXNJbWFnZShmaWxlbmFtZT86IHN0cmluZyk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICEhZmlsZW5hbWUgJiYgL1xcLihwbmd8anBlP2d8Z2lmfGJtcHx3ZWJwfHN2Z3xpY298dGlmZj8pJC9pLnRlc3QoZmlsZW5hbWUpO1xyXG4gIH1cclxuXHJcbiAgcHJldmlldyhmaWxlSWQ6IHN0cmluZyk6IHN0cmluZyB8IG51bGwge1xyXG4gICAgcmV0dXJuIHRoaXMucHJldmlld3MuZ2V0KGZpbGVJZCkgfHwgbnVsbDtcclxuICB9XHJcblxyXG4gIGRvd25sb2FkKGZpbGVJZDogc3RyaW5nLCBmaWxlbmFtZT86IHN0cmluZyk6IHZvaWQge1xyXG4gICAgdGhpcy50aWNrZXRzLmRvd25sb2FkRmlsZShmaWxlSWQsIGZpbGVuYW1lKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgbG9hZEltYWdlUHJldmlld3ModGlja2V0OiBMaW5rZWRUaWNrZXQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGZpbGVzID0gW1xyXG4gICAgICAuLi4odGlja2V0LmF0dGFjaG1lbnRzIHx8IFtdKSxcclxuICAgICAgLi4uKHRpY2tldC5zZXJ2aWNlX2NvbW1lbnRzIHx8IFtdKS5mbGF0TWFwKChtZXNzYWdlKSA9PiBtZXNzYWdlLmF0dGFjaG1lbnRzIHx8IFtdKSxcclxuICAgIF07XHJcbiAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcclxuICAgICAgaWYgKCFmaWxlLmZpbGVfaWQgfHwgIXRoaXMuaXNJbWFnZShmaWxlLmZpbGVuYW1lKSB8fCB0aGlzLnByZXZpZXdzLmhhcyhmaWxlLmZpbGVfaWQpKSBjb250aW51ZTtcclxuICAgICAgdGhpcy5wcmV2aWV3cy5zZXQoZmlsZS5maWxlX2lkLCAnJyk7XHJcbiAgICAgIHRoaXMudGlja2V0cy5maWxlRGF0YVVybChmaWxlLmZpbGVfaWQpLnN1YnNjcmliZSh7XHJcbiAgICAgICAgbmV4dDogKHVybCkgPT4gdGhpcy5wcmV2aWV3cy5zZXQoZmlsZS5maWxlX2lkLCB1cmwpLFxyXG4gICAgICAgIGVycm9yOiAoKSA9PiB0aGlzLnByZXZpZXdzLmRlbGV0ZShmaWxlLmZpbGVfaWQpLFxyXG4gICAgICB9KTtcclxuICAgIH1cclxuICB9XHJcblxyXG4gIHByaXZhdGUgbG9hZChyZWY6IHN0cmluZywgc2lsZW50ID0gZmFsc2UpOiB2b2lkIHtcclxuICAgIGlmICghc2lsZW50KSB7XHJcbiAgICAgIHRoaXMubG9hZGluZyA9IHRydWU7XHJcbiAgICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgICAgdGhpcy50aWNrZXQgPSBudWxsO1xyXG4gICAgfVxyXG4gICAgdGhpcy50aWNrZXRzLmdldFRpY2tldChyZWYpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh0aWNrZXQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHRpY2tldDtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRJbWFnZVByZXZpZXdzKHRpY2tldCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9IGBDb3VsZCBub3Qgb3BlbiAke3JlZn0uYDtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxufVxyXG4iXX0=