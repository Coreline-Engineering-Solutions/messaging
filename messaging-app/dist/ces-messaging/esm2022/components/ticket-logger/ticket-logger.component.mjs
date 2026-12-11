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
    <form class="ticket-log" (ngSubmit)="submit()" (paste)="onFormPaste($event)" *ngIf="!createdRef">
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
      <div
        class="ticket-log-upload"
        [class.ticket-log-upload--hover]="dropHover"
        (click)="fileInput.click()"
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
      >
        <div class="ticket-log-upload-icon" aria-hidden="true">↑</div>
        <div class="ticket-log-upload-text">Click, paste, or drop files and screenshots</div>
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
  `, isInline: true, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i2.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i2.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i3.ɵNgNoValidate, selector: "form:not([ngNoForm]):not([ngNativeValidate])" }, { kind: "directive", type: i3.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i3.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i3.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i3.NgControlStatusGroup, selector: "[formGroupName],[formArrayName],[ngModelGroup],[formGroup],form:not([ngNoForm]),[ngForm]" }, { kind: "directive", type: i3.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i3.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "directive", type: i3.NgForm, selector: "form:not([ngNoForm]):not([formGroup]),ng-form,[ngForm]", inputs: ["ngFormOptions"], outputs: ["ngSubmit"], exportAs: ["ngForm"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i4.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-logger', standalone: true, imports: [CommonModule, FormsModule, MatIconModule], template: `
    <form class="ticket-log" (ngSubmit)="submit()" (paste)="onFormPaste($event)" *ngIf="!createdRef">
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
      <div
        class="ticket-log-upload"
        [class.ticket-log-upload--hover]="dropHover"
        (click)="fileInput.click()"
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
      >
        <div class="ticket-log-upload-icon" aria-hidden="true">↑</div>
        <div class="ticket-log-upload-text">Click, paste, or drop files and screenshots</div>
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
  `, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"] }]
        }], ctorParameters: () => [{ type: i1.TicketLoggerService }], propDecorators: { logged: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5jb21wb25lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi8uLi8uLi9zcmMvbGliL2NvbXBvbmVudHMvdGlja2V0LWxvZ2dlci90aWNrZXQtbG9nZ2VyLmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBVSxNQUFNLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDeEUsT0FBTyxFQUFFLFlBQVksRUFBRSxNQUFNLGlCQUFpQixDQUFDO0FBQy9DLE9BQU8sRUFBRSxXQUFXLEVBQUUsTUFBTSxnQkFBZ0IsQ0FBQztBQUM3QyxPQUFPLEVBQUUsYUFBYSxFQUFFLE1BQU0sd0JBQXdCLENBQUM7QUFFdkQsT0FBTyxFQUFzQixjQUFjLEVBQUUsTUFBTSxpQ0FBaUMsQ0FBQztBQUNyRixPQUFPLEVBQUUsWUFBWSxFQUFFLGtCQUFrQixFQUFFLE1BQU0sNkJBQTZCLENBQUM7Ozs7OztBQW9XL0UsTUFBTSxPQUFPLHFCQUFxQjtJQXdCWjtJQXZCVixNQUFNLEdBQUcsSUFBSSxZQUFZLEVBQVUsQ0FBQztJQUU5QyxPQUFPLEdBQUcsS0FBSyxDQUFDO0lBQ2hCLFVBQVUsR0FBRyxLQUFLLENBQUM7SUFDbkIsU0FBUyxHQUFHLEVBQUUsQ0FBQztJQUNmLFNBQVMsR0FBRyxFQUFFLENBQUM7SUFDZixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLFFBQVEsR0FBRyxFQUFFLENBQUM7SUFFZCxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUNqQyxPQUFPLEdBQXlCLEVBQUUsQ0FBQztJQUNuQyxXQUFXLEdBQXlCLEVBQUUsQ0FBQztJQUN2QyxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUVqQyxJQUFJLEdBQUcsRUFBRSxDQUFDO0lBQ1YsVUFBVSxHQUFHLEVBQUUsQ0FBQztJQUNoQixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLElBQUksR0FBRyxFQUFFLENBQUM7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Ozs7O0dBb0hULDBnR0FySFMsWUFBWSwrUEFBRSxXQUFXLHFtREFBRSxhQUFhOzs0RkErVnZDLHFCQUFxQjtrQkFsV2pDLFNBQVM7K0JBQ0UsbUJBQW1CLGNBQ2pCLElBQUksV0FDUCxDQUFDLFlBQVksRUFBRSxXQUFXLEVBQUUsYUFBYSxDQUFDLFlBQ3pDOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQW9IVDt3RkEyT1MsTUFBTTtzQkFBZixNQUFNIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBFdmVudEVtaXR0ZXIsIE9uSW5pdCwgT3V0cHV0IH0gZnJvbSAnQGFuZ3VsYXIvY29yZSc7XHJcbmltcG9ydCB7IENvbW1vbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2NvbW1vbic7XHJcbmltcG9ydCB7IEZvcm1zTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvZm9ybXMnO1xyXG5pbXBvcnQgeyBNYXRJY29uTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvbWF0ZXJpYWwvaWNvbic7XHJcbmltcG9ydCB7IFRpY2tldExvZ2dlclNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBUaWNrZXREb21haW5PcHRpb24sIGRldGFpbHNGb3JUeXBlIH0gZnJvbSAnLi4vLi4vdXRpbHMvdGlja2V0LWZvcm0tb3B0aW9ucyc7XHJcbmltcG9ydCB7IGRyYWdIYXNGaWxlcywgZmlsZXNGcm9tQ2xpcGJvYXJkIH0gZnJvbSAnLi4vLi4vdXRpbHMvY2xpcGJvYXJkLWZpbGVzJztcclxuXHJcbkBDb21wb25lbnQoe1xyXG4gIHNlbGVjdG9yOiAnYXBwLXRpY2tldC1sb2dnZXInLFxyXG4gIHN0YW5kYWxvbmU6IHRydWUsXHJcbiAgaW1wb3J0czogW0NvbW1vbk1vZHVsZSwgRm9ybXNNb2R1bGUsIE1hdEljb25Nb2R1bGVdLFxyXG4gIHRlbXBsYXRlOiBgXHJcbiAgICA8Zm9ybSBjbGFzcz1cInRpY2tldC1sb2dcIiAobmdTdWJtaXQpPVwic3VibWl0KClcIiAocGFzdGUpPVwib25Gb3JtUGFzdGUoJGV2ZW50KVwiICpuZ0lmPVwiIWNyZWF0ZWRSZWZcIj5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJsb2FkRXJyb3JcIj57eyBsb2FkRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8bGFiZWwgY2xhc3M9XCJ0aWNrZXQtbG9nLWxhYmVsXCIgZm9yPVwidGlja2V0LWxvZy10eXBlXCI+XHJcbiAgICAgICAgVHlwZSA8c3Bhbj4qPC9zcGFuPlxyXG4gICAgICA8L2xhYmVsPlxyXG4gICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy10eXBlXCIgbmFtZT1cInR5cGVcIiBbKG5nTW9kZWwpXT1cInR5cGVcIiAobmdNb2RlbENoYW5nZSk9XCJvblR5cGVDaGFuZ2UoKVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHR5cGUuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHR5cGVzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxuZy1jb250YWluZXIgKm5nSWY9XCJkZXRhaWxPcHRpb25zLmxlbmd0aFwiPlxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRldGFpbFwiPlxyXG4gICAgICAgICAgRGV0YWlsIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgICAgPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy1kZXRhaWxcIiBuYW1lPVwidHlwZV9kZXRhaWxcIiBbKG5nTW9kZWwpXT1cInR5cGVEZXRhaWxcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRldGFpbC4uLjwvb3B0aW9uPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgaXRlbSBvZiBkZXRhaWxPcHRpb25zXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8L25nLWNvbnRhaW5lcj5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIj5cclxuICAgICAgICBEZXBhcnRtZW50IDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIiBuYW1lPVwiZGVwYXJ0bWVudFwiIFsobmdNb2RlbCldPVwiZGVwYXJ0bWVudFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRlcGFydG1lbnQuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIGRlcGFydG1lbnRzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXRvb2xcIj5cclxuICAgICAgICBUb29sIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLXRvb2xcIiBuYW1lPVwidG9vbFwiIFsobmdNb2RlbCldPVwidG9vbFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHRvb2wuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRvb2xzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IHRvb2xMYWJlbChpdGVtLm5hbWUpIH19PC9vcHRpb24+XHJcbiAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8cCBjbGFzcz1cInRpY2tldC1sb2ctaGludFwiICpuZ0lmPVwiIWxvYWRpbmcgJiYgIXRvb2xzLmxlbmd0aCAmJiAhbG9hZEVycm9yXCI+XHJcbiAgICAgICAgTm8gdG9vbHMgYXJlIGxpbmtlZCB0byB5b3VyIGFjY291bnQuXHJcbiAgICAgIDwvcD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXJlcG9ydGVyXCI+XHJcbiAgICAgICAgUmVwb3J0ZWQgYnkgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgPC9sYWJlbD5cclxuICAgICAgPGlucHV0IGlkPVwidGlja2V0LWxvZy1yZXBvcnRlclwiIHR5cGU9XCJ0ZXh0XCIgW3ZhbHVlXT1cInJlcG9ydGVyXCIgcmVhZG9ubHkgLz5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWNvbW1lbnRzXCI+Q29tbWVudHM8L2xhYmVsPlxyXG4gICAgICA8dGV4dGFyZWFcclxuICAgICAgICBpZD1cInRpY2tldC1sb2ctY29tbWVudHNcIlxyXG4gICAgICAgIG5hbWU9XCJjb21tZW50c1wiXHJcbiAgICAgICAgcm93cz1cIjRcIlxyXG4gICAgICAgIFsobmdNb2RlbCldPVwiY29tbWVudHNcIlxyXG4gICAgICAgIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIlxyXG4gICAgICAgIHBsYWNlaG9sZGVyPVwiRGVzY3JpYmUgdGhlIGlzc3VlLCBzdGVwcyB0byByZXByb2R1Y2UsIGV4cGVjdGVkIHZzIGFjdHVhbCBiZWhhdmlvdXIuLi5cIlxyXG4gICAgICA+PC90ZXh0YXJlYT5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIj5TdWJ0YXNrczwvbGFiZWw+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2tzXCI+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFza1wiICpuZ0Zvcj1cImxldCBkcmFmdCBvZiBzdWJ0YXNrRHJhZnRzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFzay1udW1cIj57eyBpICsgMSB9fS48L3NwYW4+XHJcbiAgICAgICAgICA8aW5wdXRcclxuICAgICAgICAgICAgdHlwZT1cInRleHRcIlxyXG4gICAgICAgICAgICBbKG5nTW9kZWwpXT1cImRyYWZ0LnRpdGxlXCJcclxuICAgICAgICAgICAgW25hbWVdPVwiJ3N1YnRhc2stJyArIGlcIlxyXG4gICAgICAgICAgICBwbGFjZWhvbGRlcj1cIlN1YnRhc2ssIGUuZy4gQVBJIGVuZHBvaW50IGZvciBleHBvcnRzXCJcclxuICAgICAgICAgICAgbWF4bGVuZ3RoPVwiMzAwXCJcclxuICAgICAgICAgICAgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiXHJcbiAgICAgICAgICAvPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlXCIgKGNsaWNrKT1cInJlbW92ZVN1YnRhc2soaSlcIiB0aXRsZT1cIlJlbW92ZSBzdWJ0YXNrXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJ0YXNrLWFkZFwiIChjbGljayk9XCJhZGRTdWJ0YXNrKClcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8bWF0LWljb24+YWRkPC9tYXQtaWNvbj5cclxuICAgICAgICAgIEFkZCBzdWJ0YXNrXHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWhpbnRcIiAqbmdJZj1cInN1YnRhc2tEcmFmdHMubGVuZ3RoXCI+XHJcbiAgICAgICAgICBTdWJ0YXNrcyBhcmUgdHJhY2tlZCBvbiB0aGUgdGlja2V0IGFuZCBtdXN0IGFsbCBiZSB0aWNrZWQgb2ZmIGJlZm9yZSB0aGUgdGlja2V0IGNhbiBjbG9zZS5cclxuICAgICAgICA8L3A+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiPkF0dGFjaG1lbnRzPC9sYWJlbD5cclxuICAgICAgPGRpdlxyXG4gICAgICAgIGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWRcIlxyXG4gICAgICAgIFtjbGFzcy50aWNrZXQtbG9nLXVwbG9hZC0taG92ZXJdPVwiZHJvcEhvdmVyXCJcclxuICAgICAgICAoY2xpY2spPVwiZmlsZUlucHV0LmNsaWNrKClcIlxyXG4gICAgICAgIChkcmFnb3Zlcik9XCJvbkRyYWdPdmVyKCRldmVudClcIlxyXG4gICAgICAgIChkcmFnbGVhdmUpPVwib25EcmFnTGVhdmUoJGV2ZW50KVwiXHJcbiAgICAgICAgKGRyb3ApPVwib25Ecm9wKCRldmVudClcIlxyXG4gICAgICA+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctdXBsb2FkLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj7ihpE8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWQtdGV4dFwiPkNsaWNrLCBwYXN0ZSwgb3IgZHJvcCBmaWxlcyBhbmQgc2NyZWVuc2hvdHM8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy1maWxlc1wiICpuZ0lmPVwic2VsZWN0ZWRGaWxlcy5sZW5ndGhcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLWZpbGVcIiAqbmdGb3I9XCJsZXQgZmlsZSBvZiBzZWxlY3RlZEZpbGVzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLW5hbWVcIj57eyBmaWxlLm5hbWUgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLXJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVGaWxlKGksICRldmVudClcIiB0aXRsZT1cIlJlbW92ZSBmaWxlXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgICA8bWF0LWljb24+Y2xvc2U8L21hdC1pY29uPlxyXG4gICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuICAgICAgPGlucHV0ICNmaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvbkZpbGVTZWxlY3QoJGV2ZW50KVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIiAvPlxyXG5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJmb3JtRXJyb3JcIj57eyBmb3JtRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8YnV0dG9uIHR5cGU9XCJzdWJtaXRcIiBjbGFzcz1cInRpY2tldC1sb2ctc3VibWl0XCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxtYXQtaWNvbj5hZGQ8L21hdC1pY29uPlxyXG4gICAgICAgIHt7IHN1Ym1pdHRpbmcgPyAnTG9nZ2luZy4uLicgOiAnTG9nIHRpY2tldCcgfX1cclxuICAgICAgPC9idXR0b24+XHJcbiAgICA8L2Zvcm0+XHJcblxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctZG9uZVwiICpuZ0lmPVwiY3JlYXRlZFJlZlwiPlxyXG4gICAgICA8bWF0LWljb24+Y29uZmlybWF0aW9uX251bWJlcjwvbWF0LWljb24+XHJcbiAgICAgIDxwPlRpY2tldCA8c3Ryb25nPnt7IGNyZWF0ZWRSZWYgfX08L3N0cm9uZz4gd2FzIGxvZ2dlZC48L3A+XHJcbiAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJtaXRcIiAoY2xpY2spPVwibG9nQW5vdGhlcigpXCI+TG9nIGFub3RoZXI8L2J1dHRvbj5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgLnRpY2tldC1sb2csXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgbWFyZ2luOiA4cHggMTJweCAxMnB4O1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1sYWJlbCB7XHJcbiAgICAgIG1hcmdpbi10b3A6IDZweDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjgpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWxhYmVsIHNwYW4ge1xyXG4gICAgICBjb2xvcjogI2Y4NzE3MTtcclxuICAgIH1cclxuXHJcbiAgICBzZWxlY3QsXHJcbiAgICB0ZXh0YXJlYSxcclxuICAgIGlucHV0IHtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwZDI1NDA7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIGZvbnQtZmFtaWx5OiBpbmhlcml0O1xyXG4gICAgfVxyXG5cclxuICAgIHNlbGVjdCBvcHRpb24ge1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYmFja2dyb3VuZC1jb2xvcjogIzBkMjU0MDtcclxuICAgIH1cclxuXHJcbiAgICBzZWxlY3Qgb3B0aW9uOmNoZWNrZWQsXHJcbiAgICBzZWxlY3Qgb3B0aW9uOmhvdmVyIHtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIGJhY2tncm91bmQtY29sb3I6ICMxYTVmYTg7XHJcbiAgICB9XHJcblxyXG4gICAgdGV4dGFyZWEge1xyXG4gICAgICByZXNpemU6IHZlcnRpY2FsO1xyXG4gICAgICBtaW4taGVpZ2h0OiA3MnB4O1xyXG4gICAgfVxyXG5cclxuICAgIGlucHV0W3JlYWRvbmx5XSB7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNyk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctaGludCxcclxuICAgIC50aWNrZXQtbG9nLWVycm9yIHtcclxuICAgICAgbWFyZ2luOiAwO1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNjUpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWVycm9yIHtcclxuICAgICAgY29sb3I6ICNmY2E1YTU7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkIHtcclxuICAgICAgYm9yZGVyOiAycHggZGFzaGVkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xNSk7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIHBhZGRpbmc6IDE2cHg7XHJcbiAgICAgIHRleHQtYWxpZ246IGNlbnRlcjtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDAsIDAsIDAsIDAuMTUpO1xyXG4gICAgICB0cmFuc2l0aW9uOiBib3JkZXItY29sb3IgMC4xNXMgZWFzZSwgYmFja2dyb3VuZCAwLjE1cyBlYXNlO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXVwbG9hZC0taG92ZXIge1xyXG4gICAgICBib3JkZXItY29sb3I6IHJnYmEoMTI3LCAxODAsIDI1NSwgMC42NSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMjIpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXVwbG9hZC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAyNHB4O1xyXG4gICAgICBsaW5lLWhlaWdodDogMTtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXVwbG9hZC10ZXh0IHtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjU1KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1maWxlcyB7XHJcbiAgICAgIG1hcmdpbi10b3A6IDEwcHg7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XHJcbiAgICAgIGdhcDogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGUge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgzNywgOTksIDIzNSwgMC4xMik7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMzcsIDk5LCAyMzUsIDAuMjUpO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA2cHg7XHJcbiAgICAgIHBhZGRpbmc6IDZweCA4cHggNnB4IDEwcHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC44KTtcclxuICAgICAgdGV4dC1hbGlnbjogbGVmdDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1maWxlLW5hbWUge1xyXG4gICAgICBmbGV4OiAxO1xyXG4gICAgICBtaW4td2lkdGg6IDA7XHJcbiAgICAgIHdvcmQtYnJlYWs6IGJyZWFrLXdvcmQ7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZS1yZW1vdmUge1xyXG4gICAgICBmbGV4OiAwIDAgYXV0bztcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBib3JkZXI6IG5vbmU7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjcpO1xyXG4gICAgICBwYWRkaW5nOiAycHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDRweDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGUtcmVtb3ZlIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAxNHB4O1xyXG4gICAgICB3aWR0aDogMTRweDtcclxuICAgICAgaGVpZ2h0OiAxNHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2tzIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzayB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stbnVtIHtcclxuICAgICAgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC42NSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzayBpbnB1dCB7XHJcbiAgICAgIGZsZXg6IDE7XHJcbiAgICAgIG1pbi13aWR0aDogMDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLXJlbW92ZSxcclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stYWRkIHtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjE4KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA2KTtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC45KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1yZW1vdmUge1xyXG4gICAgICBwYWRkaW5nOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1hZGQge1xyXG4gICAgICBhbGlnbi1zZWxmOiBmbGV4LXN0YXJ0O1xyXG4gICAgICBwYWRkaW5nOiA2cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlIG1hdC1pY29uLFxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1hZGQgbWF0LWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDE0cHg7XHJcbiAgICAgIHdpZHRoOiAxNHB4O1xyXG4gICAgICBoZWlnaHQ6IDE0cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0IHtcclxuICAgICAgbWFyZ2luLXRvcDogOHB4O1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNHB4O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDEyNywgMTgwLCAyNTUsIDAuNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuNDUpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBmb250LXdlaWdodDogNzAwO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0OmRpc2FibGVkIHtcclxuICAgICAgb3BhY2l0eTogMC42O1xyXG4gICAgICBjdXJzb3I6IGRlZmF1bHQ7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0IG1hdC1pY29uLFxyXG4gICAgLnRpY2tldC1sb2ctZG9uZSBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTZweDtcclxuICAgICAgd2lkdGg6IDE2cHg7XHJcbiAgICAgIGhlaWdodDogMTZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgYWxpZ24taXRlbXM6IGZsZXgtc3RhcnQ7XHJcbiAgICAgIHBhZGRpbmc6IDEycHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMTI3LCAxODAsIDI1NSwgMC4zNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMTgpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgZm9udC1zaXplOiAxM3B4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWRvbmUgcCB7XHJcbiAgICAgIG1hcmdpbjogMDtcclxuICAgIH1cclxuICBgXSxcclxufSlcclxuZXhwb3J0IGNsYXNzIFRpY2tldExvZ2dlckNvbXBvbmVudCBpbXBsZW1lbnRzIE9uSW5pdCB7XHJcbiAgQE91dHB1dCgpIGxvZ2dlZCA9IG5ldyBFdmVudEVtaXR0ZXI8c3RyaW5nPigpO1xyXG5cclxuICBsb2FkaW5nID0gZmFsc2U7XHJcbiAgc3VibWl0dGluZyA9IGZhbHNlO1xyXG4gIGxvYWRFcnJvciA9ICcnO1xyXG4gIGZvcm1FcnJvciA9ICcnO1xyXG4gIGNyZWF0ZWRSZWYgPSAnJztcclxuICByZXBvcnRlciA9ICcnO1xyXG5cclxuICB0eXBlczogVGlja2V0RG9tYWluT3B0aW9uW10gPSBbXTtcclxuICBkZXRhaWxzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG4gIGRlcGFydG1lbnRzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG4gIHRvb2xzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG5cclxuICB0eXBlID0gJyc7XHJcbiAgdHlwZURldGFpbCA9ICcnO1xyXG4gIGRlcGFydG1lbnQgPSAnJztcclxuICB0b29sID0gJyc7XHJcbiAgY29tbWVudHMgPSAnJztcclxuICBzZWxlY3RlZEZpbGVzOiBGaWxlW10gPSBbXTtcclxuICBkcm9wSG92ZXIgPSBmYWxzZTtcclxuICBzdWJ0YXNrRHJhZnRzOiBBcnJheTx7IHRpdGxlOiBzdHJpbmc7IHByaW9yaXR5OiAnTG93JyB8ICdNZWQnIHwgJ0hpZ2gnIH0+ID0gW107XHJcblxyXG4gIGNvbnN0cnVjdG9yKHByaXZhdGUgbG9nZ2VyOiBUaWNrZXRMb2dnZXJTZXJ2aWNlKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMucmVwb3J0ZXIgPSB0aGlzLmxvZ2dlci5yZXBvcnRlckVtYWlsKCk7XHJcbiAgICB0aGlzLmxvYWRpbmcgPSB0cnVlO1xyXG4gICAgdGhpcy5sb2dnZXIubG9hZEZvcm1PcHRpb25zKCkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKG9wdGlvbnMpID0+IHtcclxuICAgICAgICB0aGlzLnR5cGVzID0gb3B0aW9ucy50eXBlcztcclxuICAgICAgICB0aGlzLmRldGFpbHMgPSBvcHRpb25zLmRldGFpbHM7XHJcbiAgICAgICAgdGhpcy5kZXBhcnRtZW50cyA9IG9wdGlvbnMuZGVwYXJ0bWVudHM7XHJcbiAgICAgICAgdGhpcy50b29scyA9IG9wdGlvbnMudG9vbHM7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoZXJyb3IpID0+IHtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRFcnJvciA9IHRoaXMubG9nZ2VyLmZhaWx1cmVNZXNzYWdlKGVycm9yKTtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGRldGFpbE9wdGlvbnMoKTogVGlja2V0RG9tYWluT3B0aW9uW10ge1xyXG4gICAgcmV0dXJuIGRldGFpbHNGb3JUeXBlKHRoaXMudHlwZSwgdGhpcy5kZXRhaWxzKTtcclxuICB9XHJcblxyXG4gIHRvb2xMYWJlbChuYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgcmV0dXJuIG5hbWUucmVwbGFjZSgvXy9nLCAnICcpO1xyXG4gIH1cclxuXHJcbiAgb25UeXBlQ2hhbmdlKCk6IHZvaWQge1xyXG4gICAgdGhpcy50eXBlRGV0YWlsID0gJyc7XHJcbiAgfVxyXG5cclxuICBvbkZpbGVTZWxlY3QoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBpbnB1dCA9IGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50O1xyXG4gICAgaWYgKGlucHV0LmZpbGVzPy5sZW5ndGgpIHtcclxuICAgICAgdGhpcy5hZGRGaWxlcyhBcnJheS5mcm9tKGlucHV0LmZpbGVzKSk7XHJcbiAgICAgIGlucHV0LnZhbHVlID0gJyc7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBvbkZvcm1QYXN0ZShldmVudDogQ2xpcGJvYXJkRXZlbnQpOiB2b2lkIHtcclxuICAgIGlmICh0aGlzLnN1Ym1pdHRpbmcgfHwgdGhpcy5sb2FkaW5nKSByZXR1cm47XHJcbiAgICBjb25zdCBmaWxlcyA9IGZpbGVzRnJvbUNsaXBib2FyZChldmVudCk7XHJcbiAgICBpZiAoIWZpbGVzLmxlbmd0aCkgcmV0dXJuO1xyXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcclxuICAgIHRoaXMuYWRkRmlsZXMoZmlsZXMpO1xyXG4gIH1cclxuXHJcbiAgb25EcmFnT3ZlcihldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBpZiAodGhpcy5zdWJtaXR0aW5nIHx8IHRoaXMubG9hZGluZyB8fCAhZHJhZ0hhc0ZpbGVzKGV2ZW50KSkgcmV0dXJuO1xyXG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcclxuICAgIGlmIChldmVudC5kYXRhVHJhbnNmZXIpIGV2ZW50LmRhdGFUcmFuc2Zlci5kcm9wRWZmZWN0ID0gJ2NvcHknO1xyXG4gICAgdGhpcy5kcm9wSG92ZXIgPSB0cnVlO1xyXG4gIH1cclxuXHJcbiAgb25EcmFnTGVhdmUoZXZlbnQ6IERyYWdFdmVudCk6IHZvaWQge1xyXG4gICAgY29uc3QgbmV4dCA9IGV2ZW50LnJlbGF0ZWRUYXJnZXQgYXMgTm9kZSB8IG51bGw7XHJcbiAgICBjb25zdCB6b25lID0gZXZlbnQuY3VycmVudFRhcmdldCBhcyBIVE1MRWxlbWVudDtcclxuICAgIGlmIChuZXh0ICYmIHpvbmUuY29udGFpbnMobmV4dCkpIHJldHVybjtcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgfVxyXG5cclxuICBvbkRyb3AoZXZlbnQ6IERyYWdFdmVudCk6IHZvaWQge1xyXG4gICAgaWYgKCFkcmFnSGFzRmlsZXMoZXZlbnQpKSByZXR1cm47XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgZXZlbnQuc3RvcFByb3BhZ2F0aW9uKCk7XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gICAgaWYgKHRoaXMuc3VibWl0dGluZyB8fCB0aGlzLmxvYWRpbmcpIHJldHVybjtcclxuICAgIHRoaXMuYWRkRmlsZXMoQXJyYXkuZnJvbShldmVudC5kYXRhVHJhbnNmZXI/LmZpbGVzIHx8IFtdKSk7XHJcbiAgfVxyXG5cclxuICByZW1vdmVGaWxlKGluZGV4OiBudW1iZXIsIGV2ZW50OiBFdmVudCk6IHZvaWQge1xyXG4gICAgZXZlbnQuc3RvcFByb3BhZ2F0aW9uKCk7XHJcbiAgICB0aGlzLnNlbGVjdGVkRmlsZXMuc3BsaWNlKGluZGV4LCAxKTtcclxuICB9XHJcblxyXG4gIHByaXZhdGUgYWRkRmlsZXMoZmlsZXM6IEZpbGVbXSk6IHZvaWQge1xyXG4gICAgaWYgKCFmaWxlcy5sZW5ndGgpIHJldHVybjtcclxuICAgIHRoaXMuc2VsZWN0ZWRGaWxlcyA9IFsuLi50aGlzLnNlbGVjdGVkRmlsZXMsIC4uLmZpbGVzXTtcclxuICB9XHJcblxyXG4gIGFkZFN1YnRhc2soKTogdm9pZCB7XHJcbiAgICB0aGlzLnN1YnRhc2tEcmFmdHMucHVzaCh7IHRpdGxlOiAnJywgcHJpb3JpdHk6ICdNZWQnIH0pO1xyXG4gIH1cclxuXHJcbiAgcmVtb3ZlU3VidGFzayhpbmRleDogbnVtYmVyKTogdm9pZCB7XHJcbiAgICB0aGlzLnN1YnRhc2tEcmFmdHMuc3BsaWNlKGluZGV4LCAxKTtcclxuICB9XHJcblxyXG4gIHN1Ym1pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMuZm9ybUVycm9yID0gJyc7XHJcbiAgICBpZiAoIXRoaXMudHlwZSkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdTZWxlY3QgYSB0aWNrZXQgdHlwZS4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBpZiAodGhpcy5kZXRhaWxPcHRpb25zLmxlbmd0aCAmJiAhdGhpcy50eXBlRGV0YWlsKSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gJ1NlbGVjdCBhIHR5cGUgZGV0YWlsLic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICghdGhpcy5kZXBhcnRtZW50KSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gJ1NlbGVjdCBhIGRlcGFydG1lbnQuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgaWYgKCF0aGlzLnRvb2wpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSB0aGlzLnRvb2xzLmxlbmd0aCA/ICdTZWxlY3QgYSB0b29sLicgOiAnTm8gdG9vbHMgYXJlIGxpbmtlZCB0byB5b3VyIGFjY291bnQuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgaWYgKCF0aGlzLmNvbW1lbnRzLnRyaW0oKSkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdBZGQgYSBjb21tZW50Lic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuXHJcbiAgICB0aGlzLnN1Ym1pdHRpbmcgPSB0cnVlO1xyXG4gICAgY29uc3QgZmlsZXMgPSBbLi4udGhpcy5zZWxlY3RlZEZpbGVzXTtcclxuICAgIHRoaXMubG9nZ2VyLnVwbG9hZEZpbGVzKGZpbGVzKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAodXBsb2FkZWQpID0+IHtcclxuICAgICAgICB0aGlzLmxvZ2dlci5jcmVhdGVUaWNrZXQoe1xyXG4gICAgICAgICAgdHlwZTogdGhpcy50eXBlLFxyXG4gICAgICAgICAgdHlwZV9kZXRhaWw6IHRoaXMudHlwZURldGFpbCB8fCB0aGlzLnR5cGUsXHJcbiAgICAgICAgICBkZXBhcnRtZW50OiB0aGlzLmRlcGFydG1lbnQsXHJcbiAgICAgICAgICBwbGF0Zm9ybTogdGhpcy50b29sLFxyXG4gICAgICAgICAgY29tbWVudHM6IHRoaXMuY29tbWVudHMudHJpbSgpLFxyXG4gICAgICAgICAgdXNlcl9yZXF1ZXN0ZWQ6IHRoaXMucmVwb3J0ZXIgfHwgJ1Vua25vd24nLFxyXG4gICAgICAgICAgYXR0YWNobWVudF9pZHM6IHVwbG9hZGVkLm1hcCgoZmlsZSkgPT4gZmlsZS5maWxlX2lkKSxcclxuICAgICAgICAgIGZpbGVuYW1lczogdXBsb2FkZWQubWFwKChmaWxlKSA9PiBmaWxlLmZpbGVuYW1lKSxcclxuICAgICAgICAgIHN1YnRhc2tzOiB0aGlzLnN1YnRhc2tEcmFmdHNcclxuICAgICAgICAgICAgLm1hcCgoZHJhZnQpID0+ICh7IHRpdGxlOiBkcmFmdC50aXRsZS50cmltKCksIHByaW9yaXR5OiBkcmFmdC5wcmlvcml0eSB9KSlcclxuICAgICAgICAgICAgLmZpbHRlcigoZHJhZnQpID0+ICEhZHJhZnQudGl0bGUpLFxyXG4gICAgICAgIH0pLnN1YnNjcmliZSh7XHJcbiAgICAgICAgICBuZXh0OiAocmVzdWx0KSA9PiB7XHJcbiAgICAgICAgICAgIHRoaXMuc3VibWl0dGluZyA9IGZhbHNlO1xyXG4gICAgICAgICAgICB0aGlzLmNyZWF0ZWRSZWYgPSByZXN1bHQ/LnRpY2tldF9yZWYgfHwgJyc7XHJcbiAgICAgICAgICAgIHRoaXMubG9nZ2VkLmVtaXQodGhpcy5jcmVhdGVkUmVmKTtcclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgICBlcnJvcjogKGVycm9yKSA9PiB7XHJcbiAgICAgICAgICAgIHRoaXMuc3VibWl0dGluZyA9IGZhbHNlO1xyXG4gICAgICAgICAgICB0aGlzLmZvcm1FcnJvciA9IHRoaXMubG9nZ2VyLmZhaWx1cmVNZXNzYWdlKGVycm9yKTtcclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgfSk7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoZXJyb3IpID0+IHtcclxuICAgICAgICB0aGlzLnN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmZvcm1FcnJvciA9IHRoaXMubG9nZ2VyLmZhaWx1cmVNZXNzYWdlKGVycm9yKTtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgbG9nQW5vdGhlcigpOiB2b2lkIHtcclxuICAgIHRoaXMuY3JlYXRlZFJlZiA9ICcnO1xyXG4gICAgdGhpcy50eXBlID0gJyc7XHJcbiAgICB0aGlzLnR5cGVEZXRhaWwgPSAnJztcclxuICAgIHRoaXMuZGVwYXJ0bWVudCA9ICcnO1xyXG4gICAgdGhpcy50b29sID0gJyc7XHJcbiAgICB0aGlzLmNvbW1lbnRzID0gJyc7XHJcbiAgICB0aGlzLnNlbGVjdGVkRmlsZXMgPSBbXTtcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgICB0aGlzLnN1YnRhc2tEcmFmdHMgPSBbXTtcclxuICAgIHRoaXMuZm9ybUVycm9yID0gJyc7XHJcbiAgfVxyXG59XHJcbiJdfQ==