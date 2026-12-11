import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import { MessageInputComponent, MessagePayload, MessageTextPayload } from '../message-input/message-input.component';
import { MessagingStoreService } from '../../services/messaging-store.service';
import { Contact, getContactDisplayName } from '../../models/messaging.models';
import { dragHasFiles, filesFromClipboard } from '../../utils/clipboard-files';
import { LinkedTicket, TicketLinkService, TicketSubtask } from '../../services/ticket-link.service';

/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
@Component({
  selector: 'app-ticket-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MessageInputComponent],
  template: `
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
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .ticket-chat {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: #041322;
      color: #f8fafc;
    }
    .ticket-header, .composer-row, .comment-top, .section-title, .file-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .ticket-header { padding: 8px 8px 0; }
    .ticket-heading { display: flex; flex-direction: column; min-width: 0; }
    .ticket-ref { font-weight: 700; }
    .ticket-status, .ticket-meta, .empty, .comment-top span:last-child { color: rgba(255,255,255,0.6); font-size: 12px; }
    .ticket-body { flex: 1; overflow: auto; padding: 12px 16px 20px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .ticket-comments, .comment p {
      margin: 6px 0 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
      font-size: 13px;
      max-width: 100%;
    }
    .section-title { justify-content: space-between; margin-top: 8px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    .title-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
    .title-row .grow { flex: 1; }
    .text-btn, .file-row, .icon-btn, .send-btn, .pending button {
      border: 0;
      background: transparent;
      color: #7dd3fc;
      cursor: pointer;
    }
    .attach-grid { display: flex; flex-wrap: wrap; gap: 8px; }
    .file-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .ticket-tabs { display: flex; gap: 6px; padding: 8px 12px 0; }
    .ticket-tabs button {
      border: 0; background: transparent; color: rgba(255,255,255,0.65);
      border-bottom: 2px solid transparent; padding: 8px 10px; cursor: pointer; font-weight: 700;
    }
    .ticket-tabs button.active { color: #fff; border-bottom-color: #7fb4ff; }
    .chat-pane { flex: 1; overflow: auto; padding: 12px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .chat-row { display: flex; gap: 8px; align-items: flex-start; min-width: 0; }
    .avatar {
      width: 32px; height: 32px; border-radius: 50%; flex: 0 0 auto;
      display: flex; align-items: center; justify-content: center;
      font-size: 11px; font-weight: 700; color: #fff;
    }
    .chat-card { flex: 0 1 auto; max-width: calc(100% - 40px); min-width: 0; }
    .chat-top { display: flex; gap: 8px; align-items: baseline; margin-bottom: 4px; }
    .chat-name { font-size: 12px; font-weight: 700; overflow-wrap: anywhere; }
    .chat-time { font-size: 11px; color: rgba(255,255,255,0.55); white-space: nowrap; }
    .ticket-body, .chat-pane { overscroll-behavior: contain; }
    .chat-card { flex: 0 1 auto; max-width: calc(100% - 40px); min-width: 0; }
    .chat-bubble {
      display: inline-block;
      width: fit-content;
      max-width: 100%;
      box-sizing: border-box;
      border-radius: 16px; padding: 10px 12px;
    }
    .chat-bubble p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
    .subtask-add { position: relative; }
    .subtask-add .grow { width: 100%; padding-right: 36px; }
    .subtask-add .send-btn {
      position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
      width: 28px; height: 28px;
    }
    .media-wrapper {
      position: relative; width: 220px; max-width: 100%; height: 160px; margin-top: 6px;
      border-radius: 8px; overflow: hidden; background: #0b1c30;
    }
    .attach-grid .media-wrapper { width: 200px; height: 150px; }
    .media-img { width: 100%; height: 100%; object-fit: contain; cursor: zoom-in; display: block; }
    .drop-hover { outline: 2px dashed rgba(127, 180, 255, 0.7); outline-offset: -6px; }
    .file-fallback { display: flex; align-items: center; gap: 6px; height: 100%; padding: 8px; box-sizing: border-box; }
    .attachment-actions {
      position: absolute; top: 6px; right: 6px; display: flex; gap: 4px;
    }
    .attachment-actions button {
      width: 28px; height: 28px; border: 0; border-radius: 8px;
      background: rgba(0,0,0,0.55); color: #fff; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .attachment-actions mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .composer-row {
      display: flex; align-items: flex-end; gap: 4px;
      background: rgba(255,255,255,0.1); border-radius: 24px; padding: 4px 4px 4px 12px;
    }
    .message-textarea {
      flex: 1; min-width: 0; width: 100%; max-height: 140px; resize: none; overflow-x: hidden;
      border: 0; outline: none; background: transparent; color: #fff; font: inherit; line-height: 1.4;
      white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; padding: 8px 0;
    }
    .composer { border-top: 1px solid rgba(255,255,255,0.12); padding: 10px 12px 14px; }
    select, .grow, .people-search input, .composer-row input {
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.18);
      background: #0d2540;
      color: #fff;
      padding: 8px 10px;
    }
    select option { color: #fff; background: #0d2540; }
    .hint { font-size: 12px; color: #fcd34d; margin: 0; }
    .row-actions, .subtask, .person { display: flex; gap: 8px; align-items: center; }
    .person { justify-content: space-between; padding: 4px 0; }
    .role { font-size: 11px; color: rgba(255,255,255,0.55); }
    .subtask span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .people-search, .contact-hit { display: flex; flex-direction: column; gap: 4px; }
    .contact-hit {
      text-align: left;
      border: 0;
      background: rgba(255,255,255,0.06);
      color: #fff;
      border-radius: 8px;
      padding: 8px 10px;
      cursor: pointer;
    }
    .input-shell {
      display: flex;
      align-items: flex-end;
      gap: 4px;
      width: 100%;
      box-sizing: border-box;
      background: rgba(255,255,255,0.1);
      border-radius: 24px;
      padding: 4px 4px 4px 8px;
    }
    .input-shell textarea {
      flex: 1;
      min-width: 0;
      width: 100%;
      max-height: 140px;
      resize: none;
      overflow-x: hidden;
      overflow-y: auto;
      border: 0;
      background: transparent;
      color: #fff;
      padding: 8px 4px;
      font: inherit;
      line-height: 1.4;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .send-btn, .icon-btn {
      flex: 0 0 auto;
      width: 36px;
      height: 36px;
      border: 0;
      background: transparent;
      color: rgba(255,255,255,0.85);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .send-btn mat-icon, .icon-btn mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .pending { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; font-size: 12px; }
    .pending span { background: rgba(255,255,255,0.08); border-radius: 999px; padding: 3px 8px; max-width: 100%; overflow-wrap: anywhere; }
    .error { color: #fca5a5; font-size: 12px; margin: 8px 0 0; }
    .empty { padding: 4px 0; }
    .viewer {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.82);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      z-index: 5;
    }
    .viewer img { max-width: 92%; max-height: 75%; object-fit: contain; }
    .viewer-actions { display: flex; gap: 8px; }
    :host { position: relative; }
  `],
})
export class TicketChatComponent implements OnInit, OnDestroy {
  @Output() lightboxOpen = new EventEmitter<string>();
  ticketRef = '';
  ticket: LinkedTicket | null = null;
  loading = false;
  busy = false;
  error = '';
  draft = '';
  titleDraft = '';
  commentFiles: File[] = [];
  subtaskTitle = '';
  peopleQuery = '';
  contacts: Contact[] = [];
  viewerUrl = '';
  viewerName = '';
  viewerId = '';
  dropHover = false;
  pane: 'details' | 'chat' = 'details';
  readonly statuses = ['Open', 'In Progress', 'Awaiting Feedback', 'Reopened', 'Closed'];
  private previews = new Map<string, string>();
  private sub = new Subscription();
  private stopLive: (() => void) | null = null;

