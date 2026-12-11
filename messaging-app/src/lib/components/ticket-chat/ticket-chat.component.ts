import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, switchMap } from 'rxjs';
import { MessagingStoreService } from '../../services/messaging-store.service';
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
    .ticket-body { flex: 1; overflow: auto; padding: 8px 16px 16px; }
    .ticket-comments, .comment p { margin: 8px 0; white-space: pre-wrap; font-size: 13px; }
    .section-title { justify-content: space-between; margin-top: 16px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    .text-btn, .file-row, .icon-btn, .send-btn, .pending button {
      border: 0;
      background: transparent;
      color: #7dd3fc;
      cursor: pointer;
    }
    .file-row { color: #e2e8f0; padding: 4px 0; }
    .comment { margin-top: 10px; padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,0.06); }
    .comment-image { display: block; max-width: 100%; max-height: 220px; margin-top: 8px; border-radius: 8px; cursor: pointer; object-fit: contain; }
    .composer { border-top: 1px solid rgba(255,255,255,0.12); padding: 10px 12px 14px; }
    select, .grow {
      width: 100%;
      box-sizing: border-box;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.18);
      background: #0d2540;
      color: #fff;
      padding: 8px 10px;
    }
    select option { color: #fff; background: #0d2540; }
    .hint { font-size: 12px; color: #fcd34d; }
    .row-actions, .subtask { display: flex; gap: 8px; align-items: center; margin: 6px 0; }
    .subtask .done { text-decoration: line-through; opacity: 0.7; }
    .composer-row textarea {
      flex: 1;
      resize: none;
      border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.15);
      background: rgba(255,255,255,0.05);
      color: #fff;
      padding: 8px 10px;
      font: inherit;
    }
    .send-btn, .icon-btn { color: #fff; }
    .pending { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; font-size: 12px; }
    .pending span { background: rgba(255,255,255,0.08); border-radius: 999px; padding: 3px 8px; }
    .error { color: #fca5a5; font-size: 12px; margin: 8px 0 0; }
    .empty { padding: 12px 0; }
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
  memberEmail = '';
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

  addMember(): void {
    if (!this.ticket || !this.memberEmail.trim()) return;
    this.busy = true;
    this.tickets.addMember(this.ticket.pk, this.memberEmail.trim()).subscribe({
      next: (updated) => { this.ticket = updated; this.memberEmail = ''; this.busy = false; },
      error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that person.'; },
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
