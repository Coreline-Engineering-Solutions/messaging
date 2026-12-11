import { Component } from '@angular/core';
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
    ticketRef = '';
    ticket = null;
    loading = false;
    busy = false;
    error = '';
    draft = '';
    titleDraft = '';
    commentFiles = [];
    subtaskTitle = '';
    peopleQuery = '';
    contacts = [];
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
    }
    ngOnDestroy() {
        this.stopLive?.();
        this.sub.unsubscribe();
    }
    get awaitingFeedback() {
        return (this.ticket?.ticket_status || '').toLowerCase() === 'awaiting feedback';
    }
    get ticketHeading() {
        const ref = (this.ticket?.ticket_ref || this.ticketRef || 'Ticket').trim();
        const title = (this.ticket?.title || '').trim();
        return title ? `${ref} ${title}` : ref;
    }
    get titleChanged() {
        return (this.titleDraft || '').trim() !== (this.ticket?.title || '').trim();
    }
    get members() {
        const raw = this.ticket?.user_information?.members;
        return Array.isArray(raw) ? raw : [];
    }
    saveTitle() {
        if (!this.ticket || !this.titleChanged)
            return;
        this.busy = true;
        this.error = '';
        this.tickets.setTitle(this.ticket.pk, this.titleDraft).subscribe({
            next: (updated) => {
                this.ticket = updated;
                this.titleDraft = updated.title || '';
                this.busy = false;
            },
            error: (err) => {
                this.busy = false;
                this.error = err?.error?.detail || 'Could not save that title.';
            },
        });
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
            this.contacts = [];
        }
        this.tickets.getTicket(ref).subscribe({
            next: (ticket) => {
                this.ticket = ticket;
                this.titleDraft = ticket.title || '';
                this.loading = false;
                this.loadImagePreviews(ticket);
                this.loadMemberCandidates(ticket.pk);
            },
            error: () => {
                this.loading = false;
                this.error = `Could not open ${ref}.`;
            },
        });
    }
    loadMemberCandidates(pk) {
        this.tickets.memberCandidates(pk).subscribe({
            next: (rows) => {
                this.contacts = (rows || []).map((row) => ({
                    contact_id: String(row.contact_id),
                    user_gid: '',
                    username: row.username,
                    first_name: row.first_name,
                    last_name: row.last_name,
                    email: row.email || '',
                    company_name: row.company || '',
                    is_active: true,
                }));
            },
            error: () => {
                this.contacts = [];
            },
        });
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, deps: [{ token: i1.MessagingStoreService }, { token: i2.TicketLinkService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketChatComponent, isStandalone: true, selector: "app-ticket-chat", ngImport: i0, template: `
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
          <span class="ticket-ref">{{ ticketHeading }}</span>
          <span class="ticket-status" *ngIf="ticket">{{ ticket.ticket_status }}</span>
        </div>
      </div>

      <ng-container *ngIf="ticket; else ticketState">
      <div class="ticket-tabs">
        <button type="button" [class.active]="pane === 'details'" (click)="pane = 'details'">Details</button>
        <button type="button" [class.active]="pane === 'chat'" (click)="pane = 'chat'">Chat</button>
      </div>

      <div class="ticket-body" *ngIf="pane === 'details'">
        <label class="section-title" for="ticket-title">Title</label>
        <div class="title-row">
          <input
            id="ticket-title"
            class="grow"
            [(ngModel)]="titleDraft"
            maxlength="200"
            placeholder="Short title, e.g. fix login button"
            [disabled]="busy"
          />
          <button
            type="button"
            class="text-btn"
            (click)="saveTitle()"
            [disabled]="busy || !titleChanged"
          >Save</button>
        </div>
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
            <img *ngIf="isImage(file.filename) && preview(file.file_id) as src" [src]="src" class="media-img" [alt]="file.filename || 'Image'" />
            <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
              <mat-icon>attach_file</mat-icon>
              <span>{{ file.filename || 'File' }}</span>
            </div>
            <div class="attachment-actions">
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
          <input class="grow" [(ngModel)]="peopleQuery" placeholder="Search people with this database" [disabled]="busy" />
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
                />
                <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
                  <mat-icon>attach_file</mat-icon>
                  <span>{{ file.filename || 'File' }}</span>
                </div>
                <div class="attachment-actions">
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
    </div>
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.title-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}.title-row .grow{flex:1}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}:host{position:relative}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "component", type: MessageInputComponent, selector: "app-message-input", inputs: ["conversationId", "replyTo", "enableMentions", "mentionOptions", "showTicketPicker"], outputs: ["messageSent", "messageWithFiles", "replyCancelled"] }] });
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
          <span class="ticket-ref">{{ ticketHeading }}</span>
          <span class="ticket-status" *ngIf="ticket">{{ ticket.ticket_status }}</span>
        </div>
      </div>

      <ng-container *ngIf="ticket; else ticketState">
      <div class="ticket-tabs">
        <button type="button" [class.active]="pane === 'details'" (click)="pane = 'details'">Details</button>
        <button type="button" [class.active]="pane === 'chat'" (click)="pane = 'chat'">Chat</button>
      </div>

      <div class="ticket-body" *ngIf="pane === 'details'">
        <label class="section-title" for="ticket-title">Title</label>
        <div class="title-row">
          <input
            id="ticket-title"
            class="grow"
            [(ngModel)]="titleDraft"
            maxlength="200"
            placeholder="Short title, e.g. fix login button"
            [disabled]="busy"
          />
          <button
            type="button"
            class="text-btn"
            (click)="saveTitle()"
            [disabled]="busy || !titleChanged"
          >Save</button>
        </div>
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
            <img *ngIf="isImage(file.filename) && preview(file.file_id) as src" [src]="src" class="media-img" [alt]="file.filename || 'Image'" />
            <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
              <mat-icon>attach_file</mat-icon>
              <span>{{ file.filename || 'File' }}</span>
            </div>
            <div class="attachment-actions">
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
          <input class="grow" [(ngModel)]="peopleQuery" placeholder="Search people with this database" [disabled]="busy" />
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
                />
                <div class="file-fallback" *ngIf="!isImage(file.filename) || !preview(file.file_id)">
                  <mat-icon>attach_file</mat-icon>
                  <span>{{ file.filename || 'File' }}</span>
                </div>
                <div class="attachment-actions">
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
    </div>
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.title-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}.title-row .grow{flex:1}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}:host{position:relative}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketLinkService }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWNoYXQuY29tcG9uZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vLi4vLi4vc3JjL2xpYi9jb21wb25lbnRzL3RpY2tldC1jaGF0L3RpY2tldC1jaGF0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFxQixNQUFNLGVBQWUsQ0FBQztBQUM3RCxPQUFPLEVBQUUsWUFBWSxFQUFFLE1BQU0saUJBQWlCLENBQUM7QUFDL0MsT0FBTyxFQUFFLFdBQVcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQzdDLE9BQU8sRUFBRSxhQUFhLEVBQUUsTUFBTSx3QkFBd0IsQ0FBQztBQUN2RCxPQUFPLEVBQUUsZUFBZSxFQUFFLE1BQU0sMEJBQTBCLENBQUM7QUFDM0QsT0FBTyxFQUFFLFlBQVksRUFBRSxTQUFTLEVBQUUsTUFBTSxNQUFNLENBQUM7QUFDL0MsT0FBTyxFQUFFLHFCQUFxQixFQUFzQyxNQUFNLDBDQUEwQyxDQUFDO0FBRXJILE9BQU8sRUFBVyxxQkFBcUIsRUFBRSxNQUFNLCtCQUErQixDQUFDO0FBQy9FLE9BQU8sRUFBRSxZQUFZLEVBQUUsa0JBQWtCLEVBQUUsTUFBTSw2QkFBNkIsQ0FBQzs7Ozs7Ozs7QUFHL0U7OztHQUdHO0FBcVZILE1BQU0sT0FBTyxtQkFBbUI7SUFvQnBCO0lBQ0E7SUFwQlYsU0FBUyxHQUFHLEVBQUUsQ0FBQztJQUNmLE1BQU0sR0FBd0IsSUFBSSxDQUFDO0lBQ25DLE9BQU8sR0FBRyxLQUFLLENBQUM7SUFDaEIsSUFBSSxHQUFHLEtBQUssQ0FBQztJQUNiLEtBQUssR0FBRyxFQUFFLENBQUM7SUFDWCxLQUFLLEdBQUcsRUFBRSxDQUFDO0lBQ1gsVUFBVSxHQUFHLEVBQUUsQ0FBQztJQUNoQixZQUFZLEdBQVcsRUFBRSxDQUFDO0lBQzFCLFlBQVksR0FBRyxFQUFFLENBQUM7SUFDbEIsV0FBVyxHQUFHLEVBQUUsQ0FBQztJQUNqQixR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aFZwQjs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7R0FvS1QsNnpLQXJLUyxZQUFZLCtQQUFFLFdBQVcsNHFDQUFFLGFBQWEsbUxBQUUsZUFBZSw0SUFBRSxxQkFBcUI7OzRGQWlWL0UsbUJBQW1CO2tCQXBWL0IsU0FBUzsrQkFDRSxpQkFBaUIsY0FDZixJQUFJLFdBQ1AsQ0FBQyxZQUFZLEVBQUUsV0FBVyxFQUFFLGFBQWEsRUFBRSxlQUFlLEVBQUUscUJBQXFCLENBQUMsWUFDakY7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBb0tUIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBPbkRlc3Ryb3ksIE9uSW5pdCB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBNYXRCdXR0b25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9idXR0b24nO1xyXG5pbXBvcnQgeyBTdWJzY3JpcHRpb24sIHN3aXRjaE1hcCB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyBNZXNzYWdlSW5wdXRDb21wb25lbnQsIE1lc3NhZ2VQYXlsb2FkLCBNZXNzYWdlVGV4dFBheWxvYWQgfSBmcm9tICcuLi9tZXNzYWdlLWlucHV0L21lc3NhZ2UtaW5wdXQuY29tcG9uZW50JztcclxuaW1wb3J0IHsgTWVzc2FnaW5nU3RvcmVTZXJ2aWNlIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvbWVzc2FnaW5nLXN0b3JlLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBDb250YWN0LCBnZXRDb250YWN0RGlzcGxheU5hbWUgfSBmcm9tICcuLi8uLi9tb2RlbHMvbWVzc2FnaW5nLm1vZGVscyc7XHJcbmltcG9ydCB7IGRyYWdIYXNGaWxlcywgZmlsZXNGcm9tQ2xpcGJvYXJkIH0gZnJvbSAnLi4vLi4vdXRpbHMvY2xpcGJvYXJkLWZpbGVzJztcclxuaW1wb3J0IHsgTGlua2VkVGlja2V0LCBUaWNrZXRMaW5rU2VydmljZSwgVGlja2V0U3VidGFzayB9IGZyb20gJy4uLy4uL3NlcnZpY2VzL3RpY2tldC1saW5rLnNlcnZpY2UnO1xyXG5cclxuLyoqXHJcbiAqIFRpY2tldCBvcGVuZWQgZnJvbSB0aGUgd2VidmlldyBjaGF0LiBUaGUgc2FtZSBwZXJzb24gY2FuIHJlYWQgaXQsXHJcbiAqIGFkZCBhIHNlcnZpY2UgY29tbWVudCAod2l0aCBmaWxlcyksIGFuZCBhZGQgZmlsZXMgdG8gdGhlIHRpY2tldC5cclxuICovXHJcbkBDb21wb25lbnQoe1xyXG4gIHNlbGVjdG9yOiAnYXBwLXRpY2tldC1jaGF0JyxcclxuICBzdGFuZGFsb25lOiB0cnVlLFxyXG4gIGltcG9ydHM6IFtDb21tb25Nb2R1bGUsIEZvcm1zTW9kdWxlLCBNYXRJY29uTW9kdWxlLCBNYXRCdXR0b25Nb2R1bGUsIE1lc3NhZ2VJbnB1dENvbXBvbmVudF0sXHJcbiAgdGVtcGxhdGU6IGBcclxuICAgIDxkaXZcclxuICAgICAgY2xhc3M9XCJ0aWNrZXQtY2hhdFwiXHJcbiAgICAgIFtjbGFzcy5kcm9wLWhvdmVyXT1cImRyb3BIb3ZlclwiXHJcbiAgICAgIChwYXN0ZSk9XCJvblBhc3RlKCRldmVudClcIlxyXG4gICAgICAoZHJhZ292ZXIpPVwib25EcmFnT3ZlcigkZXZlbnQpXCJcclxuICAgICAgKGRyYWdsZWF2ZSk9XCJvbkRyYWdMZWF2ZSgkZXZlbnQpXCJcclxuICAgICAgKGRyb3ApPVwib25Ecm9wKCRldmVudClcIlxyXG4gICAgICAod2hlZWwpPVwiJGV2ZW50LnN0b3BQcm9wYWdhdGlvbigpXCJcclxuICAgID5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1oZWFkZXJcIj5cclxuICAgICAgICA8YnV0dG9uIG1hdC1pY29uLWJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgKGNsaWNrKT1cImJhY2soKVwiIHRpdGxlPVwiQmFja1wiPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmFycm93X2JhY2s8L21hdC1pY29uPlxyXG4gICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaGVhZGluZ1wiPlxyXG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtcmVmXCI+e3sgdGlja2V0SGVhZGluZyB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXN0YXR1c1wiICpuZ0lmPVwidGlja2V0XCI+e3sgdGlja2V0LnRpY2tldF9zdGF0dXMgfX08L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPG5nLWNvbnRhaW5lciAqbmdJZj1cInRpY2tldDsgZWxzZSB0aWNrZXRTdGF0ZVwiPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LXRhYnNcIj5cclxuICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBbY2xhc3MuYWN0aXZlXT1cInBhbmUgPT09ICdkZXRhaWxzJ1wiIChjbGljayk9XCJwYW5lID0gJ2RldGFpbHMnXCI+RGV0YWlsczwvYnV0dG9uPlxyXG4gICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIFtjbGFzcy5hY3RpdmVdPVwicGFuZSA9PT0gJ2NoYXQnXCIgKGNsaWNrKT1cInBhbmUgPSAnY2hhdCdcIj5DaGF0PC9idXR0b24+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1ib2R5XCIgKm5nSWY9XCJwYW5lID09PSAnZGV0YWlscydcIj5cclxuICAgICAgICA8bGFiZWwgY2xhc3M9XCJzZWN0aW9uLXRpdGxlXCIgZm9yPVwidGlja2V0LXRpdGxlXCI+VGl0bGU8L2xhYmVsPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJ0aXRsZS1yb3dcIj5cclxuICAgICAgICAgIDxpbnB1dFxyXG4gICAgICAgICAgICBpZD1cInRpY2tldC10aXRsZVwiXHJcbiAgICAgICAgICAgIGNsYXNzPVwiZ3Jvd1wiXHJcbiAgICAgICAgICAgIFsobmdNb2RlbCldPVwidGl0bGVEcmFmdFwiXHJcbiAgICAgICAgICAgIG1heGxlbmd0aD1cIjIwMFwiXHJcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiU2hvcnQgdGl0bGUsIGUuZy4gZml4IGxvZ2luIGJ1dHRvblwiXHJcbiAgICAgICAgICAgIFtkaXNhYmxlZF09XCJidXN5XCJcclxuICAgICAgICAgIC8+XHJcbiAgICAgICAgICA8YnV0dG9uXHJcbiAgICAgICAgICAgIHR5cGU9XCJidXR0b25cIlxyXG4gICAgICAgICAgICBjbGFzcz1cInRleHQtYnRuXCJcclxuICAgICAgICAgICAgKGNsaWNrKT1cInNhdmVUaXRsZSgpXCJcclxuICAgICAgICAgICAgW2Rpc2FibGVkXT1cImJ1c3kgfHwgIXRpdGxlQ2hhbmdlZFwiXHJcbiAgICAgICAgICA+U2F2ZTwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxwIGNsYXNzPVwidGlja2V0LW1ldGFcIj5cclxuICAgICAgICAgIHt7IHRpY2tldC50eXBlIH19PG5nLWNvbnRhaW5lciAqbmdJZj1cInRpY2tldC50eXBlX2RldGFpbCAmJiB0aWNrZXQudHlwZV9kZXRhaWwgIT09ICdOL0EnXCI+IOKAlCB7eyB0aWNrZXQudHlwZV9kZXRhaWwgfX08L25nLWNvbnRhaW5lcj5cclxuICAgICAgICAgIMK3IHt7IHRpY2tldC5kZXBhcnRtZW50IH19IMK3IHt7IHRpY2tldC5wbGF0Zm9ybSB9fVxyXG4gICAgICAgIDwvcD5cclxuICAgICAgICA8cCBjbGFzcz1cInRpY2tldC1jb21tZW50c1wiICpuZ0lmPVwidGlja2V0LmNvbW1lbnRzXCI+e3sgdGlja2V0LmNvbW1lbnRzIH19PC9wPlxyXG5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwic2VjdGlvbi10aXRsZVwiPlxyXG4gICAgICAgICAgPHNwYW4+QXR0YWNobWVudHMgKHt7IHRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoIHx8IDAgfX0pPC9zcGFuPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJ0aWNrZXRGaWxlSW5wdXQuY2xpY2soKVwiIFtkaXNhYmxlZF09XCJidXN5XCI+QWRkIGZpbGVzPC9idXR0b24+XHJcbiAgICAgICAgICA8aW5wdXQgI3RpY2tldEZpbGVJbnB1dCB0eXBlPVwiZmlsZVwiIG11bHRpcGxlIGhpZGRlbiAoY2hhbmdlKT1cIm9uVGlja2V0RmlsZXMoJGV2ZW50KVwiIC8+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJlbXB0eVwiICpuZ0lmPVwiIXRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoXCI+Tm8gZmlsZXMgb24gdGhpcyB0aWNrZXQgeWV0LjwvcD5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiYXR0YWNoLWdyaWRcIiAqbmdJZj1cInRpY2tldC5hdHRhY2htZW50cz8ubGVuZ3RoXCI+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwibWVkaWEtd3JhcHBlclwiICpuZ0Zvcj1cImxldCBmaWxlIG9mIHRpY2tldC5hdHRhY2htZW50c1wiPlxyXG4gICAgICAgICAgICA8aW1nICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKSAmJiBwcmV2aWV3KGZpbGUuZmlsZV9pZCkgYXMgc3JjXCIgW3NyY109XCJzcmNcIiBjbGFzcz1cIm1lZGlhLWltZ1wiIFthbHRdPVwiZmlsZS5maWxlbmFtZSB8fCAnSW1hZ2UnXCIgLz5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpbGUtZmFsbGJhY2tcIiAqbmdJZj1cIiFpc0ltYWdlKGZpbGUuZmlsZW5hbWUpIHx8ICFwcmV2aWV3KGZpbGUuZmlsZV9pZClcIj5cclxuICAgICAgICAgICAgICA8bWF0LWljb24+YXR0YWNoX2ZpbGU8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgIDxzcGFuPnt7IGZpbGUuZmlsZW5hbWUgfHwgJ0ZpbGUnIH19PC9zcGFuPlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImF0dGFjaG1lbnQtYWN0aW9uc1wiPlxyXG4gICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIHRpdGxlPVwiRG93bmxvYWRcIiAoY2xpY2spPVwiZG93bmxvYWQoZmlsZS5maWxlX2lkLCBmaWxlLmZpbGVuYW1lKVwiPjxtYXQtaWNvbj5kb3dubG9hZDwvbWF0LWljb24+PC9idXR0b24+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPC9kaXY+XHJcblxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIiBmb3I9XCJ0aWNrZXQtc3RhdHVzXCI+U3RhdHVzPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LXN0YXR1c1wiIFtuZ01vZGVsXT1cInRpY2tldC50aWNrZXRfc3RhdHVzXCIgKG5nTW9kZWxDaGFuZ2UpPVwiY2hhbmdlU3RhdHVzKCRldmVudClcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgc3RhdHVzIG9mIHN0YXR1c2VzXCIgW3ZhbHVlXT1cInN0YXR1c1wiPnt7IHN0YXR1cyB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICAgIDxwIGNsYXNzPVwiaGludFwiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgQXdhaXRpbmcgZmVlZGJhY2sgaXMgd2l0aCB0aGUgcGVyc29uIHdobyBsb2dnZWQgdGhpcy4gVGljayB0aGUgc3RlcHMgaWYgeW91IGFyZSBoYXBweSwgb3Igc2VuZCBpdCBiYWNrIHRvIHN1cHBvcnQuXHJcbiAgICAgICAgPC9wPlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJyb3ctYWN0aW9uc1wiICpuZ0lmPVwiYXdhaXRpbmdGZWVkYmFja1wiPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0ZXh0LWJ0blwiIChjbGljayk9XCJjaGFuZ2VTdGF0dXMoJ0luIFByb2dyZXNzJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPlNlbmQgYmFjayB0byBzdXBwb3J0PC9idXR0b24+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInRleHQtYnRuXCIgKGNsaWNrKT1cImNoYW5nZVN0YXR1cygnQ2xvc2VkJylcIiBbZGlzYWJsZWRdPVwiYnVzeVwiPkNsb3NlIHRpY2tldDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwic2VjdGlvbi10aXRsZVwiPlN1YnRhc2tzPC9kaXY+XHJcbiAgICAgICAgPGxhYmVsIGNsYXNzPVwic3VidGFza1wiICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRpY2tldC5zdWJ0YXNrc1wiPlxyXG4gICAgICAgICAgPGlucHV0IHR5cGU9XCJjaGVja2JveFwiIFtjaGVja2VkXT1cIiEhaXRlbS5kb25lXCIgKGNoYW5nZSk9XCJ0b2dnbGVTdWJ0YXNrKGl0ZW0pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIiAvPlxyXG4gICAgICAgICAgPHNwYW4gW2NsYXNzLmRvbmVdPVwiaXRlbS5kb25lXCI+e3sgaXRlbS50aXRsZSB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwiaWNvbi1idG5cIiAqbmdJZj1cImNhblJlbW92ZVN1YnRhc2soaXRlbSlcIiB0aXRsZT1cIlJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVTdWJ0YXNrKGl0ZW0pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvbGFiZWw+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInN1YnRhc2stYWRkXCI+XHJcbiAgICAgICAgICA8aW5wdXQgY2xhc3M9XCJncm93XCIgWyhuZ01vZGVsKV09XCJzdWJ0YXNrVGl0bGVcIiBwbGFjZWhvbGRlcj1cIkFkZCBhIHN1YnRhc2tcIiBbZGlzYWJsZWRdPVwiYnVzeVwiIC8+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInNlbmQtYnRuXCIgKGNsaWNrKT1cImFkZFN1YnRhc2soKVwiIFtkaXNhYmxlZF09XCJidXN5IHx8ICFzdWJ0YXNrVGl0bGUudHJpbSgpXCIgdGl0bGU9XCJBZGQgc3VidGFza1wiPlxyXG4gICAgICAgICAgICA8bWF0LWljb24+c2VuZDwvbWF0LWljb24+XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInNlY3Rpb24tdGl0bGVcIj5QZW9wbGU8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVyc29uXCIgKm5nSWY9XCJ0aWNrZXQudXNlcl9yZXF1ZXN0ZWRcIj5cclxuICAgICAgICAgIDxzcGFuPnt7IHRpY2tldC51c2VyX3JlcXVlc3RlZCB9fTwvc3Bhbj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicm9sZVwiPkxvZ2dlZCBpdDwvc3Bhbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicGVyc29uXCIgKm5nSWY9XCJ0aWNrZXQucGVyc29uX3Jlc3BvbnNpYmxlXCI+XHJcbiAgICAgICAgICA8c3Bhbj57eyB0aWNrZXQucGVyc29uX3Jlc3BvbnNpYmxlIH19PC9zcGFuPlxyXG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJyb2xlXCI+QXNzaWduZWU8L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInBlcnNvblwiICpuZ0Zvcj1cImxldCBwZXJzb24gb2YgbWVtYmVyc1wiPlxyXG4gICAgICAgICAgPHNwYW4+e3sgcGVyc29uIH19PC9zcGFuPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJpY29uLWJ0blwiIHRpdGxlPVwiUmVtb3ZlXCIgKGNsaWNrKT1cInJlbW92ZU1lbWJlcihwZXJzb24pXCIgW2Rpc2FibGVkXT1cImJ1c3lcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJwZW9wbGUtc2VhcmNoXCI+XHJcbiAgICAgICAgICA8aW5wdXQgY2xhc3M9XCJncm93XCIgWyhuZ01vZGVsKV09XCJwZW9wbGVRdWVyeVwiIHBsYWNlaG9sZGVyPVwiU2VhcmNoIHBlb3BsZSB3aXRoIHRoaXMgZGF0YWJhc2VcIiBbZGlzYWJsZWRdPVwiYnVzeVwiIC8+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cImNvbnRhY3QtaGl0XCIgKm5nRm9yPVwibGV0IGNvbnRhY3Qgb2YgY29udGFjdE1hdGNoZXNcIiAoY2xpY2spPVwiYWRkQ29udGFjdChjb250YWN0KVwiPlxyXG4gICAgICAgICAgICB7eyBjb250YWN0LmVtYWlsIH19XHJcbiAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8ZGl2IGNsYXNzPVwiY2hhdC1wYW5lXCIgKm5nSWY9XCJwYW5lID09PSAnY2hhdCdcIj5cclxuICAgICAgICA8cCBjbGFzcz1cImVtcHR5XCIgKm5nSWY9XCIhdGlja2V0LnNlcnZpY2VfY29tbWVudHM/Lmxlbmd0aFwiPk5vIG1lc3NhZ2VzIHlldC48L3A+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtcm93XCIgKm5nRm9yPVwibGV0IG1zZyBvZiB0aWNrZXQuc2VydmljZV9jb21tZW50c1wiPlxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImF2YXRhclwiIFtzdHlsZS5iYWNrZ3JvdW5kXT1cImJ1YmJsZUNvbG9yKG1zZy51c2VyKVwiPnt7IGluaXRpYWxzKG1zZy51c2VyKSB9fTwvZGl2PlxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtY2FyZFwiPlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2hhdC10b3BcIj5cclxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNoYXQtbmFtZVwiPnt7IG1zZy51c2VyIH19PC9zcGFuPlxyXG4gICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2hhdC10aW1lXCI+e3sgcmVsYXRpdmVUaW1lKG1zZy50aW1lc3RhbXApIH19PC9zcGFuPlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNoYXQtYnViYmxlXCIgW3N0eWxlLmJhY2tncm91bmRdPVwiYnViYmxlQ29sb3IobXNnLnVzZXIpXCI+XHJcbiAgICAgICAgICAgICAgPHAgKm5nSWY9XCJtc2cubWVzc2FnZVwiPnt7IG1zZy5tZXNzYWdlIH19PC9wPlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJtZWRpYS13cmFwcGVyXCIgKm5nRm9yPVwibGV0IGZpbGUgb2YgbXNnLmF0dGFjaG1lbnRzXCI+XHJcbiAgICAgICAgICAgICAgICA8aW1nXHJcbiAgICAgICAgICAgICAgICAgICpuZ0lmPVwiaXNJbWFnZShmaWxlLmZpbGVuYW1lKSAmJiBwcmV2aWV3KGZpbGUuZmlsZV9pZCkgYXMgc3JjXCJcclxuICAgICAgICAgICAgICAgICAgW3NyY109XCJzcmNcIlxyXG4gICAgICAgICAgICAgICAgICBjbGFzcz1cIm1lZGlhLWltZ1wiXHJcbiAgICAgICAgICAgICAgICAgIFthbHRdPVwiZmlsZS5maWxlbmFtZSB8fCAnSW1hZ2UnXCJcclxuICAgICAgICAgICAgICAgIC8+XHJcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmlsZS1mYWxsYmFja1wiICpuZ0lmPVwiIWlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgfHwgIXByZXZpZXcoZmlsZS5maWxlX2lkKVwiPlxyXG4gICAgICAgICAgICAgICAgICA8bWF0LWljb24+YXR0YWNoX2ZpbGU8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgICAgICA8c3Bhbj57eyBmaWxlLmZpbGVuYW1lIHx8ICdGaWxlJyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImF0dGFjaG1lbnQtYWN0aW9uc1wiPlxyXG4gICAgICAgICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiB0aXRsZT1cIkRvd25sb2FkXCIgKGNsaWNrKT1cImRvd25sb2FkKGZpbGUuZmlsZV9pZCwgZmlsZS5maWxlbmFtZSlcIj5cclxuICAgICAgICAgICAgICAgICAgICA8bWF0LWljb24+ZG93bmxvYWQ8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxhcHAtbWVzc2FnZS1pbnB1dFxyXG4gICAgICAgICpuZ0lmPVwidGlja2V0ICYmIHBhbmUgPT09ICdjaGF0J1wiXHJcbiAgICAgICAgW3Nob3dUaWNrZXRQaWNrZXJdPVwiZmFsc2VcIlxyXG4gICAgICAgIChtZXNzYWdlU2VudCk9XCJvblRleHQoJGV2ZW50KVwiXHJcbiAgICAgICAgKG1lc3NhZ2VXaXRoRmlsZXMpPVwib25GaWxlcygkZXZlbnQpXCJcclxuICAgICAgPjwvYXBwLW1lc3NhZ2UtaW5wdXQ+XHJcbiAgICAgIDxwIGNsYXNzPVwiZXJyb3JcIiAqbmdJZj1cImVycm9yICYmIHRpY2tldFwiPnt7IGVycm9yIH19PC9wPlxyXG4gICAgICA8L25nLWNvbnRhaW5lcj5cclxuICAgICAgPG5nLXRlbXBsYXRlICN0aWNrZXRTdGF0ZT5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiZW1wdHlcIj57eyBlcnJvciB8fCAobG9hZGluZyA/ICdMb2FkaW5nIHRpY2tldC4uLicgOiAnVGlja2V0IG5vdCBhdmFpbGFibGUuJykgfX08L2Rpdj5cclxuICAgICAgPC9uZy10ZW1wbGF0ZT5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgOmhvc3QgeyBkaXNwbGF5OiBibG9jazsgaGVpZ2h0OiAxMDAlOyB9XHJcbiAgICAudGlja2V0LWNoYXQge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwNDEzMjI7XHJcbiAgICAgIGNvbG9yOiAjZjhmYWZjO1xyXG4gICAgfVxyXG4gICAgLnRpY2tldC1oZWFkZXIsIC5jb21wb3Nlci1yb3csIC5jb21tZW50LXRvcCwgLnNlY3Rpb24tdGl0bGUsIC5maWxlLXJvdyB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGdhcDogOHB4O1xyXG4gICAgfVxyXG4gICAgLnRpY2tldC1oZWFkZXIgeyBwYWRkaW5nOiA4cHggOHB4IDA7IH1cclxuICAgIC50aWNrZXQtaGVhZGluZyB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IG1pbi13aWR0aDogMDsgfVxyXG4gICAgLnRpY2tldC1yZWYgeyBmb250LXdlaWdodDogNzAwOyB9XHJcbiAgICAudGlja2V0LXN0YXR1cywgLnRpY2tldC1tZXRhLCAuZW1wdHksIC5jb21tZW50LXRvcCBzcGFuOmxhc3QtY2hpbGQgeyBjb2xvcjogcmdiYSgyNTUsMjU1LDI1NSwwLjYpOyBmb250LXNpemU6IDEycHg7IH1cclxuICAgIC50aWNrZXQtYm9keSB7IGZsZXg6IDE7IG92ZXJmbG93OiBhdXRvOyBwYWRkaW5nOiAxMnB4IDE2cHggMjBweDsgZGlzcGxheTogZmxleDsgZmxleC1kaXJlY3Rpb246IGNvbHVtbjsgZ2FwOiAxMHB4OyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC50aWNrZXQtY29tbWVudHMsIC5jb21tZW50IHAge1xyXG4gICAgICBtYXJnaW46IDZweCAwIDA7XHJcbiAgICAgIHdoaXRlLXNwYWNlOiBwcmUtd3JhcDtcclxuICAgICAgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7XHJcbiAgICAgIHdvcmQtYnJlYWs6IGJyZWFrLXdvcmQ7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTNweDtcclxuICAgICAgbWF4LXdpZHRoOiAxMDAlO1xyXG4gICAgfVxyXG4gICAgLnNlY3Rpb24tdGl0bGUgeyBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47IG1hcmdpbi10b3A6IDhweDsgZm9udC1zaXplOiAxMnB4OyBmb250LXdlaWdodDogNzAwOyB0ZXh0LXRyYW5zZm9ybTogdXBwZXJjYXNlOyBsZXR0ZXItc3BhY2luZzogMC4wNGVtOyB9XHJcbiAgICAudGl0bGUtcm93IHsgZGlzcGxheTogZmxleDsgZ2FwOiA4cHg7IGFsaWduLWl0ZW1zOiBjZW50ZXI7IG1hcmdpbi1ib3R0b206IDhweDsgfVxyXG4gICAgLnRpdGxlLXJvdyAuZ3JvdyB7IGZsZXg6IDE7IH1cclxuICAgIC50ZXh0LWJ0biwgLmZpbGUtcm93LCAuaWNvbi1idG4sIC5zZW5kLWJ0biwgLnBlbmRpbmcgYnV0dG9uIHtcclxuICAgICAgYm9yZGVyOiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDtcclxuICAgICAgY29sb3I6ICM3ZGQzZmM7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuICAgIC5hdHRhY2gtZ3JpZCB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtd3JhcDogd3JhcDsgZ2FwOiA4cHg7IH1cclxuICAgIC5maWxlLW5hbWUgeyBmbGV4OiAxOyBtaW4td2lkdGg6IDA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB9XHJcbiAgICAudGlja2V0LXRhYnMgeyBkaXNwbGF5OiBmbGV4OyBnYXA6IDZweDsgcGFkZGluZzogOHB4IDEycHggMDsgfVxyXG4gICAgLnRpY2tldC10YWJzIGJ1dHRvbiB7XHJcbiAgICAgIGJvcmRlcjogMDsgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7IGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuNjUpO1xyXG4gICAgICBib3JkZXItYm90dG9tOiAycHggc29saWQgdHJhbnNwYXJlbnQ7IHBhZGRpbmc6IDhweCAxMHB4OyBjdXJzb3I6IHBvaW50ZXI7IGZvbnQtd2VpZ2h0OiA3MDA7XHJcbiAgICB9XHJcbiAgICAudGlja2V0LXRhYnMgYnV0dG9uLmFjdGl2ZSB7IGNvbG9yOiAjZmZmOyBib3JkZXItYm90dG9tLWNvbG9yOiAjN2ZiNGZmOyB9XHJcbiAgICAuY2hhdC1wYW5lIHsgZmxleDogMTsgb3ZlcmZsb3c6IGF1dG87IHBhZGRpbmc6IDEycHg7IGRpc3BsYXk6IGZsZXg7IGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47IGdhcDogMTJweDsgbWluLXdpZHRoOiAwOyB9XHJcbiAgICAuY2hhdC1yb3cgeyBkaXNwbGF5OiBmbGV4OyBnYXA6IDhweDsgYWxpZ24taXRlbXM6IGZsZXgtc3RhcnQ7IG1pbi13aWR0aDogMDsgfVxyXG4gICAgLmF2YXRhciB7XHJcbiAgICAgIHdpZHRoOiAzMnB4OyBoZWlnaHQ6IDMycHg7IGJvcmRlci1yYWRpdXM6IDUwJTsgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7IGFsaWduLWl0ZW1zOiBjZW50ZXI7IGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBmb250LXNpemU6IDExcHg7IGZvbnQtd2VpZ2h0OiA3MDA7IGNvbG9yOiAjZmZmO1xyXG4gICAgfVxyXG4gICAgLmNoYXQtY2FyZCB7IGZsZXg6IDAgMSBhdXRvOyBtYXgtd2lkdGg6IGNhbGMoMTAwJSAtIDQwcHgpOyBtaW4td2lkdGg6IDA7IH1cclxuICAgIC5jaGF0LXRvcCB7IGRpc3BsYXk6IGZsZXg7IGdhcDogOHB4OyBhbGlnbi1pdGVtczogYmFzZWxpbmU7IG1hcmdpbi1ib3R0b206IDRweDsgfVxyXG4gICAgLmNoYXQtbmFtZSB7IGZvbnQtc2l6ZTogMTJweDsgZm9udC13ZWlnaHQ6IDcwMDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC5jaGF0LXRpbWUgeyBmb250LXNpemU6IDExcHg7IGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuNTUpOyB3aGl0ZS1zcGFjZTogbm93cmFwOyB9XHJcbiAgICAudGlja2V0LWJvZHksIC5jaGF0LXBhbmUgeyBvdmVyc2Nyb2xsLWJlaGF2aW9yOiBjb250YWluOyB9XHJcbiAgICAuY2hhdC1jYXJkIHsgZmxleDogMCAxIGF1dG87IG1heC13aWR0aDogY2FsYygxMDAlIC0gNDBweCk7IG1pbi13aWR0aDogMDsgfVxyXG4gICAgLmNoYXQtYnViYmxlIHtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWJsb2NrO1xyXG4gICAgICB3aWR0aDogZml0LWNvbnRlbnQ7XHJcbiAgICAgIG1heC13aWR0aDogMTAwJTtcclxuICAgICAgYm94LXNpemluZzogYm9yZGVyLWJveDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTZweDsgcGFkZGluZzogMTBweCAxMnB4O1xyXG4gICAgfVxyXG4gICAgLmNoYXQtYnViYmxlIHAgeyBtYXJnaW46IDA7IHdoaXRlLXNwYWNlOiBwcmUtd3JhcDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IHdvcmQtYnJlYWs6IGJyZWFrLXdvcmQ7IH1cclxuICAgIC5zdWJ0YXNrLWFkZCB7IHBvc2l0aW9uOiByZWxhdGl2ZTsgfVxyXG4gICAgLnN1YnRhc2stYWRkIC5ncm93IHsgd2lkdGg6IDEwMCU7IHBhZGRpbmctcmlnaHQ6IDM2cHg7IH1cclxuICAgIC5zdWJ0YXNrLWFkZCAuc2VuZC1idG4ge1xyXG4gICAgICBwb3NpdGlvbjogYWJzb2x1dGU7IHJpZ2h0OiA0cHg7IHRvcDogNTAlOyB0cmFuc2Zvcm06IHRyYW5zbGF0ZVkoLTUwJSk7XHJcbiAgICAgIHdpZHRoOiAyOHB4OyBoZWlnaHQ6IDI4cHg7XHJcbiAgICB9XHJcbiAgICAubWVkaWEtd3JhcHBlciB7XHJcbiAgICAgIHBvc2l0aW9uOiByZWxhdGl2ZTsgd2lkdGg6IDIyMHB4OyBtYXgtd2lkdGg6IDEwMCU7IGhlaWdodDogMTYwcHg7IG1hcmdpbi10b3A6IDZweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4OyBvdmVyZmxvdzogaGlkZGVuOyBiYWNrZ3JvdW5kOiAjMGIxYzMwO1xyXG4gICAgfVxyXG4gICAgLmF0dGFjaC1ncmlkIC5tZWRpYS13cmFwcGVyIHsgd2lkdGg6IDIwMHB4OyBoZWlnaHQ6IDE1MHB4OyB9XHJcbiAgICAubWVkaWEtaW1nIHsgd2lkdGg6IDEwMCU7IGhlaWdodDogMTAwJTsgb2JqZWN0LWZpdDogY29udGFpbjsgY3Vyc29yOiB6b29tLWluOyBkaXNwbGF5OiBibG9jazsgfVxyXG4gICAgLmRyb3AtaG92ZXIgeyBvdXRsaW5lOiAycHggZGFzaGVkIHJnYmEoMTI3LCAxODAsIDI1NSwgMC43KTsgb3V0bGluZS1vZmZzZXQ6IC02cHg7IH1cclxuICAgIC5maWxlLWZhbGxiYWNrIHsgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjsgZ2FwOiA2cHg7IGhlaWdodDogMTAwJTsgcGFkZGluZzogOHB4OyBib3gtc2l6aW5nOiBib3JkZXItYm94OyB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIHtcclxuICAgICAgcG9zaXRpb246IGFic29sdXRlOyB0b3A6IDZweDsgcmlnaHQ6IDZweDsgZGlzcGxheTogZmxleDsgZ2FwOiA0cHg7XHJcbiAgICB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIGJ1dHRvbiB7XHJcbiAgICAgIHdpZHRoOiAyOHB4OyBoZWlnaHQ6IDI4cHg7IGJvcmRlcjogMDsgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDAsMCwwLDAuNTUpOyBjb2xvcjogI2ZmZjsgZGlzcGxheTogaW5saW5lLWZsZXg7IGFsaWduLWl0ZW1zOiBjZW50ZXI7IGp1c3RpZnktY29udGVudDogY2VudGVyOyBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcbiAgICAuYXR0YWNobWVudC1hY3Rpb25zIG1hdC1pY29uIHsgZm9udC1zaXplOiAxNnB4OyB3aWR0aDogMTZweDsgaGVpZ2h0OiAxNnB4OyB9XHJcbiAgICAuY29tcG9zZXItcm93IHtcclxuICAgICAgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGZsZXgtZW5kOyBnYXA6IDRweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjEpOyBib3JkZXItcmFkaXVzOiAyNHB4OyBwYWRkaW5nOiA0cHggNHB4IDRweCAxMnB4O1xyXG4gICAgfVxyXG4gICAgLm1lc3NhZ2UtdGV4dGFyZWEge1xyXG4gICAgICBmbGV4OiAxOyBtaW4td2lkdGg6IDA7IHdpZHRoOiAxMDAlOyBtYXgtaGVpZ2h0OiAxNDBweDsgcmVzaXplOiBub25lOyBvdmVyZmxvdy14OiBoaWRkZW47XHJcbiAgICAgIGJvcmRlcjogMDsgb3V0bGluZTogbm9uZTsgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7IGNvbG9yOiAjZmZmOyBmb250OiBpbmhlcml0OyBsaW5lLWhlaWdodDogMS40O1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB3b3JkLWJyZWFrOiBicmVhay13b3JkOyBwYWRkaW5nOiA4cHggMDtcclxuICAgIH1cclxuICAgIC5jb21wb3NlciB7IGJvcmRlci10b3A6IDFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMTIpOyBwYWRkaW5nOiAxMHB4IDEycHggMTRweDsgfVxyXG4gICAgc2VsZWN0LCAuZ3JvdywgLnBlb3BsZS1zZWFyY2ggaW5wdXQsIC5jb21wb3Nlci1yb3cgaW5wdXQge1xyXG4gICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgbWF4LXdpZHRoOiAxMDAlO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwZDI1NDA7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgIH1cclxuICAgIHNlbGVjdCBvcHRpb24geyBjb2xvcjogI2ZmZjsgYmFja2dyb3VuZDogIzBkMjU0MDsgfVxyXG4gICAgLmhpbnQgeyBmb250LXNpemU6IDEycHg7IGNvbG9yOiAjZmNkMzRkOyBtYXJnaW46IDA7IH1cclxuICAgIC5yb3ctYWN0aW9ucywgLnN1YnRhc2ssIC5wZXJzb24geyBkaXNwbGF5OiBmbGV4OyBnYXA6IDhweDsgYWxpZ24taXRlbXM6IGNlbnRlcjsgfVxyXG4gICAgLnBlcnNvbiB7IGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsgcGFkZGluZzogNHB4IDA7IH1cclxuICAgIC5yb2xlIHsgZm9udC1zaXplOiAxMXB4OyBjb2xvcjogcmdiYSgyNTUsMjU1LDI1NSwwLjU1KTsgfVxyXG4gICAgLnN1YnRhc2sgc3BhbiB7IGZsZXg6IDE7IG1pbi13aWR0aDogMDsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC5wZW9wbGUtc2VhcmNoLCAuY29udGFjdC1oaXQgeyBkaXNwbGF5OiBmbGV4OyBmbGV4LWRpcmVjdGlvbjogY29sdW1uOyBnYXA6IDRweDsgfVxyXG4gICAgLmNvbnRhY3QtaGl0IHtcclxuICAgICAgdGV4dC1hbGlnbjogbGVmdDtcclxuICAgICAgYm9yZGVyOiAwO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwyNTUsMjU1LDAuMDYpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG4gICAgLmlucHV0LXNoZWxsIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGZsZXgtZW5kO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LDI1NSwyNTUsMC4xKTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMjRweDtcclxuICAgICAgcGFkZGluZzogNHB4IDRweCA0cHggOHB4O1xyXG4gICAgfVxyXG4gICAgLmlucHV0LXNoZWxsIHRleHRhcmVhIHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgbWF4LWhlaWdodDogMTQwcHg7XHJcbiAgICAgIHJlc2l6ZTogbm9uZTtcclxuICAgICAgb3ZlcmZsb3cteDogaGlkZGVuO1xyXG4gICAgICBvdmVyZmxvdy15OiBhdXRvO1xyXG4gICAgICBib3JkZXI6IDA7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgcGFkZGluZzogOHB4IDRweDtcclxuICAgICAgZm9udDogaW5oZXJpdDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDEuNDtcclxuICAgICAgd2hpdGUtc3BhY2U6IHByZS13cmFwO1xyXG4gICAgICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTtcclxuICAgICAgd29yZC1icmVhazogYnJlYWstd29yZDtcclxuICAgIH1cclxuICAgIC5zZW5kLWJ0biwgLmljb24tYnRuIHtcclxuICAgICAgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIHdpZHRoOiAzNnB4O1xyXG4gICAgICBoZWlnaHQ6IDM2cHg7XHJcbiAgICAgIGJvcmRlcjogMDtcclxuICAgICAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwyNTUsMjU1LDAuODUpO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgIH1cclxuICAgIC5zZW5kLWJ0biBtYXQtaWNvbiwgLmljb24tYnRuIG1hdC1pY29uIHsgZm9udC1zaXplOiAyMHB4OyB3aWR0aDogMjBweDsgaGVpZ2h0OiAyMHB4OyB9XHJcbiAgICAucGVuZGluZyB7IGRpc3BsYXk6IGZsZXg7IGZsZXgtd3JhcDogd3JhcDsgZ2FwOiA2cHg7IG1hcmdpbi1ib3R0b206IDhweDsgZm9udC1zaXplOiAxMnB4OyB9XHJcbiAgICAucGVuZGluZyBzcGFuIHsgYmFja2dyb3VuZDogcmdiYSgyNTUsMjU1LDI1NSwwLjA4KTsgYm9yZGVyLXJhZGl1czogOTk5cHg7IHBhZGRpbmc6IDNweCA4cHg7IG1heC13aWR0aDogMTAwJTsgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7IH1cclxuICAgIC5lcnJvciB7IGNvbG9yOiAjZmNhNWE1OyBmb250LXNpemU6IDEycHg7IG1hcmdpbjogOHB4IDAgMDsgfVxyXG4gICAgLmVtcHR5IHsgcGFkZGluZzogNHB4IDA7IH1cclxuICAgIDpob3N0IHsgcG9zaXRpb246IHJlbGF0aXZlOyB9XHJcbiAgYF0sXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRDaGF0Q29tcG9uZW50IGltcGxlbWVudHMgT25Jbml0LCBPbkRlc3Ryb3kge1xyXG4gIHRpY2tldFJlZiA9ICcnO1xyXG4gIHRpY2tldDogTGlua2VkVGlja2V0IHwgbnVsbCA9IG51bGw7XHJcbiAgbG9hZGluZyA9IGZhbHNlO1xyXG4gIGJ1c3kgPSBmYWxzZTtcclxuICBlcnJvciA9ICcnO1xyXG4gIGRyYWZ0ID0gJyc7XHJcbiAgdGl0bGVEcmFmdCA9ICcnO1xyXG4gIGNvbW1lbnRGaWxlczogRmlsZVtdID0gW107XHJcbiAgc3VidGFza1RpdGxlID0gJyc7XHJcbiAgcGVvcGxlUXVlcnkgPSAnJztcclxuICBjb250YWN0czogQ29udGFjdFtdID0gW107XHJcbiAgZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgcGFuZTogJ2RldGFpbHMnIHwgJ2NoYXQnID0gJ2RldGFpbHMnO1xyXG4gIHJlYWRvbmx5IHN0YXR1c2VzID0gWydPcGVuJywgJ0luIFByb2dyZXNzJywgJ0F3YWl0aW5nIEZlZWRiYWNrJywgJ1Jlb3BlbmVkJywgJ0Nsb3NlZCddO1xyXG4gIHByaXZhdGUgcHJldmlld3MgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xyXG4gIHByaXZhdGUgc3ViID0gbmV3IFN1YnNjcmlwdGlvbigpO1xyXG4gIHByaXZhdGUgc3RvcExpdmU6ICgoKSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xyXG5cclxuICBjb25zdHJ1Y3RvcihcclxuICAgIHByaXZhdGUgc3RvcmU6IE1lc3NhZ2luZ1N0b3JlU2VydmljZSxcclxuICAgIHByaXZhdGUgdGlja2V0czogVGlja2V0TGlua1NlcnZpY2UsXHJcbiAgKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3ViLmFkZCh0aGlzLnN0b3JlLmFjdGl2ZVRpY2tldFJlZi5zdWJzY3JpYmUoKHJlZikgPT4ge1xyXG4gICAgICBpZiAoIXJlZiB8fCByZWYgPT09IHRoaXMudGlja2V0UmVmICYmIHRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICAgIHRoaXMudGlja2V0UmVmID0gcmVmO1xyXG4gICAgICB0aGlzLmxvYWQocmVmKTtcclxuICAgIH0pKTtcclxuICAgIHRoaXMuc3RvcExpdmUgPSB0aGlzLnRpY2tldHMuY29ubmVjdExpdmUoKGV2ZW50KSA9PiB7XHJcbiAgICAgIGlmIChldmVudC50aWNrZXRfcmVmID09PSB0aGlzLnRpY2tldFJlZikgdGhpcy5sb2FkKGV2ZW50LnRpY2tldF9yZWYsIHRydWUpO1xyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBuZ09uRGVzdHJveSgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3RvcExpdmU/LigpO1xyXG4gICAgdGhpcy5zdWIudW5zdWJzY3JpYmUoKTtcclxuICB9XHJcblxyXG4gIGdldCBhd2FpdGluZ0ZlZWRiYWNrKCk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICh0aGlzLnRpY2tldD8udGlja2V0X3N0YXR1cyB8fCAnJykudG9Mb3dlckNhc2UoKSA9PT0gJ2F3YWl0aW5nIGZlZWRiYWNrJztcclxuICB9XHJcblxyXG4gIGdldCB0aWNrZXRIZWFkaW5nKCk6IHN0cmluZyB7XHJcbiAgICBjb25zdCByZWYgPSAodGhpcy50aWNrZXQ/LnRpY2tldF9yZWYgfHwgdGhpcy50aWNrZXRSZWYgfHwgJ1RpY2tldCcpLnRyaW0oKTtcclxuICAgIGNvbnN0IHRpdGxlID0gKHRoaXMudGlja2V0Py50aXRsZSB8fCAnJykudHJpbSgpO1xyXG4gICAgcmV0dXJuIHRpdGxlID8gYCR7cmVmfSAke3RpdGxlfWAgOiByZWY7XHJcbiAgfVxyXG5cclxuICBnZXQgdGl0bGVDaGFuZ2VkKCk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuICh0aGlzLnRpdGxlRHJhZnQgfHwgJycpLnRyaW0oKSAhPT0gKHRoaXMudGlja2V0Py50aXRsZSB8fCAnJykudHJpbSgpO1xyXG4gIH1cclxuXHJcbiAgZ2V0IG1lbWJlcnMoKTogc3RyaW5nW10ge1xyXG4gICAgY29uc3QgcmF3ID0gdGhpcy50aWNrZXQ/LnVzZXJfaW5mb3JtYXRpb24/Lm1lbWJlcnM7XHJcbiAgICByZXR1cm4gQXJyYXkuaXNBcnJheShyYXcpID8gcmF3IDogW107XHJcbiAgfVxyXG5cclxuICBzYXZlVGl0bGUoKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICF0aGlzLnRpdGxlQ2hhbmdlZCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy5zZXRUaXRsZSh0aGlzLnRpY2tldC5waywgdGhpcy50aXRsZURyYWZ0KS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4ge1xyXG4gICAgICAgIHRoaXMudGlja2V0ID0gdXBkYXRlZDtcclxuICAgICAgICB0aGlzLnRpdGxlRHJhZnQgPSB1cGRhdGVkLnRpdGxlIHx8ICcnO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4ge1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSBlcnI/LmVycm9yPy5kZXRhaWwgfHwgJ0NvdWxkIG5vdCBzYXZlIHRoYXQgdGl0bGUuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgY2hhbmdlU3RhdHVzKG5leHQ6IHN0cmluZyk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhbmV4dCB8fCBuZXh0ID09PSB0aGlzLnRpY2tldC50aWNrZXRfc3RhdHVzKSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy5lcnJvciA9ICcnO1xyXG4gICAgdGhpcy50aWNrZXRzLnNldFN0YXR1cyh0aGlzLnRpY2tldC5waywgbmV4dCkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwZGF0ZWQpID0+IHsgdGhpcy50aWNrZXQgPSB1cGRhdGVkOyB0aGlzLmJ1c3kgPSBmYWxzZTsgfSxcclxuICAgICAgZXJyb3I6IChlcnIpID0+IHtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgY2hhbmdlIHRoZSBzdGF0dXMuJztcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgYWRkU3VidGFzaygpOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIXRoaXMuc3VidGFza1RpdGxlLnRyaW0oKSkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMudGlja2V0cy5hZGRTdWJ0YXNrKHRoaXMudGlja2V0LnBrLCB0aGlzLnN1YnRhc2tUaXRsZS50cmltKCkpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5zdWJ0YXNrVGl0bGUgPSAnJzsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgYWRkIHRoYXQgc3VidGFzay4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICB0b2dnbGVTdWJ0YXNrKGl0ZW06IFRpY2tldFN1YnRhc2spOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQpIHJldHVybjtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLnRpY2tldHMuc2V0U3VidGFza0RvbmUodGhpcy50aWNrZXQucGssIGl0ZW0uaWQsICFpdGVtLmRvbmUpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgdXBkYXRlIHRoYXQgc3VidGFzay4nOyB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBnZXQgY29udGFjdE1hdGNoZXMoKTogQ29udGFjdFtdIHtcclxuICAgIGNvbnN0IHF1ZXJ5ID0gdGhpcy5wZW9wbGVRdWVyeS50cmltKCkudG9Mb3dlckNhc2UoKTtcclxuICAgIGlmIChxdWVyeS5sZW5ndGggPCAxKSByZXR1cm4gW107XHJcbiAgICBjb25zdCB0YWtlbiA9IG5ldyBTZXQodGhpcy5tZW1iZXJzLm1hcCgoZW1haWwpID0+IGVtYWlsLnRvTG93ZXJDYXNlKCkpKTtcclxuICAgIHJldHVybiB0aGlzLmNvbnRhY3RzLmZpbHRlcigoY29udGFjdCkgPT4ge1xyXG4gICAgICBjb25zdCBlbWFpbCA9IChjb250YWN0LmVtYWlsIHx8ICcnKS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgICBpZiAoIWVtYWlsIHx8IHRha2VuLmhhcyhlbWFpbCkpIHJldHVybiBmYWxzZTtcclxuICAgICAgY29uc3QgbGFiZWwgPSB0aGlzLmNvbnRhY3RMYWJlbChjb250YWN0KS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgICByZXR1cm4gbGFiZWwuaW5jbHVkZXMocXVlcnkpIHx8IGVtYWlsLmluY2x1ZGVzKHF1ZXJ5KTtcclxuICAgIH0pLnNsaWNlKDAsIDYpO1xyXG4gIH1cclxuXHJcbiAgY29udGFjdExhYmVsKGNvbnRhY3Q6IENvbnRhY3QpOiBzdHJpbmcge1xyXG4gICAgcmV0dXJuIGdldENvbnRhY3REaXNwbGF5TmFtZShjb250YWN0KTtcclxuICB9XHJcblxyXG4gIGFkZENvbnRhY3QoY29udGFjdDogQ29udGFjdCk6IHZvaWQge1xyXG4gICAgaWYgKCFjb250YWN0LmVtYWlsKSByZXR1cm47XHJcbiAgICB0aGlzLnBlb3BsZVF1ZXJ5ID0gJyc7XHJcbiAgICB0aGlzLmFkZE1lbWJlcihjb250YWN0LmVtYWlsKTtcclxuICB9XHJcblxyXG4gIGFkZE1lbWJlcihlbWFpbDogc3RyaW5nKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0IHx8ICFlbWFpbC50cmltKCkpIHJldHVybjtcclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLnRpY2tldHMuYWRkTWVtYmVyKHRoaXMudGlja2V0LnBrLCBlbWFpbC50cmltKCkpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgYWRkIHRoYXQgcGVyc29uLic7IH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIHJlbW92ZU1lbWJlcihlbWFpbDogc3RyaW5nKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMudGlja2V0KSByZXR1cm47XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy50aWNrZXRzLnJlbW92ZU1lbWJlcih0aGlzLnRpY2tldC5waywgZW1haWwpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7IHRoaXMudGlja2V0ID0gdXBkYXRlZDsgdGhpcy5idXN5ID0gZmFsc2U7IH0sXHJcbiAgICAgIGVycm9yOiAoZXJyKSA9PiB7IHRoaXMuYnVzeSA9IGZhbHNlOyB0aGlzLmVycm9yID0gZXJyPy5lcnJvcj8uZGV0YWlsIHx8ICdDb3VsZCBub3QgcmVtb3ZlIHRoYXQgcGVyc29uLic7IH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGdyb3dDb21wb3NlcihldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGFyZWEgPSBldmVudC50YXJnZXQgYXMgSFRNTFRleHRBcmVhRWxlbWVudDtcclxuICAgIGFyZWEuc3R5bGUuaGVpZ2h0ID0gJ2F1dG8nO1xyXG4gICAgYXJlYS5zdHlsZS5oZWlnaHQgPSBNYXRoLm1pbihhcmVhLnNjcm9sbEhlaWdodCwgMTQwKSArICdweCc7XHJcbiAgfVxyXG5cclxuICBiYWNrKCk6IHZvaWQge1xyXG4gICAgdGhpcy5zdG9yZS5jbG9zZVRpY2tldCgpO1xyXG4gIH1cclxuXHJcbiAgb25Db21tZW50RmlsZXMoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBpbnB1dCA9IGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50O1xyXG4gICAgaWYgKCFpbnB1dC5maWxlcz8ubGVuZ3RoKSByZXR1cm47XHJcbiAgICB0aGlzLmNvbW1lbnRGaWxlcyA9IFsuLi50aGlzLmNvbW1lbnRGaWxlcywgLi4uQXJyYXkuZnJvbShpbnB1dC5maWxlcyldO1xyXG4gICAgaW5wdXQudmFsdWUgPSAnJztcclxuICB9XHJcblxyXG4gIG9uVGlja2V0RmlsZXMoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBpbnB1dCA9IGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50O1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCAhaW5wdXQuZmlsZXM/Lmxlbmd0aCkgcmV0dXJuO1xyXG4gICAgY29uc3QgZmlsZXMgPSBBcnJheS5mcm9tKGlucHV0LmZpbGVzKTtcclxuICAgIGlucHV0LnZhbHVlID0gJyc7XHJcbiAgICB0aGlzLmJ1c3kgPSB0cnVlO1xyXG4gICAgdGhpcy5lcnJvciA9ICcnO1xyXG4gICAgdGhpcy50aWNrZXRzLnVwbG9hZEZpbGVzKGZpbGVzKS5waXBlKFxyXG4gICAgICBzd2l0Y2hNYXAoKHVwbG9hZGVkKSA9PiB0aGlzLnRpY2tldHMuYWRkQXR0YWNobWVudHModGhpcy50aWNrZXQhLnBrLCB1cGxvYWRlZCkpLFxyXG4gICAgKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4ge1xyXG4gICAgICAgIHRoaXMudGlja2V0ID0gdXBkYXRlZDtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRJbWFnZVByZXZpZXdzKHVwZGF0ZWQpO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKCkgPT4ge1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSAnQ291bGQgbm90IGFkZCB0aG9zZSBmaWxlcyB0byB0aGUgdGlja2V0Lic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGluaXRpYWxzKHVzZXI6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICBjb25zdCBwYXJ0cyA9ICh1c2VyIHx8ICc/Jykuc3BsaXQoL1tcXHMuQF0rLykuZmlsdGVyKEJvb2xlYW4pO1xyXG4gICAgcmV0dXJuICgocGFydHNbMF0/LlswXSB8fCAnJykgKyAocGFydHNbMV0/LlswXSB8fCAnJykpLnRvVXBwZXJDYXNlKCkgfHwgJz8nO1xyXG4gIH1cclxuXHJcbiAgcmVsYXRpdmVUaW1lKHZhbHVlOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgY29uc3QgdGhlbiA9IG5ldyBEYXRlKHZhbHVlKS5nZXRUaW1lKCk7XHJcbiAgICBpZiAoIU51bWJlci5pc0Zpbml0ZSh0aGVuKSkgcmV0dXJuICcnO1xyXG4gICAgY29uc3QgbWlucyA9IE1hdGgubWF4KDAsIE1hdGgucm91bmQoKERhdGUubm93KCkgLSB0aGVuKSAvIDYwMDAwKSk7XHJcbiAgICBpZiAobWlucyA8IDEpIHJldHVybiAnbm93JztcclxuICAgIGlmIChtaW5zIDwgNjApIHJldHVybiBgJHttaW5zfW0gYWdvYDtcclxuICAgIGNvbnN0IGhvdXJzID0gTWF0aC5yb3VuZChtaW5zIC8gNjApO1xyXG4gICAgaWYgKGhvdXJzIDwgMjQpIHJldHVybiBgJHtob3Vyc31oIGFnb2A7XHJcbiAgICBjb25zdCBkYXlzID0gTWF0aC5yb3VuZChob3VycyAvIDI0KTtcclxuICAgIHJldHVybiBgJHtkYXlzfWQgYWdvYDtcclxuICB9XHJcblxyXG4gIGNhblJlbW92ZVN1YnRhc2soaXRlbTogVGlja2V0U3VidGFzayk6IGJvb2xlYW4ge1xyXG4gICAgY29uc3QgbWluZSA9ICh0aGlzLnRpY2tldHMuYWN0b3IgfHwgJycpLnRyaW0oKS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgcmV0dXJuICEhbWluZSAmJiBtaW5lID09PSAoaXRlbS5hZGRlZF9ieSB8fCAnJykudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgfVxyXG5cclxuICByZW1vdmVTdWJ0YXNrKGl0ZW06IFRpY2tldFN1YnRhc2spOiB2b2lkIHtcclxuICAgIGlmICghdGhpcy50aWNrZXQgfHwgIXRoaXMuY2FuUmVtb3ZlU3VidGFzayhpdGVtKSkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMudGlja2V0cy5yZW1vdmVTdWJ0YXNrKHRoaXMudGlja2V0LnBrLCBpdGVtLmlkKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4geyB0aGlzLnRpY2tldCA9IHVwZGF0ZWQ7IHRoaXMuYnVzeSA9IGZhbHNlOyB9LFxyXG4gICAgICBlcnJvcjogKGVycikgPT4geyB0aGlzLmJ1c3kgPSBmYWxzZTsgdGhpcy5lcnJvciA9IGVycj8uZXJyb3I/LmRldGFpbCB8fCAnQ291bGQgbm90IHJlbW92ZSB0aGF0IHN1YnRhc2suJzsgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgYnViYmxlQ29sb3IodXNlcjogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIGNvbnN0IGNvbG9ycyA9IFsnIzBkMjU0MCcsICcjMWQ0ZTNhJywgJyM0YTJjNGEnLCAnIzNkM2ExZicsICcjMWUzYTVmJywgJyMzYTJhMWEnLCAnIzI0MzA0NCcsICcjMTIzNDNiJ107XHJcbiAgICBsZXQgaGFzaCA9IDA7XHJcbiAgICBmb3IgKGNvbnN0IGNoIG9mIHVzZXIgfHwgJz8nKSBoYXNoID0gKGhhc2ggKiAzMyArIGNoLmNoYXJDb2RlQXQoMCkpID4+PiAwO1xyXG4gICAgcmV0dXJuIGNvbG9yc1toYXNoICUgY29sb3JzLmxlbmd0aF07XHJcbiAgfVxyXG5cclxuICBvblBhc3RlKGV2ZW50OiBDbGlwYm9hcmRFdmVudCk6IHZvaWQge1xyXG4gICAgY29uc3QgdGFyZ2V0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcclxuICAgIGlmICh0YXJnZXQ/LmNsb3Nlc3QoJ3RleHRhcmVhLCBpbnB1dCcpKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IGZpbGVzRnJvbUNsaXBib2FyZChldmVudCk7XHJcbiAgICBpZiAoIWZpbGVzLmxlbmd0aCkgcmV0dXJuO1xyXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcclxuICAgIHRoaXMudGFrZUZpbGVzKGZpbGVzKTtcclxuICB9XHJcblxyXG4gIG9uRHJhZ092ZXIoZXZlbnQ6IERyYWdFdmVudCk6IHZvaWQge1xyXG4gICAgaWYgKCFkcmFnSGFzRmlsZXMoZXZlbnQpKSByZXR1cm47XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgaWYgKGV2ZW50LmRhdGFUcmFuc2ZlcikgZXZlbnQuZGF0YVRyYW5zZmVyLmRyb3BFZmZlY3QgPSAnY29weSc7XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IHRydWU7XHJcbiAgfVxyXG5cclxuICBvbkRyYWdMZWF2ZShldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBuZXh0ID0gZXZlbnQucmVsYXRlZFRhcmdldCBhcyBOb2RlIHwgbnVsbDtcclxuICAgIGlmIChuZXh0ICYmIChldmVudC5jdXJyZW50VGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jb250YWlucyhuZXh0KSkgcmV0dXJuO1xyXG4gICAgdGhpcy5kcm9wSG92ZXIgPSBmYWxzZTtcclxuICB9XHJcblxyXG4gIG9uRHJvcChldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBpZiAoIWRyYWdIYXNGaWxlcyhldmVudCkpIHJldHVybjtcclxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gICAgdGhpcy50YWtlRmlsZXMoQXJyYXkuZnJvbShldmVudC5kYXRhVHJhbnNmZXI/LmZpbGVzIHx8IFtdKSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIHRha2VGaWxlcyhmaWxlczogRmlsZVtdKTogdm9pZCB7XHJcbiAgICBpZiAoIWZpbGVzLmxlbmd0aCB8fCAhdGhpcy50aWNrZXQpIHJldHVybjtcclxuICAgIGlmICh0aGlzLnBhbmUgPT09ICdjaGF0Jykge1xyXG4gICAgICB0aGlzLnBvc3RNZXNzYWdlKCcnLCBmaWxlcyk7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIHRoaXMuYnVzeSA9IHRydWU7XHJcbiAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICB0aGlzLnRpY2tldHMudXBsb2FkRmlsZXMoZmlsZXMpLnBpcGUoXHJcbiAgICAgIHN3aXRjaE1hcCgodXBsb2FkZWQpID0+IHRoaXMudGlja2V0cy5hZGRBdHRhY2htZW50cyh0aGlzLnRpY2tldCEucGssIHVwbG9hZGVkKSksXHJcbiAgICApLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGRhdGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy50aWNrZXQgPSB1cGRhdGVkO1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEltYWdlUHJldmlld3ModXBkYXRlZCk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoKSA9PiB7XHJcbiAgICAgICAgdGhpcy5idXN5ID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5lcnJvciA9ICdDb3VsZCBub3QgYWRkIHRob3NlIGZpbGVzLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIG9uVGV4dChwYXlsb2FkOiBNZXNzYWdlVGV4dFBheWxvYWQpOiB2b2lkIHtcclxuICAgIHRoaXMucG9zdE1lc3NhZ2UocGF5bG9hZC50ZXh0LCBbXSk7XHJcbiAgfVxyXG5cclxuICBvbkZpbGVzKHBheWxvYWQ6IE1lc3NhZ2VQYXlsb2FkKTogdm9pZCB7XHJcbiAgICB0aGlzLnBvc3RNZXNzYWdlKHBheWxvYWQudGV4dCwgcGF5bG9hZC5maWxlcyk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIHBvc3RNZXNzYWdlKHRleHQ6IHN0cmluZywgZmlsZXM6IEZpbGVbXSk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLnRpY2tldCB8fCB0aGlzLmJ1c3kpIHJldHVybjtcclxuICAgIGNvbnN0IGJvZHkgPSAodGV4dCB8fCAnJykudHJpbSgpO1xyXG4gICAgaWYgKCFib2R5ICYmIGZpbGVzLmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xyXG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcclxuICAgIHRoaXMuZXJyb3IgPSAnJztcclxuICAgIHRoaXMudGlja2V0cy51cGxvYWRGaWxlcyhmaWxlcykucGlwZShcclxuICAgICAgc3dpdGNoTWFwKCh1cGxvYWRlZCkgPT4gdGhpcy50aWNrZXRzLmFkZENvbW1lbnQodGhpcy50aWNrZXQhLnBrLCBib2R5LCB1cGxvYWRlZCkpLFxyXG4gICAgKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBkYXRlZCkgPT4ge1xyXG4gICAgICAgIHRoaXMudGlja2V0ID0gdXBkYXRlZDtcclxuICAgICAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRJbWFnZVByZXZpZXdzKHVwZGF0ZWQpO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKCkgPT4ge1xyXG4gICAgICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZXJyb3IgPSAnQ291bGQgbm90IHBvc3QgdGhhdCBtZXNzYWdlLic7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGlzSW1hZ2UoZmlsZW5hbWU/OiBzdHJpbmcpOiBib29sZWFuIHtcclxuICAgIHJldHVybiAhIWZpbGVuYW1lICYmIC9cXC4ocG5nfGpwZT9nfGdpZnxibXB8d2VicHxzdmd8aWNvfHRpZmY/KSQvaS50ZXN0KGZpbGVuYW1lKTtcclxuICB9XHJcblxyXG4gIHByZXZpZXcoZmlsZUlkOiBzdHJpbmcpOiBzdHJpbmcgfCBudWxsIHtcclxuICAgIHJldHVybiB0aGlzLnByZXZpZXdzLmdldChmaWxlSWQpIHx8IG51bGw7XHJcbiAgfVxyXG5cclxuICBkb3dubG9hZChmaWxlSWQ6IHN0cmluZywgZmlsZW5hbWU/OiBzdHJpbmcpOiB2b2lkIHtcclxuICAgIHRoaXMudGlja2V0cy5kb3dubG9hZEZpbGUoZmlsZUlkLCBmaWxlbmFtZSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWRJbWFnZVByZXZpZXdzKHRpY2tldDogTGlua2VkVGlja2V0KTogdm9pZCB7XHJcbiAgICBjb25zdCBmaWxlcyA9IFtcclxuICAgICAgLi4uKHRpY2tldC5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICAgIC4uLih0aWNrZXQuc2VydmljZV9jb21tZW50cyB8fCBbXSkuZmxhdE1hcCgobWVzc2FnZSkgPT4gbWVzc2FnZS5hdHRhY2htZW50cyB8fCBbXSksXHJcbiAgICBdO1xyXG4gICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XHJcbiAgICAgIGlmICghZmlsZS5maWxlX2lkIHx8ICF0aGlzLmlzSW1hZ2UoZmlsZS5maWxlbmFtZSkgfHwgdGhpcy5wcmV2aWV3cy5oYXMoZmlsZS5maWxlX2lkKSkgY29udGludWU7XHJcbiAgICAgIHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgJycpO1xyXG4gICAgICB0aGlzLnRpY2tldHMuZmlsZURhdGFVcmwoZmlsZS5maWxlX2lkKS5zdWJzY3JpYmUoe1xyXG4gICAgICAgIG5leHQ6ICh1cmwpID0+IHRoaXMucHJldmlld3Muc2V0KGZpbGUuZmlsZV9pZCwgdXJsKSxcclxuICAgICAgICBlcnJvcjogKCkgPT4gdGhpcy5wcmV2aWV3cy5kZWxldGUoZmlsZS5maWxlX2lkKSxcclxuICAgICAgfSk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWQocmVmOiBzdHJpbmcsIHNpbGVudCA9IGZhbHNlKTogdm9pZCB7XHJcbiAgICBpZiAoIXNpbGVudCkge1xyXG4gICAgICB0aGlzLmxvYWRpbmcgPSB0cnVlO1xyXG4gICAgICB0aGlzLmVycm9yID0gJyc7XHJcbiAgICAgIHRoaXMudGlja2V0ID0gbnVsbDtcclxuICAgICAgdGhpcy5jb250YWN0cyA9IFtdO1xyXG4gICAgfVxyXG4gICAgdGhpcy50aWNrZXRzLmdldFRpY2tldChyZWYpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh0aWNrZXQpID0+IHtcclxuICAgICAgICB0aGlzLnRpY2tldCA9IHRpY2tldDtcclxuICAgICAgICB0aGlzLnRpdGxlRHJhZnQgPSB0aWNrZXQudGl0bGUgfHwgJyc7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkSW1hZ2VQcmV2aWV3cyh0aWNrZXQpO1xyXG4gICAgICAgIHRoaXMubG9hZE1lbWJlckNhbmRpZGF0ZXModGlja2V0LnBrKTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6ICgpID0+IHtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmVycm9yID0gYENvdWxkIG5vdCBvcGVuICR7cmVmfS5gO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGxvYWRNZW1iZXJDYW5kaWRhdGVzKHBrOiBudW1iZXIpOiB2b2lkIHtcclxuICAgIHRoaXMudGlja2V0cy5tZW1iZXJDYW5kaWRhdGVzKHBrKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAocm93cykgPT4ge1xyXG4gICAgICAgIHRoaXMuY29udGFjdHMgPSAocm93cyB8fCBbXSkubWFwKChyb3cpID0+ICh7XHJcbiAgICAgICAgICBjb250YWN0X2lkOiBTdHJpbmcocm93LmNvbnRhY3RfaWQpLFxyXG4gICAgICAgICAgdXNlcl9naWQ6ICcnLFxyXG4gICAgICAgICAgdXNlcm5hbWU6IHJvdy51c2VybmFtZSxcclxuICAgICAgICAgIGZpcnN0X25hbWU6IHJvdy5maXJzdF9uYW1lLFxyXG4gICAgICAgICAgbGFzdF9uYW1lOiByb3cubGFzdF9uYW1lLFxyXG4gICAgICAgICAgZW1haWw6IHJvdy5lbWFpbCB8fCAnJyxcclxuICAgICAgICAgIGNvbXBhbnlfbmFtZTogcm93LmNvbXBhbnkgfHwgJycsXHJcbiAgICAgICAgICBpc19hY3RpdmU6IHRydWUsXHJcbiAgICAgICAgfSkpO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKCkgPT4ge1xyXG4gICAgICAgIHRoaXMuY29udGFjdHMgPSBbXTtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxufVxyXG4iXX0=