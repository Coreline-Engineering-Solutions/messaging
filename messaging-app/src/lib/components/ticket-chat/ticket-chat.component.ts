import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import { MessagingStoreService } from '../../services/messaging-store.service';
import { Contact, getContactDisplayName } from '../../models/messaging.models';
import { LinkedTicket, TicketLinkService, TicketSubtask } from '../../services/ticket-link.service';

/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
@Component({
  selector: 'app-ticket-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule],
  template: `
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
        <div class="file-row" *ngFor="let file of ticket.attachments">
          <mat-icon>attach_file</mat-icon>
          <span class="file-name">{{ file.filename || 'File' }}</span>
          <button type="button" class="icon-btn" *ngIf="isImage(file.filename)" title="View" (click)="viewFile(file.file_id, file.filename)">
            <mat-icon>visibility</mat-icon>
          </button>
          <button type="button" class="icon-btn" title="Download" (click)="download(file.file_id, file.filename)">
            <mat-icon>download</mat-icon>
          </button>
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
        </label>
        <div class="composer-row">
          <input class="grow" [(ngModel)]="subtaskTitle" placeholder="Add a subtask" [disabled]="busy" />
          <button type="button" class="text-btn" (click)="addSubtask()" [disabled]="busy || !subtaskTitle.trim()">Add</button>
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
            {{ contactLabel(contact) }}
          </button>
        </div>

        <div class="section-title">Conversation</div>
        <p class="empty" *ngIf="!ticket.service_comments?.length">No comments yet.</p>
        <div class="comment" *ngFor="let msg of ticket.service_comments">
          <div class="comment-top">
            <span>{{ msg.user }}</span>
            <span>{{ msg.timestamp | date:'short' }}</span>
          </div>
          <p *ngIf="msg.message">{{ msg.message }}</p>
          <div class="file-row" *ngFor="let file of msg.attachments">
            <img
              *ngIf="isImage(file.filename) && preview(file.file_id) as src"
              [src]="src"
              class="comment-image"
              [alt]="file.filename || 'Image'"
              (click)="viewFile(file.file_id, file.filename)"
            />
            <mat-icon *ngIf="!isImage(file.filename)">attach_file</mat-icon>
            <span class="file-name">{{ file.filename || 'File' }}</span>
            <button type="button" class="icon-btn" *ngIf="isImage(file.filename)" title="View" (click)="viewFile(file.file_id, file.filename)">
              <mat-icon>visibility</mat-icon>
            </button>
            <button type="button" class="icon-btn" title="Download" (click)="download(file.file_id, file.filename)">
              <mat-icon>download</mat-icon>
            </button>
          </div>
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
        <div class="input-shell">
          <button type="button" class="icon-btn" (click)="commentFileInput.click()" [disabled]="busy" title="Attach files">
            <mat-icon>attach_file</mat-icon>
          </button>
          <input #commentFileInput type="file" multiple hidden (change)="onCommentFiles($event)" />
          <textarea
            [(ngModel)]="draft"
            rows="1"
            placeholder="Message everyone on this ticket..."
            [disabled]="busy"
            (input)="growComposer($event)"
          ></textarea>
          <button type="button" class="send-btn" (click)="send()" [disabled]="busy || (!draft.trim() && !commentFiles.length)" title="Send">
            <mat-icon>send</mat-icon>
          </button>
        </div>
        <p class="error" *ngIf="error && ticket">{{ error }}</p>
      </div>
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
    .text-btn, .file-row, .icon-btn, .send-btn, .pending button {
      border: 0;
      background: transparent;
      color: #7dd3fc;
      cursor: pointer;
    }
    .file-row { color: #e2e8f0; padding: 6px 0; min-width: 0; flex-wrap: wrap; }
    .file-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .comment { padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,0.06); max-width: 100%; min-width: 0; box-sizing: border-box; }
    .comment-image { display: block; width: 100%; max-height: 180px; margin-top: 8px; border-radius: 8px; cursor: pointer; object-fit: contain; background: rgba(0,0,0,0.25); }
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
    .subtask .done { text-decoration: line-through; opacity: 0.7; }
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
  ticketRef = '';
  ticket: LinkedTicket | null = null;
  loading = false;
  busy = false;
  error = '';
  draft = '';
  commentFiles: File[] = [];
  subtaskTitle = '';
  peopleQuery = '';
  contacts: Contact[] = [];
  viewerUrl = '';
  viewerName = '';
  viewerId = '';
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
    this.stopLive = this.tickets.connectLive((ref) => {
      if (ref === this.ticketRef) this.load(ref);
    });
    this.sub.add(this.store.visibleContacts.subscribe((rows) => {
      this.contacts = rows || [];
    }));
  }

  ngOnDestroy(): void {
    this.stopLive?.();
    this.sub.unsubscribe();
  }

  get awaitingFeedback(): boolean {
    return (this.ticket?.ticket_status || '').toLowerCase() === 'awaiting feedback';
  }

  get members(): string[] {
    const raw = this.ticket?.user_information?.members;
    return Array.isArray(raw) ? raw : [];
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
    const ready = this.preview(fileId);
    this.viewerId = fileId;
    this.viewerName = filename || 'Image';
    if (ready) {
      this.viewerUrl = ready;
      return;
    }
    this.tickets.fileDataUrl(fileId).subscribe({
      next: (url) => {
        this.previews.set(fileId, url);
        this.viewerUrl = url;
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

  send(): void {
    if (!this.ticket || this.busy) return;
    const text = this.draft.trim();
    if (!text && this.commentFiles.length === 0) return;
    const files = [...this.commentFiles];
    this.busy = true;
    this.error = '';
    this.tickets.uploadFiles(files).pipe(
      switchMap((uploaded) => this.tickets.addComment(this.ticket!.pk, text, uploaded)),
    ).subscribe({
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

  isImage(filename?: string): boolean {
    return !!filename && /\.(png|jpe?g|gif|bmp|webp|svg|ico|tiff)$/i.test(filename);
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

  private load(ref: string): void {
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
}
