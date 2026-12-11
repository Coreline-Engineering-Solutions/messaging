import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { detailsForType } from '../../utils/ticket-form-options';
import { dragHasFiles, filesFromClipboard } from '../../utils/clipboard-files';
import * as i0 from "@angular/core";
import * as i1 from "../../services/ticket-logger.service";
import * as i2 from "@angular/common";
import * as i3 from "@angular/forms";
import * as i4 from "@angular/material/icon";
export class TicketLoggerComponent {
    logger;
    logged = new EventEmitter();
    loading = false;
    submitting = false;
    loadError = '';
    formError = '';
    createdRef = '';
    reporter = '';
    types = [];
    details = [];
    departments = [];
    tools = [];
    type = '';
    typeDetail = '';
    department = '';
    tool = '';
    comments = '';
    selectedFiles = [];
    dropHover = false;
    subtaskDrafts = [];
    constructor(logger) {
        this.logger = logger;
    }
    ngOnInit() {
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
    get detailOptions() {
        return detailsForType(this.type, this.details);
    }
    toolLabel(name) {
        return name.replace(/_/g, ' ');
    }
    onTypeChange() {
        this.typeDetail = '';
    }
    onFileSelect(event) {
        const input = event.target;
        if (input.files?.length) {
            this.addFiles(Array.from(input.files));
            input.value = '';
        }
    }
    onFormPaste(event) {
        if (this.submitting || this.loading)
            return;
        const files = filesFromClipboard(event);
        if (!files.length)
            return;
        event.preventDefault();
        this.addFiles(files);
    }
    onDragOver(event) {
        if (this.submitting || this.loading || !dragHasFiles(event))
            return;
        event.preventDefault();
        if (event.dataTransfer)
            event.dataTransfer.dropEffect = 'copy';
        this.dropHover = true;
    }
    onDragLeave(event) {
        const next = event.relatedTarget;
        const zone = event.currentTarget;
        if (next && zone.contains(next))
            return;
        this.dropHover = false;
    }
    onDrop(event) {
        if (!dragHasFiles(event))
            return;
        event.preventDefault();
        event.stopPropagation();
        this.dropHover = false;
        if (this.submitting || this.loading)
            return;
        this.addFiles(Array.from(event.dataTransfer?.files || []));
    }
    removeFile(index, event) {
        event.stopPropagation();
        this.selectedFiles.splice(index, 1);
    }
    addFiles(files) {
        if (!files.length)
            return;
        this.selectedFiles = [...this.selectedFiles, ...files];
    }
    addSubtask() {
        this.subtaskDrafts.push({ title: '', priority: 'Med' });
    }
    removeSubtask(index) {
        this.subtaskDrafts.splice(index, 1);
    }
    submit() {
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
    logAnother() {
        this.createdRef = '';
        this.type = '';
        this.typeDetail = '';
        this.department = '';
        this.tool = '';
        this.comments = '';
        this.selectedFiles = [];
        this.dropHover = false;
        this.subtaskDrafts = [];
        this.formError = '';
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, deps: [{ token: i1.TicketLoggerService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketLoggerComponent, isStandalone: true, selector: "app-ticket-logger", outputs: { logged: "logged" }, ngImport: i0, template: `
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
  `, isInline: true, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log--drop-hover{outline:2px dashed rgba(127,180,255,.65);outline-offset:4px;border-radius:10px;background:#1a5fa81f}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i2.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i2.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i3.ɵNgNoValidate, selector: "form:not([ngNoForm]):not([ngNativeValidate])" }, { kind: "directive", type: i3.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i3.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i3.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i3.NgControlStatusGroup, selector: "[formGroupName],[formArrayName],[ngModelGroup],[formGroup],form:not([ngNoForm]),[ngForm]" }, { kind: "directive", type: i3.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i3.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "directive", type: i3.NgForm, selector: "form:not([ngNoForm]):not([formGroup]),ng-form,[ngForm]", inputs: ["ngFormOptions"], outputs: ["ngSubmit"], exportAs: ["ngForm"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i4.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-logger', standalone: true, imports: [CommonModule, FormsModule, MatIconModule], template: `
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
  `, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log--drop-hover{outline:2px dashed rgba(127,180,255,.65);outline-offset:4px;border-radius:10px;background:#1a5fa81f}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"] }]
        }], ctorParameters: () => [{ type: i1.TicketLoggerService }], propDecorators: { logged: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5jb21wb25lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi8uLi8uLi9zcmMvbGliL2NvbXBvbmVudHMvdGlja2V0LWxvZ2dlci90aWNrZXQtbG9nZ2VyLmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBVSxNQUFNLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDeEUsT0FBTyxFQUFFLFlBQVksRUFBRSxNQUFNLGlCQUFpQixDQUFDO0FBQy9DLE9BQU8sRUFBRSxXQUFXLEVBQUUsTUFBTSxnQkFBZ0IsQ0FBQztBQUM3QyxPQUFPLEVBQUUsYUFBYSxFQUFFLE1BQU0sd0JBQXdCLENBQUM7QUFFdkQsT0FBTyxFQUFzQixjQUFjLEVBQUUsTUFBTSxpQ0FBaUMsQ0FBQztBQUNyRixPQUFPLEVBQUUsWUFBWSxFQUFFLGtCQUFrQixFQUFFLE1BQU0sNkJBQTZCLENBQUM7Ozs7OztBQTZXL0UsTUFBTSxPQUFPLHFCQUFxQjtJQXdCWjtJQXZCVixNQUFNLEdBQUcsSUFBSSxZQUFZLEVBQVUsQ0FBQztJQUU5QyxPQUFPLEdBQUcsS0FBSyxDQUFDO0lBQ2hCLFVBQVUsR0FBRyxLQUFLLENBQUM7SUFDbkIsU0FBUyxHQUFHLEVBQUUsQ0FBQztJQUNmLFNBQVMsR0FBRyxFQUFFLENBQUM7SUFDZixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLFFBQVEsR0FBRyxFQUFFLENBQUM7SUFFZCxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUNqQyxPQUFPLEdBQXlCLEVBQUUsQ0FBQztJQUNuQyxXQUFXLEdBQXlCLEVBQUUsQ0FBQztJQUN2QyxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUVqQyxJQUFJLEdBQUcsRUFBRSxDQUFDO0lBQ1YsVUFBVSxHQUFHLEVBQUUsQ0FBQztJQUNoQixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLElBQUksR0FBRyxFQUFFLENBQUM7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Ozs7Ozs7R0FzSFQsc29HQXZIUyxZQUFZLCtQQUFFLFdBQVcscW1EQUFFLGFBQWE7OzRGQXdXdkMscUJBQXFCO2tCQTNXakMsU0FBUzsrQkFDRSxtQkFBbUIsY0FDakIsSUFBSSxXQUNQLENBQUMsWUFBWSxFQUFFLFdBQVcsRUFBRSxhQUFhLENBQUMsWUFDekM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7R0FzSFQ7d0ZBa1BTLE1BQU07c0JBQWYsTUFBTSIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IENvbXBvbmVudCwgRXZlbnRFbWl0dGVyLCBPbkluaXQsIE91dHB1dCB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBUaWNrZXRMb2dnZXJTZXJ2aWNlIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvdGlja2V0LWxvZ2dlci5zZXJ2aWNlJztcclxuaW1wb3J0IHsgVGlja2V0RG9tYWluT3B0aW9uLCBkZXRhaWxzRm9yVHlwZSB9IGZyb20gJy4uLy4uL3V0aWxzL3RpY2tldC1mb3JtLW9wdGlvbnMnO1xyXG5pbXBvcnQgeyBkcmFnSGFzRmlsZXMsIGZpbGVzRnJvbUNsaXBib2FyZCB9IGZyb20gJy4uLy4uL3V0aWxzL2NsaXBib2FyZC1maWxlcyc7XHJcblxyXG5AQ29tcG9uZW50KHtcclxuICBzZWxlY3RvcjogJ2FwcC10aWNrZXQtbG9nZ2VyJyxcclxuICBzdGFuZGFsb25lOiB0cnVlLFxyXG4gIGltcG9ydHM6IFtDb21tb25Nb2R1bGUsIEZvcm1zTW9kdWxlLCBNYXRJY29uTW9kdWxlXSxcclxuICB0ZW1wbGF0ZTogYFxyXG4gICAgPGZvcm1cclxuICAgICAgY2xhc3M9XCJ0aWNrZXQtbG9nXCJcclxuICAgICAgW2NsYXNzLnRpY2tldC1sb2ctLWRyb3AtaG92ZXJdPVwiZHJvcEhvdmVyXCJcclxuICAgICAgKG5nU3VibWl0KT1cInN1Ym1pdCgpXCJcclxuICAgICAgKHBhc3RlKT1cIm9uRm9ybVBhc3RlKCRldmVudClcIlxyXG4gICAgICAoZHJhZ292ZXIpPVwib25EcmFnT3ZlcigkZXZlbnQpXCJcclxuICAgICAgKGRyYWdsZWF2ZSk9XCJvbkRyYWdMZWF2ZSgkZXZlbnQpXCJcclxuICAgICAgKGRyb3ApPVwib25Ecm9wKCRldmVudClcIlxyXG4gICAgICAqbmdJZj1cIiFjcmVhdGVkUmVmXCJcclxuICAgID5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJsb2FkRXJyb3JcIj57eyBsb2FkRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8bGFiZWwgY2xhc3M9XCJ0aWNrZXQtbG9nLWxhYmVsXCIgZm9yPVwidGlja2V0LWxvZy10eXBlXCI+XHJcbiAgICAgICAgVHlwZSA8c3Bhbj4qPC9zcGFuPlxyXG4gICAgICA8L2xhYmVsPlxyXG4gICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy10eXBlXCIgbmFtZT1cInR5cGVcIiBbKG5nTW9kZWwpXT1cInR5cGVcIiAobmdNb2RlbENoYW5nZSk9XCJvblR5cGVDaGFuZ2UoKVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHR5cGUuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHR5cGVzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxuZy1jb250YWluZXIgKm5nSWY9XCJkZXRhaWxPcHRpb25zLmxlbmd0aFwiPlxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRldGFpbFwiPlxyXG4gICAgICAgICAgRGV0YWlsIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgICAgPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy1kZXRhaWxcIiBuYW1lPVwidHlwZV9kZXRhaWxcIiBbKG5nTW9kZWwpXT1cInR5cGVEZXRhaWxcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRldGFpbC4uLjwvb3B0aW9uPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgaXRlbSBvZiBkZXRhaWxPcHRpb25zXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8L25nLWNvbnRhaW5lcj5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIj5cclxuICAgICAgICBEZXBhcnRtZW50IDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIiBuYW1lPVwiZGVwYXJ0bWVudFwiIFsobmdNb2RlbCldPVwiZGVwYXJ0bWVudFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRlcGFydG1lbnQuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIGRlcGFydG1lbnRzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXRvb2xcIj5cclxuICAgICAgICBUb29sIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLXRvb2xcIiBuYW1lPVwidG9vbFwiIFsobmdNb2RlbCldPVwidG9vbFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHRvb2wuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRvb2xzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IHRvb2xMYWJlbChpdGVtLm5hbWUpIH19PC9vcHRpb24+XHJcbiAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8cCBjbGFzcz1cInRpY2tldC1sb2ctaGludFwiICpuZ0lmPVwiIWxvYWRpbmcgJiYgIXRvb2xzLmxlbmd0aCAmJiAhbG9hZEVycm9yXCI+XHJcbiAgICAgICAgTm8gdG9vbHMgYXJlIGxpbmtlZCB0byB5b3VyIGFjY291bnQuXHJcbiAgICAgIDwvcD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXJlcG9ydGVyXCI+XHJcbiAgICAgICAgUmVwb3J0ZWQgYnkgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgPC9sYWJlbD5cclxuICAgICAgPGlucHV0IGlkPVwidGlja2V0LWxvZy1yZXBvcnRlclwiIHR5cGU9XCJ0ZXh0XCIgW3ZhbHVlXT1cInJlcG9ydGVyXCIgcmVhZG9ubHkgLz5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWNvbW1lbnRzXCI+Q29tbWVudHM8L2xhYmVsPlxyXG4gICAgICA8dGV4dGFyZWFcclxuICAgICAgICBpZD1cInRpY2tldC1sb2ctY29tbWVudHNcIlxyXG4gICAgICAgIG5hbWU9XCJjb21tZW50c1wiXHJcbiAgICAgICAgcm93cz1cIjRcIlxyXG4gICAgICAgIFsobmdNb2RlbCldPVwiY29tbWVudHNcIlxyXG4gICAgICAgIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIlxyXG4gICAgICAgIHBsYWNlaG9sZGVyPVwiRGVzY3JpYmUgdGhlIGlzc3VlLCBzdGVwcyB0byByZXByb2R1Y2UsIGV4cGVjdGVkIHZzIGFjdHVhbCBiZWhhdmlvdXIuLi5cIlxyXG4gICAgICA+PC90ZXh0YXJlYT5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIj5TdWJ0YXNrczwvbGFiZWw+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2tzXCI+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFza1wiICpuZ0Zvcj1cImxldCBkcmFmdCBvZiBzdWJ0YXNrRHJhZnRzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFzay1udW1cIj57eyBpICsgMSB9fS48L3NwYW4+XHJcbiAgICAgICAgICA8aW5wdXRcclxuICAgICAgICAgICAgdHlwZT1cInRleHRcIlxyXG4gICAgICAgICAgICBbKG5nTW9kZWwpXT1cImRyYWZ0LnRpdGxlXCJcclxuICAgICAgICAgICAgW25hbWVdPVwiJ3N1YnRhc2stJyArIGlcIlxyXG4gICAgICAgICAgICBwbGFjZWhvbGRlcj1cIlN1YnRhc2ssIGUuZy4gQVBJIGVuZHBvaW50IGZvciBleHBvcnRzXCJcclxuICAgICAgICAgICAgbWF4bGVuZ3RoPVwiMzAwXCJcclxuICAgICAgICAgICAgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiXHJcbiAgICAgICAgICAvPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlXCIgKGNsaWNrKT1cInJlbW92ZVN1YnRhc2soaSlcIiB0aXRsZT1cIlJlbW92ZSBzdWJ0YXNrXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJ0YXNrLWFkZFwiIChjbGljayk9XCJhZGRTdWJ0YXNrKClcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8bWF0LWljb24+YWRkPC9tYXQtaWNvbj5cclxuICAgICAgICAgIEFkZCBzdWJ0YXNrXHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWhpbnRcIiAqbmdJZj1cInN1YnRhc2tEcmFmdHMubGVuZ3RoXCI+XHJcbiAgICAgICAgICBTdWJ0YXNrcyBhcmUgdHJhY2tlZCBvbiB0aGUgdGlja2V0IGFuZCBtdXN0IGFsbCBiZSB0aWNrZWQgb2ZmIGJlZm9yZSB0aGUgdGlja2V0IGNhbiBjbG9zZS5cclxuICAgICAgICA8L3A+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiPkF0dGFjaG1lbnRzPC9sYWJlbD5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctdXBsb2FkXCIgKGNsaWNrKT1cImZpbGVJbnB1dC5jbGljaygpXCI+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctdXBsb2FkLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj7ihpE8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWQtdGV4dFwiPkNsaWNrLCBwYXN0ZSwgb3IgZHJvcCBmaWxlcyBhbnl3aGVyZSBvbiB0aGlzIGZvcm08L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy1maWxlc1wiICpuZ0lmPVwic2VsZWN0ZWRGaWxlcy5sZW5ndGhcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLWZpbGVcIiAqbmdGb3I9XCJsZXQgZmlsZSBvZiBzZWxlY3RlZEZpbGVzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLW5hbWVcIj57eyBmaWxlLm5hbWUgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLXJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVGaWxlKGksICRldmVudClcIiB0aXRsZT1cIlJlbW92ZSBmaWxlXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgICA8bWF0LWljb24+Y2xvc2U8L21hdC1pY29uPlxyXG4gICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuICAgICAgPGlucHV0ICNmaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvbkZpbGVTZWxlY3QoJGV2ZW50KVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIiAvPlxyXG5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJmb3JtRXJyb3JcIj57eyBmb3JtRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8YnV0dG9uIHR5cGU9XCJzdWJtaXRcIiBjbGFzcz1cInRpY2tldC1sb2ctc3VibWl0XCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxtYXQtaWNvbj5hZGQ8L21hdC1pY29uPlxyXG4gICAgICAgIHt7IHN1Ym1pdHRpbmcgPyAnTG9nZ2luZy4uLicgOiAnTG9nIHRpY2tldCcgfX1cclxuICAgICAgPC9idXR0b24+XHJcbiAgICA8L2Zvcm0+XHJcblxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctZG9uZVwiICpuZ0lmPVwiY3JlYXRlZFJlZlwiPlxyXG4gICAgICA8bWF0LWljb24+Y29uZmlybWF0aW9uX251bWJlcjwvbWF0LWljb24+XHJcbiAgICAgIDxwPlRpY2tldCA8c3Ryb25nPnt7IGNyZWF0ZWRSZWYgfX08L3N0cm9uZz4gd2FzIGxvZ2dlZC48L3A+XHJcbiAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJtaXRcIiAoY2xpY2spPVwibG9nQW5vdGhlcigpXCI+TG9nIGFub3RoZXI8L2J1dHRvbj5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgLnRpY2tldC1sb2csXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgbWFyZ2luOiA4cHggMTJweCAxMnB4O1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy0tZHJvcC1ob3ZlciB7XHJcbiAgICAgIG91dGxpbmU6IDJweCBkYXNoZWQgcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjY1KTtcclxuICAgICAgb3V0bGluZS1vZmZzZXQ6IDRweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC4xMik7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctbGFiZWwge1xyXG4gICAgICBtYXJnaW4tdG9wOiA2cHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDYwMDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC44KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1sYWJlbCBzcGFuIHtcclxuICAgICAgY29sb3I6ICNmODcxNzE7XHJcbiAgICB9XHJcblxyXG4gICAgc2VsZWN0LFxyXG4gICAgdGV4dGFyZWEsXHJcbiAgICBpbnB1dCB7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTgpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjMGQyNTQwO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxM3B4O1xyXG4gICAgICBmb250LWZhbWlseTogaW5oZXJpdDtcclxuICAgIH1cclxuXHJcbiAgICBzZWxlY3Qgb3B0aW9uIHtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIGJhY2tncm91bmQtY29sb3I6ICMwZDI1NDA7XHJcbiAgICB9XHJcblxyXG4gICAgc2VsZWN0IG9wdGlvbjpjaGVja2VkLFxyXG4gICAgc2VsZWN0IG9wdGlvbjpob3ZlciB7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBiYWNrZ3JvdW5kLWNvbG9yOiAjMWE1ZmE4O1xyXG4gICAgfVxyXG5cclxuICAgIHRleHRhcmVhIHtcclxuICAgICAgcmVzaXplOiB2ZXJ0aWNhbDtcclxuICAgICAgbWluLWhlaWdodDogNzJweDtcclxuICAgIH1cclxuXHJcbiAgICBpbnB1dFtyZWFkb25seV0ge1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjcpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWhpbnQsXHJcbiAgICAudGlja2V0LWxvZy1lcnJvciB7XHJcbiAgICAgIG1hcmdpbjogMDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjY1KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1lcnJvciB7XHJcbiAgICAgIGNvbG9yOiAjZmNhNWE1O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXVwbG9hZCB7XHJcbiAgICAgIGJvcmRlcjogMnB4IGRhc2hlZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTUpO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAxMHB4O1xyXG4gICAgICBwYWRkaW5nOiAxNnB4O1xyXG4gICAgICB0ZXh0LWFsaWduOiBjZW50ZXI7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgwLCAwLCAwLCAwLjE1KTtcclxuICAgICAgdHJhbnNpdGlvbjogYm9yZGVyLWNvbG9yIDAuMTVzIGVhc2UsIGJhY2tncm91bmQgMC4xNXMgZWFzZTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy11cGxvYWQtLWhvdmVyIHtcclxuICAgICAgYm9yZGVyLWNvbG9yOiByZ2JhKDEyNywgMTgwLCAyNTUsIDAuNjUpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI2LCA5NSwgMTY4LCAwLjIyKTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy11cGxvYWQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMjRweDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDE7XHJcbiAgICAgIG1hcmdpbi1ib3R0b206IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy11cGxvYWQtdGV4dCB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTJweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC41NSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZXMge1xyXG4gICAgICBtYXJnaW4tdG9wOiAxMHB4O1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1maWxlIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMzcsIDk5LCAyMzUsIDAuMTIpO1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDM3LCA5OSwgMjM1LCAwLjI1KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogNnB4O1xyXG4gICAgICBwYWRkaW5nOiA2cHggOHB4IDZweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuOCk7XHJcbiAgICAgIHRleHQtYWxpZ246IGxlZnQ7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZS1uYW1lIHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgICB3b3JkLWJyZWFrOiBicmVhay13b3JkO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGUtcmVtb3ZlIHtcclxuICAgICAgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgYm9yZGVyOiBub25lO1xyXG4gICAgICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC43KTtcclxuICAgICAgcGFkZGluZzogMnB4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA0cHg7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1maWxlLXJlbW92ZSBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTRweDtcclxuICAgICAgd2lkdGg6IDE0cHg7XHJcbiAgICAgIGhlaWdodDogMTRweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrcyB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XHJcbiAgICAgIGdhcDogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2sge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLW51bSB7XHJcbiAgICAgIGZsZXg6IDAgMCBhdXRvO1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNjUpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2sgaW5wdXQge1xyXG4gICAgICBmbGV4OiAxO1xyXG4gICAgICBtaW4td2lkdGg6IDA7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1yZW1vdmUsXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLWFkZCB7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA0cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wNik7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuOSk7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDhweDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlIHtcclxuICAgICAgcGFkZGluZzogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stYWRkIHtcclxuICAgICAgYWxpZ24tc2VsZjogZmxleC1zdGFydDtcclxuICAgICAgcGFkZGluZzogNnB4IDEwcHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTJweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDYwMDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLXJlbW92ZSBtYXQtaWNvbixcclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stYWRkIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAxNHB4O1xyXG4gICAgICB3aWR0aDogMTRweDtcclxuICAgICAgaGVpZ2h0OiAxNHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1Ym1pdCB7XHJcbiAgICAgIG1hcmdpbi10b3A6IDhweDtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjUpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI2LCA5NSwgMTY4LCAwLjQ1KTtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDhweDtcclxuICAgICAgcGFkZGluZzogOHB4IDEwcHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTJweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1Ym1pdDpkaXNhYmxlZCB7XHJcbiAgICAgIG9wYWNpdHk6IDAuNjtcclxuICAgICAgY3Vyc29yOiBkZWZhdWx0O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1Ym1pdCBtYXQtaWNvbixcclxuICAgIC50aWNrZXQtbG9nLWRvbmUgbWF0LWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDE2cHg7XHJcbiAgICAgIHdpZHRoOiAxNnB4O1xyXG4gICAgICBoZWlnaHQ6IDE2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZG9uZSB7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBmbGV4LXN0YXJ0O1xyXG4gICAgICBwYWRkaW5nOiAxMnB4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAxMHB4O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDEyNywgMTgwLCAyNTUsIDAuMzUpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI2LCA5NSwgMTY4LCAwLjE4KTtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTNweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHAge1xyXG4gICAgICBtYXJnaW46IDA7XHJcbiAgICB9XHJcbiAgYF0sXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBUaWNrZXRMb2dnZXJDb21wb25lbnQgaW1wbGVtZW50cyBPbkluaXQge1xyXG4gIEBPdXRwdXQoKSBsb2dnZWQgPSBuZXcgRXZlbnRFbWl0dGVyPHN0cmluZz4oKTtcclxuXHJcbiAgbG9hZGluZyA9IGZhbHNlO1xyXG4gIHN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICBsb2FkRXJyb3IgPSAnJztcclxuICBmb3JtRXJyb3IgPSAnJztcclxuICBjcmVhdGVkUmVmID0gJyc7XHJcbiAgcmVwb3J0ZXIgPSAnJztcclxuXHJcbiAgdHlwZXM6IFRpY2tldERvbWFpbk9wdGlvbltdID0gW107XHJcbiAgZGV0YWlsczogVGlja2V0RG9tYWluT3B0aW9uW10gPSBbXTtcclxuICBkZXBhcnRtZW50czogVGlja2V0RG9tYWluT3B0aW9uW10gPSBbXTtcclxuICB0b29sczogVGlja2V0RG9tYWluT3B0aW9uW10gPSBbXTtcclxuXHJcbiAgdHlwZSA9ICcnO1xyXG4gIHR5cGVEZXRhaWwgPSAnJztcclxuICBkZXBhcnRtZW50ID0gJyc7XHJcbiAgdG9vbCA9ICcnO1xyXG4gIGNvbW1lbnRzID0gJyc7XHJcbiAgc2VsZWN0ZWRGaWxlczogRmlsZVtdID0gW107XHJcbiAgZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgc3VidGFza0RyYWZ0czogQXJyYXk8eyB0aXRsZTogc3RyaW5nOyBwcmlvcml0eTogJ0xvdycgfCAnTWVkJyB8ICdIaWdoJyB9PiA9IFtdO1xyXG5cclxuICBjb25zdHJ1Y3Rvcihwcml2YXRlIGxvZ2dlcjogVGlja2V0TG9nZ2VyU2VydmljZSkge31cclxuXHJcbiAgbmdPbkluaXQoKTogdm9pZCB7XHJcbiAgICB0aGlzLnJlcG9ydGVyID0gdGhpcy5sb2dnZXIucmVwb3J0ZXJFbWFpbCgpO1xyXG4gICAgdGhpcy5sb2FkaW5nID0gdHJ1ZTtcclxuICAgIHRoaXMubG9nZ2VyLmxvYWRGb3JtT3B0aW9ucygpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6IChvcHRpb25zKSA9PiB7XHJcbiAgICAgICAgdGhpcy50eXBlcyA9IG9wdGlvbnMudHlwZXM7XHJcbiAgICAgICAgdGhpcy5kZXRhaWxzID0gb3B0aW9ucy5kZXRhaWxzO1xyXG4gICAgICAgIHRoaXMuZGVwYXJ0bWVudHMgPSBvcHRpb25zLmRlcGFydG1lbnRzO1xyXG4gICAgICAgIHRoaXMudG9vbHMgPSBvcHRpb25zLnRvb2xzO1xyXG4gICAgICAgIHRoaXMubG9hZGluZyA9IGZhbHNlO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKGVycm9yKSA9PiB7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5sb2FkRXJyb3IgPSB0aGlzLmxvZ2dlci5mYWlsdXJlTWVzc2FnZShlcnJvcik7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGdldCBkZXRhaWxPcHRpb25zKCk6IFRpY2tldERvbWFpbk9wdGlvbltdIHtcclxuICAgIHJldHVybiBkZXRhaWxzRm9yVHlwZSh0aGlzLnR5cGUsIHRoaXMuZGV0YWlscyk7XHJcbiAgfVxyXG5cclxuICB0b29sTGFiZWwobmFtZTogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIHJldHVybiBuYW1lLnJlcGxhY2UoL18vZywgJyAnKTtcclxuICB9XHJcblxyXG4gIG9uVHlwZUNoYW5nZSgpOiB2b2lkIHtcclxuICAgIHRoaXMudHlwZURldGFpbCA9ICcnO1xyXG4gIH1cclxuXHJcbiAgb25GaWxlU2VsZWN0KGV2ZW50OiBFdmVudCk6IHZvaWQge1xyXG4gICAgY29uc3QgaW5wdXQgPSBldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudDtcclxuICAgIGlmIChpbnB1dC5maWxlcz8ubGVuZ3RoKSB7XHJcbiAgICAgIHRoaXMuYWRkRmlsZXMoQXJyYXkuZnJvbShpbnB1dC5maWxlcykpO1xyXG4gICAgICBpbnB1dC52YWx1ZSA9ICcnO1xyXG4gICAgfVxyXG4gIH1cclxuXHJcbiAgb25Gb3JtUGFzdGUoZXZlbnQ6IENsaXBib2FyZEV2ZW50KTogdm9pZCB7XHJcbiAgICBpZiAodGhpcy5zdWJtaXR0aW5nIHx8IHRoaXMubG9hZGluZykgcmV0dXJuO1xyXG4gICAgY29uc3QgZmlsZXMgPSBmaWxlc0Zyb21DbGlwYm9hcmQoZXZlbnQpO1xyXG4gICAgaWYgKCFmaWxlcy5sZW5ndGgpIHJldHVybjtcclxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XHJcbiAgICB0aGlzLmFkZEZpbGVzKGZpbGVzKTtcclxuICB9XHJcblxyXG4gIG9uRHJhZ092ZXIoZXZlbnQ6IERyYWdFdmVudCk6IHZvaWQge1xyXG4gICAgaWYgKHRoaXMuc3VibWl0dGluZyB8fCB0aGlzLmxvYWRpbmcgfHwgIWRyYWdIYXNGaWxlcyhldmVudCkpIHJldHVybjtcclxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XHJcbiAgICBpZiAoZXZlbnQuZGF0YVRyYW5zZmVyKSBldmVudC5kYXRhVHJhbnNmZXIuZHJvcEVmZmVjdCA9ICdjb3B5JztcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gdHJ1ZTtcclxuICB9XHJcblxyXG4gIG9uRHJhZ0xlYXZlKGV2ZW50OiBEcmFnRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IG5leHQgPSBldmVudC5yZWxhdGVkVGFyZ2V0IGFzIE5vZGUgfCBudWxsO1xyXG4gICAgY29uc3Qgem9uZSA9IGV2ZW50LmN1cnJlbnRUYXJnZXQgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgICBpZiAobmV4dCAmJiB6b25lLmNvbnRhaW5zKG5leHQpKSByZXR1cm47XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gIH1cclxuXHJcbiAgb25Ecm9wKGV2ZW50OiBEcmFnRXZlbnQpOiB2b2lkIHtcclxuICAgIGlmICghZHJhZ0hhc0ZpbGVzKGV2ZW50KSkgcmV0dXJuO1xyXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcclxuICAgIGV2ZW50LnN0b3BQcm9wYWdhdGlvbigpO1xyXG4gICAgdGhpcy5kcm9wSG92ZXIgPSBmYWxzZTtcclxuICAgIGlmICh0aGlzLnN1Ym1pdHRpbmcgfHwgdGhpcy5sb2FkaW5nKSByZXR1cm47XHJcbiAgICB0aGlzLmFkZEZpbGVzKEFycmF5LmZyb20oZXZlbnQuZGF0YVRyYW5zZmVyPy5maWxlcyB8fCBbXSkpO1xyXG4gIH1cclxuXHJcbiAgcmVtb3ZlRmlsZShpbmRleDogbnVtYmVyLCBldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGV2ZW50LnN0b3BQcm9wYWdhdGlvbigpO1xyXG4gICAgdGhpcy5zZWxlY3RlZEZpbGVzLnNwbGljZShpbmRleCwgMSk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGFkZEZpbGVzKGZpbGVzOiBGaWxlW10pOiB2b2lkIHtcclxuICAgIGlmICghZmlsZXMubGVuZ3RoKSByZXR1cm47XHJcbiAgICB0aGlzLnNlbGVjdGVkRmlsZXMgPSBbLi4udGhpcy5zZWxlY3RlZEZpbGVzLCAuLi5maWxlc107XHJcbiAgfVxyXG5cclxuICBhZGRTdWJ0YXNrKCk6IHZvaWQge1xyXG4gICAgdGhpcy5zdWJ0YXNrRHJhZnRzLnB1c2goeyB0aXRsZTogJycsIHByaW9yaXR5OiAnTWVkJyB9KTtcclxuICB9XHJcblxyXG4gIHJlbW92ZVN1YnRhc2soaW5kZXg6IG51bWJlcik6IHZvaWQge1xyXG4gICAgdGhpcy5zdWJ0YXNrRHJhZnRzLnNwbGljZShpbmRleCwgMSk7XHJcbiAgfVxyXG5cclxuICBzdWJtaXQoKTogdm9pZCB7XHJcbiAgICB0aGlzLmZvcm1FcnJvciA9ICcnO1xyXG4gICAgaWYgKCF0aGlzLnR5cGUpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnU2VsZWN0IGEgdGlja2V0IHR5cGUuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgaWYgKHRoaXMuZGV0YWlsT3B0aW9ucy5sZW5ndGggJiYgIXRoaXMudHlwZURldGFpbCkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdTZWxlY3QgYSB0eXBlIGRldGFpbC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBpZiAoIXRoaXMuZGVwYXJ0bWVudCkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdTZWxlY3QgYSBkZXBhcnRtZW50Lic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICghdGhpcy50b29sKSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gdGhpcy50b29scy5sZW5ndGggPyAnU2VsZWN0IGEgdG9vbC4nIDogJ05vIHRvb2xzIGFyZSBsaW5rZWQgdG8geW91ciBhY2NvdW50Lic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICghdGhpcy5jb21tZW50cy50cmltKCkpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnQWRkIGEgY29tbWVudC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcblxyXG4gICAgdGhpcy5zdWJtaXR0aW5nID0gdHJ1ZTtcclxuICAgIGNvbnN0IGZpbGVzID0gWy4uLnRoaXMuc2VsZWN0ZWRGaWxlc107XHJcbiAgICB0aGlzLmxvZ2dlci51cGxvYWRGaWxlcyhmaWxlcykuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwbG9hZGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy5sb2dnZXIuY3JlYXRlVGlja2V0KHtcclxuICAgICAgICAgIHR5cGU6IHRoaXMudHlwZSxcclxuICAgICAgICAgIHR5cGVfZGV0YWlsOiB0aGlzLnR5cGVEZXRhaWwgfHwgdGhpcy50eXBlLFxyXG4gICAgICAgICAgZGVwYXJ0bWVudDogdGhpcy5kZXBhcnRtZW50LFxyXG4gICAgICAgICAgcGxhdGZvcm06IHRoaXMudG9vbCxcclxuICAgICAgICAgIGNvbW1lbnRzOiB0aGlzLmNvbW1lbnRzLnRyaW0oKSxcclxuICAgICAgICAgIHVzZXJfcmVxdWVzdGVkOiB0aGlzLnJlcG9ydGVyIHx8ICdVbmtub3duJyxcclxuICAgICAgICAgIGF0dGFjaG1lbnRfaWRzOiB1cGxvYWRlZC5tYXAoKGZpbGUpID0+IGZpbGUuZmlsZV9pZCksXHJcbiAgICAgICAgICBmaWxlbmFtZXM6IHVwbG9hZGVkLm1hcCgoZmlsZSkgPT4gZmlsZS5maWxlbmFtZSksXHJcbiAgICAgICAgICBzdWJ0YXNrczogdGhpcy5zdWJ0YXNrRHJhZnRzXHJcbiAgICAgICAgICAgIC5tYXAoKGRyYWZ0KSA9PiAoeyB0aXRsZTogZHJhZnQudGl0bGUudHJpbSgpLCBwcmlvcml0eTogZHJhZnQucHJpb3JpdHkgfSkpXHJcbiAgICAgICAgICAgIC5maWx0ZXIoKGRyYWZ0KSA9PiAhIWRyYWZ0LnRpdGxlKSxcclxuICAgICAgICB9KS5zdWJzY3JpYmUoe1xyXG4gICAgICAgICAgbmV4dDogKHJlc3VsdCkgPT4ge1xyXG4gICAgICAgICAgICB0aGlzLnN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICAgICAgICAgICAgdGhpcy5jcmVhdGVkUmVmID0gcmVzdWx0Py50aWNrZXRfcmVmIHx8ICcnO1xyXG4gICAgICAgICAgICB0aGlzLmxvZ2dlZC5lbWl0KHRoaXMuY3JlYXRlZFJlZik7XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAgZXJyb3I6IChlcnJvcikgPT4ge1xyXG4gICAgICAgICAgICB0aGlzLnN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICAgICAgICAgICAgdGhpcy5mb3JtRXJyb3IgPSB0aGlzLmxvZ2dlci5mYWlsdXJlTWVzc2FnZShlcnJvcik7XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgIH0pO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKGVycm9yKSA9PiB7XHJcbiAgICAgICAgdGhpcy5zdWJtaXR0aW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5mb3JtRXJyb3IgPSB0aGlzLmxvZ2dlci5mYWlsdXJlTWVzc2FnZShlcnJvcik7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGxvZ0Fub3RoZXIoKTogdm9pZCB7XHJcbiAgICB0aGlzLmNyZWF0ZWRSZWYgPSAnJztcclxuICAgIHRoaXMudHlwZSA9ICcnO1xyXG4gICAgdGhpcy50eXBlRGV0YWlsID0gJyc7XHJcbiAgICB0aGlzLmRlcGFydG1lbnQgPSAnJztcclxuICAgIHRoaXMudG9vbCA9ICcnO1xyXG4gICAgdGhpcy5jb21tZW50cyA9ICcnO1xyXG4gICAgdGhpcy5zZWxlY3RlZEZpbGVzID0gW107XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gICAgdGhpcy5zdWJ0YXNrRHJhZnRzID0gW107XHJcbiAgICB0aGlzLmZvcm1FcnJvciA9ICcnO1xyXG4gIH1cclxufVxyXG4iXX0=