  constructor(
    private store: MessagingStoreService,
    private tickets: TicketLinkService,
  ) {}

  ngOnInit(): void {
    this.sub.add(this.store.activeTicketRef.subscribe((ref) => {
      if (!ref || ref === this.ticketRef && this.ticket) return;
      this.ticketRef = ref;
      this.load(ref);
    }));
    this.stopLive = this.tickets.connectLive((event) => {
      if (event.ticket_ref === this.ticketRef) this.load(event.ticket_ref, true);
    });
  }

  ngOnDestroy(): void {
    this.stopLive?.();
    this.sub.unsubscribe();
  }

  get awaitingFeedback(): boolean {
    return (this.ticket?.ticket_status || '').toLowerCase() === 'awaiting feedback';
  }

  get ticketHeading(): string {
    const ref = (this.ticket?.ticket_ref || this.ticketRef || 'Ticket').trim();
    const title = (this.ticket?.title || '').trim();
    return title ? `${ref} ${title}` : ref;
  }

  get titleChanged(): boolean {
    return (this.titleDraft || '').trim() !== (this.ticket?.title || '').trim();
  }

  get members(): string[] {
    const raw = this.ticket?.user_information?.members;
    return Array.isArray(raw) ? raw : [];
  }

  saveTitle(): void {
    if (!this.ticket || !this.titleChanged) return;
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

  changeStatus(next: string): void {
    if (!this.ticket || !next || next === this.ticket.ticket_status) return;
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

  addSubtask(): void {
    if (!this.ticket || !this.subtaskTitle.trim()) return;
    this.busy = true;
    this.tickets.addSubtask(this.ticket.pk, this.subtaskTitle.trim()).subscribe({
      next: (updated) => { this.ticket = updated; this.subtaskTitle = ''; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that subtask.'; },
    });
  }

  toggleSubtask(item: TicketSubtask): void {
    if (!this.ticket) return;
    this.busy = true;
    this.tickets.setSubtaskDone(this.ticket.pk, item.id, !item.done).subscribe({
      next: (updated) => { this.ticket = updated; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not update that subtask.'; },
    });
  }

  get contactMatches(): Contact[] {
    const query = this.peopleQuery.trim().toLowerCase();
    if (query.length < 1) return [];
    const taken = new Set(this.members.map((email) => email.toLowerCase()));
    return this.contacts.filter((contact) => {
      const email = (contact.email || '').toLowerCase();
      if (!email || taken.has(email)) return false;
      const label = this.contactLabel(contact).toLowerCase();
      return label.includes(query) || email.includes(query);
    }).slice(0, 6);
  }

  contactLabel(contact: Contact): string {
    return getContactDisplayName(contact);
  }

  addContact(contact: Contact): void {
    if (!contact.email) return;
    this.peopleQuery = '';
    this.addMember(contact.email);
  }

  addMember(email: string): void {
    if (!this.ticket || !email.trim()) return;
    this.busy = true;
    this.tickets.addMember(this.ticket.pk, email.trim()).subscribe({
      next: (updated) => { this.ticket = updated; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that person.'; },
    });
  }

  removeMember(email: string): void {
    if (!this.ticket) return;
    this.busy = true;
    this.tickets.removeMember(this.ticket.pk, email).subscribe({
      next: (updated) => { this.ticket = updated; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that person.'; },
    });
  }

  growComposer(event: Event): void {
    const area = event.target as HTMLTextAreaElement;
    area.style.height = 'auto';
    area.style.height = Math.min(area.scrollHeight, 140) + 'px';
  }

  viewFile(fileId: string, filename?: string): void {
    const open = (url: string) => {
      if (!url) return;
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

  back(): void {
    this.store.closeTicket();
  }

  onCommentFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    this.commentFiles = [...this.commentFiles, ...Array.from(input.files)];
    input.value = '';
  }

  onTicketFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.ticket || !input.files?.length) return;
    const files = Array.from(input.files);
    input.value = '';
    this.busy = true;
    this.error = '';
    this.tickets.uploadFiles(files).pipe(
      switchMap((uploaded) => this.tickets.addAttachments(this.ticket!.pk, uploaded)),
    ).subscribe({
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

  initials(user: string): string {
    const parts = (user || '?').split(/[\s.@]+/).filter(Boolean);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
  }

  relativeTime(value: string): string {
    const then = new Date(value).getTime();
    if (!Number.isFinite(then)) return '';
    const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    return `${days}d ago`;
  }

  canRemoveSubtask(item: TicketSubtask): boolean {
    const mine = (this.tickets.actor || '').trim().toLowerCase();
    return !!mine && mine === (item.added_by || '').trim().toLowerCase();
  }

  removeSubtask(item: TicketSubtask): void {
    if (!this.ticket || !this.canRemoveSubtask(item)) return;
    this.busy = true;
    this.tickets.removeSubtask(this.ticket.pk, item.id).subscribe({
      next: (updated) => { this.ticket = updated; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that subtask.'; },
    });
  }

  bubbleColor(user: string): string {
    const colors = ['#0d2540', '#1d4e3a', '#4a2c4a', '#3d3a1f', '#1e3a5f', '#3a2a1a', '#243044', '#12343b'];
    let hash = 0;
    for (const ch of user || '?') hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
    return colors[hash % colors.length];
  }

  onPaste(event: ClipboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('textarea, input')) return;
    const files = filesFromClipboard(event);
    if (!files.length) return;
    event.preventDefault();
    this.takeFiles(files);
  }

  onDragOver(event: DragEvent): void {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.dropHover = true;
  }

  onDragLeave(event: DragEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as HTMLElement).contains(next)) return;
    this.dropHover = false;
  }

  onDrop(event: DragEvent): void {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    this.dropHover = false;
    this.takeFiles(Array.from(event.dataTransfer?.files || []));
  }

  private takeFiles(files: File[]): void {
    if (!files.length || !this.ticket) return;
    if (this.pane === 'chat') {
      this.postMessage('', files);
      return;
    }
    this.busy = true;
    this.error = '';
    this.tickets.uploadFiles(files).pipe(
      switchMap((uploaded) => this.tickets.addAttachments(this.ticket!.pk, uploaded)),
    ).subscribe({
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

  onText(payload: MessageTextPayload): void {
    this.postMessage(payload.text, []);
  }

  onFiles(payload: MessagePayload): void {
    this.postMessage(payload.text, payload.files);
  }

  private postMessage(text: string, files: File[]): void {
    if (!this.ticket || this.busy) return;
    const body = (text || '').trim();
    if (!body && files.length === 0) return;
    this.busy = true;
    this.error = '';
    this.tickets.uploadFiles(files).pipe(
      switchMap((uploaded) => this.tickets.addComment(this.ticket!.pk, body, uploaded)),
    ).subscribe({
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

  isImage(filename?: string): boolean {
    return !!filename && /\.(png|jpe?g|gif|bmp|webp|svg|ico|tiff?)$/i.test(filename);
  }

  preview(fileId: string): string | null {
    return this.previews.get(fileId) || null;
  }

  download(fileId: string, filename?: string): void {
    this.tickets.downloadFile(fileId, filename);
  }

  private loadImagePreviews(ticket: LinkedTicket): void {
    const files = [
      ...(ticket.attachments || []),
      ...(ticket.service_comments || []).flatMap((message) => message.attachments || []),
    ];
    for (const file of files) {
      if (!file.file_id || !this.isImage(file.filename) || this.previews.has(file.file_id)) continue;
      this.previews.set(file.file_id, '');
      this.tickets.fileDataUrl(file.file_id).subscribe({
        next: (url) => this.previews.set(file.file_id, url),
        error: () => this.previews.delete(file.file_id),
      });
    }
  }

  private load(ref: string, silent = false): void {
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

  private loadMemberCandidates(pk: number): void {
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
}
