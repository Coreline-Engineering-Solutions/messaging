import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { TicketLoggerService } from '../../services/ticket-logger.service';
import { TicketDomainOption, detailsForType } from '../../utils/ticket-form-options';
import { dragHasFiles, filesFromClipboard } from '../../utils/clipboard-files';

@Component({
  selector: 'app-ticket-logger',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <form
      class="ticket-log"
      [class.ticket-log--drop-hover]="dropHover"
      (ngSubmit)="submit()"
      (paste)="onFormPaste($event)"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
      *ngIf="!createdRef"
    >
      <p class="ticket-log-error" *ngIf="loadError">{{ loadError }}</p>

      <label class="ticket-log-label" for="ticket-log-type">
        Type <span>*</span>
      </label>
      <select id="ticket-log-type" name="type" [(ngModel)]="type" (ngModelChange)="onTypeChange()" [disabled]="submitting || loading">
        <option value="">Select type...</option>
        <option *ngFor="let item of types" [value]="item.name">{{ item.name }}</option>
      </select>

      <ng-container *ngIf="detailOptions.length">
        <label class="ticket-log-label" for="ticket-log-detail">
          Detail <span>*</span>
        </label>
        <select id="ticket-log-detail" name="type_detail" [(ngModel)]="typeDetail" [disabled]="submitting || loading">
          <option value="">Select detail...</option>
          <option *ngFor="let item of detailOptions" [value]="item.name">{{ item.name }}</option>
        </select>
      </ng-container>

      <label class="ticket-log-label" for="ticket-log-department">
        Department <span>*</span>
      </label>
      <select id="ticket-log-department" name="department" [(ngModel)]="department" [disabled]="submitting || loading">
        <option value="">Select department...</option>
        <option *ngFor="let item of departments" [value]="item.name">{{ item.name }}</option>
      </select>

      <label class="ticket-log-label" for="ticket-log-tool">
        Tool <span>*</span>
      </label>
      <select id="ticket-log-tool" name="tool" [(ngModel)]="tool" [disabled]="submitting || loading">
        <option value="">Select tool...</option>
        <option *ngFor="let item of tools" [value]="item.name">{{ toolLabel(item.name) }}</option>
      </select>
      <p class="ticket-log-hint" *ngIf="!loading && !tools.length && !loadError">
        No tools are linked to your account.
      </p>

      <label class="ticket-log-label" for="ticket-log-reporter">
        Reported by <span>*</span>
      </label>
      <input id="ticket-log-reporter" type="text" [value]="reporter" readonly />

      <label class="ticket-log-label" for="ticket-log-title">
        Title <span>*</span>
      </label>
      <input
        id="ticket-log-title"
        name="title"
        type="text"
        [(ngModel)]="title"
        maxlength="200"
        [disabled]="submitting || loading"
        placeholder="Short title, e.g. fix login button"
      />

      <label class="ticket-log-label" for="ticket-log-comments">Comments</label>
      <textarea
        id="ticket-log-comments"
        name="comments"
        rows="4"
        [(ngModel)]="comments"
        [disabled]="submitting || loading"
        placeholder="Describe the issue, steps to reproduce, expected vs actual behaviour..."
      ></textarea>

      <label class="ticket-log-label">Subtasks</label>
      <div class="ticket-log-subtasks">
        <div class="ticket-log-subtask" *ngFor="let draft of subtaskDrafts; let i = index">
          <span class="ticket-log-subtask-num">{{ i + 1 }}.</span>
          <input
            type="text"
            [(ngModel)]="draft.title"
            [name]="'subtask-' + i"
            placeholder="Subtask, e.g. API endpoint for exports"
            maxlength="300"
            [disabled]="submitting || loading"
          />
          <button type="button" class="ticket-log-subtask-remove" (click)="removeSubtask(i)" title="Remove subtask" [disabled]="submitting">
            <mat-icon>close</mat-icon>
          </button>
        </div>
        <button type="button" class="ticket-log-subtask-add" (click)="addSubtask()" [disabled]="submitting || loading">
          <mat-icon>add</mat-icon>
          Add subtask
        </button>
        <p class="ticket-log-hint" *ngIf="subtaskDrafts.length">
          Subtasks are tracked on the ticket and must all be ticked off before the ticket can close.
        </p>
      </div>

      <label class="ticket-log-label">Attachments</label>
      <div class="ticket-log-upload" (click)="fileInput.click()">
        <div class="ticket-log-upload-icon" aria-hidden="true">↑</div>
        <div class="ticket-log-upload-text">Click, paste, or drop files anywhere on this form</div>
        <div class="ticket-log-files" *ngIf="selectedFiles.length">
          <div class="ticket-log-file" *ngFor="let file of selectedFiles; let i = index">
            <span class="ticket-log-file-name">{{ file.name }}</span>
            <button type="button" class="ticket-log-file-remove" (click)="removeFile(i, $event)" title="Remove file" [disabled]="submitting">
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>
      </div>
      <input #fileInput type="file" multiple hidden (change)="onFileSelect($event)" [disabled]="submitting || loading" />

      <p class="ticket-log-error" *ngIf="formError">{{ formError }}</p>

      <button type="submit" class="ticket-log-submit" [disabled]="submitting || loading">
        <mat-icon>add</mat-icon>
        {{ submitting ? 'Logging...' : 'Log ticket' }}
      </button>
    </form>

    <div class="ticket-log-done" *ngIf="createdRef">
      <mat-icon>confirmation_number</mat-icon>
      <p>Ticket <strong>{{ createdRef }}</strong> was logged.</p>
      <button type="button" class="ticket-log-submit" (click)="logAnother()">Log another</button>
    </div>
  `,
  styles: [`
    .ticket-log,
    .ticket-log-done {
      margin: 8px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .ticket-log--drop-hover {
      outline: 2px dashed rgba(127, 180, 255, 0.65);
      outline-offset: 4px;
      border-radius: 10px;
      background: rgba(26, 95, 168, 0.12);
    }

    .ticket-log-label {
      margin-top: 6px;
      font-size: 11px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.8);
    }

    .ticket-log-label span {
      color: #f87171;
    }

    select,
    textarea,
    input {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: #0d2540;
      color: #fff;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
    }

    select option {
      color: #fff;
      background-color: #0d2540;
    }

    select option:checked,
    select option:hover {
      color: #fff;
      background-color: #1a5fa8;
    }

    textarea {
      resize: vertical;
      min-height: 72px;
    }

    input[readonly] {
      color: rgba(255, 255, 255, 0.7);
    }

    .ticket-log-hint,
    .ticket-log-error {
      margin: 0;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.65);
    }

    .ticket-log-error {
      color: #fca5a5;
    }

    .ticket-log-upload {
      border: 2px dashed rgba(255, 255, 255, 0.15);
      border-radius: 10px;
      padding: 16px;
      text-align: center;
      cursor: pointer;
      background: rgba(0, 0, 0, 0.15);
      transition: border-color 0.15s ease, background 0.15s ease;
    }

    .ticket-log-upload--hover {
      border-color: rgba(127, 180, 255, 0.65);
      background: rgba(26, 95, 168, 0.22);
    }

    .ticket-log-upload-icon {
      font-size: 24px;
      line-height: 1;
      margin-bottom: 6px;
    }

    .ticket-log-upload-text {
      font-size: 12px;
      color: rgba(255, 255, 255, 0.55);
    }

    .ticket-log-files {
      margin-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .ticket-log-file {
      display: flex;
      align-items: center;
      gap: 6px;
      background: rgba(37, 99, 235, 0.12);
      border: 1px solid rgba(37, 99, 235, 0.25);
      border-radius: 6px;
      padding: 6px 8px 6px 10px;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.8);
      text-align: left;
    }

    .ticket-log-file-name {
      flex: 1;
      min-width: 0;
      word-break: break-word;
    }

    .ticket-log-file-remove {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.7);
      padding: 2px;
      border-radius: 4px;
      cursor: pointer;
    }

    .ticket-log-file-remove mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .ticket-log-subtasks {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .ticket-log-subtask {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .ticket-log-subtask-num {
      flex: 0 0 auto;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.65);
    }

    .ticket-log-subtask input {
      flex: 1;
      min-width: 0;
    }

    .ticket-log-subtask-remove,
    .ticket-log-subtask-add {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.9);
      border-radius: 8px;
      cursor: pointer;
    }

    .ticket-log-subtask-remove {
      padding: 6px;
    }

    .ticket-log-subtask-add {
      align-self: flex-start;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
    }

    .ticket-log-subtask-remove mat-icon,
    .ticket-log-subtask-add mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .ticket-log-submit {
      margin-top: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: 1px solid rgba(127, 180, 255, 0.5);
      background: rgba(26, 95, 168, 0.45);
      color: #fff;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .ticket-log-submit:disabled {
      opacity: 0.6;
      cursor: default;
    }

    .ticket-log-submit mat-icon,
    .ticket-log-done mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .ticket-log-done {
      align-items: flex-start;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid rgba(127, 180, 255, 0.35);
      background: rgba(26, 95, 168, 0.18);
      color: #fff;
      font-size: 13px;
    }

    .ticket-log-done p {
      margin: 0;
    }
  `],
})
export class TicketLoggerComponent implements OnInit {
  @Output() logged = new EventEmitter<string>();

  loading = false;
  submitting = false;
  loadError = '';
  formError = '';
  createdRef = '';
  reporter = '';

  types: TicketDomainOption[] = [];
  details: TicketDomainOption[] = [];
  departments: TicketDomainOption[] = [];
  tools: TicketDomainOption[] = [];

  type = '';
  typeDetail = '';
  department = '';
  tool = '';
  title = '';
  comments = '';
  selectedFiles: File[] = [];
  dropHover = false;
  subtaskDrafts: Array<{ title: string; priority: 'Low' | 'Med' | 'High' }> = [];

  constructor(private logger: TicketLoggerService) {}

  ngOnInit(): void {
    this.reporter = this.logger.reporterEmail();
    this.loading = true;
    this.logger.loadFormOptions().subscribe({
      next: (options) => {
        this.types = options.types;
        this.details = options.details;
        this.departments = options.departments;
        this.tools = options.tools;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.loadError = this.logger.failureMessage(error);
      },
    });
  }

  get detailOptions(): TicketDomainOption[] {
    return detailsForType(this.type, this.details);
  }

  toolLabel(name: string): string {
    return name.replace(/_/g, ' ');
  }

  onTypeChange(): void {
    this.typeDetail = '';
  }

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.addFiles(Array.from(input.files));
      input.value = '';
    }
  }

  onFormPaste(event: ClipboardEvent): void {
    if (this.submitting || this.loading) return;
    const files = filesFromClipboard(event);
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    if (this.submitting || this.loading || !dragHasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.dropHover = true;
  }

  onDragLeave(event: DragEvent): void {
    const next = event.relatedTarget as Node | null;
    const zone = event.currentTarget as HTMLElement;
    if (next && zone.contains(next)) return;
    this.dropHover = false;
  }

  onDrop(event: DragEvent): void {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    this.dropHover = false;
    if (this.submitting || this.loading) return;
    this.addFiles(Array.from(event.dataTransfer?.files || []));
  }

  removeFile(index: number, event: Event): void {
    event.stopPropagation();
    this.selectedFiles.splice(index, 1);
  }

  private addFiles(files: File[]): void {
    if (!files.length) return;
    this.selectedFiles = [...this.selectedFiles, ...files];
  }

  addSubtask(): void {
    this.subtaskDrafts.push({ title: '', priority: 'Med' });
  }

  removeSubtask(index: number): void {
    this.subtaskDrafts.splice(index, 1);
  }

  submit(): void {
    this.formError = '';
    if (!this.type) {
      this.formError = 'Select a ticket type.';
      return;
    }
    if (this.detailOptions.length && !this.typeDetail) {
      this.formError = 'Select a type detail.';
      return;
    }
    if (!this.department) {
      this.formError = 'Select a department.';
      return;
    }
    if (!this.tool) {
      this.formError = this.tools.length ? 'Select a tool.' : 'No tools are linked to your account.';
      return;
    }
    if (!this.title.trim()) {
      this.formError = 'Add a short title.';
      return;
    }
    if (!this.comments.trim()) {
      this.formError = 'Add a comment.';
      return;
    }

    this.submitting = true;
    const files = [...this.selectedFiles];
    this.logger.uploadFiles(files).subscribe({
      next: (uploaded) => {
        this.logger.createTicket({
          type: this.type,
          type_detail: this.typeDetail || this.type,
          department: this.department,
          platform: this.tool,
          title: this.title.trim(),
          comments: this.comments.trim(),
          user_requested: this.reporter || 'Unknown',
          attachment_ids: uploaded.map((file) => file.file_id),
          filenames: uploaded.map((file) => file.filename),
          subtasks: this.subtaskDrafts
            .map((draft) => ({ title: draft.title.trim(), priority: draft.priority }))
            .filter((draft) => !!draft.title),
        }).subscribe({
          next: (result) => {
            this.submitting = false;
            this.createdRef = result?.ticket_ref || '';
            this.logged.emit(this.createdRef);
          },
          error: (error) => {
            this.submitting = false;
            this.formError = this.logger.failureMessage(error);
          },
        });
      },
      error: (error) => {
        this.submitting = false;
        this.formError = this.logger.failureMessage(error);
      },
    });
  }

  logAnother(): void {
    this.createdRef = '';
    this.type = '';
    this.typeDetail = '';
    this.department = '';
    this.tool = '';
    this.title = '';
    this.comments = '';
    this.selectedFiles = [];
    this.dropHover = false;
    this.subtaskDrafts = [];
    this.formError = '';
  }
}
