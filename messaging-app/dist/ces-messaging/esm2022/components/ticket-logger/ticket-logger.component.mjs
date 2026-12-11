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
  `, isInline: true, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#0f172a;background-color:#fff}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i2.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i2.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i3.ɵNgNoValidate, selector: "form:not([ngNoForm]):not([ngNativeValidate])" }, { kind: "directive", type: i3.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i3.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i3.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i3.NgControlStatusGroup, selector: "[formGroupName],[formArrayName],[ngModelGroup],[formGroup],form:not([ngNoForm]),[ngForm]" }, { kind: "directive", type: i3.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i3.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "directive", type: i3.NgForm, selector: "form:not([ngNoForm]):not([formGroup]),ng-form,[ngForm]", inputs: ["ngFormOptions"], outputs: ["ngSubmit"], exportAs: ["ngForm"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i4.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }] });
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
  `, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#0f172a;background-color:#fff}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"] }]
        }], ctorParameters: () => [{ type: i1.TicketLoggerService }], propDecorators: { logged: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5jb21wb25lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi8uLi8uLi9zcmMvbGliL2NvbXBvbmVudHMvdGlja2V0LWxvZ2dlci90aWNrZXQtbG9nZ2VyLmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBVSxNQUFNLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDeEUsT0FBTyxFQUFFLFlBQVksRUFBRSxNQUFNLGlCQUFpQixDQUFDO0FBQy9DLE9BQU8sRUFBRSxXQUFXLEVBQUUsTUFBTSxnQkFBZ0IsQ0FBQztBQUM3QyxPQUFPLEVBQUUsYUFBYSxFQUFFLE1BQU0sd0JBQXdCLENBQUM7QUFFdkQsT0FBTyxFQUFzQixjQUFjLEVBQUUsTUFBTSxpQ0FBaUMsQ0FBQztBQUNyRixPQUFPLEVBQUUsWUFBWSxFQUFFLGtCQUFrQixFQUFFLE1BQU0sNkJBQTZCLENBQUM7Ozs7OztBQThWL0UsTUFBTSxPQUFPLHFCQUFxQjtJQXdCWjtJQXZCVixNQUFNLEdBQUcsSUFBSSxZQUFZLEVBQVUsQ0FBQztJQUU5QyxPQUFPLEdBQUcsS0FBSyxDQUFDO0lBQ2hCLFVBQVUsR0FBRyxLQUFLLENBQUM7SUFDbkIsU0FBUyxHQUFHLEVBQUUsQ0FBQztJQUNmLFNBQVMsR0FBRyxFQUFFLENBQUM7SUFDZixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLFFBQVEsR0FBRyxFQUFFLENBQUM7SUFFZCxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUNqQyxPQUFPLEdBQXlCLEVBQUUsQ0FBQztJQUNuQyxXQUFXLEdBQXlCLEVBQUUsQ0FBQztJQUN2QyxLQUFLLEdBQXlCLEVBQUUsQ0FBQztJQUVqQyxJQUFJLEdBQUcsRUFBRSxDQUFDO0lBQ1YsVUFBVSxHQUFHLEVBQUUsQ0FBQztJQUNoQixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLElBQUksR0FBRyxFQUFFLENBQUM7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Ozs7O0dBb0hULDg3RkFySFMsWUFBWSwrUEFBRSxXQUFXLHFtREFBRSxhQUFhOzs0RkF5VnZDLHFCQUFxQjtrQkE1VmpDLFNBQVM7K0JBQ0UsbUJBQW1CLGNBQ2pCLElBQUksV0FDUCxDQUFDLFlBQVksRUFBRSxXQUFXLEVBQUUsYUFBYSxDQUFDLFlBQ3pDOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQW9IVDt3RkFxT1MsTUFBTTtzQkFBZixNQUFNIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBFdmVudEVtaXR0ZXIsIE9uSW5pdCwgT3V0cHV0IH0gZnJvbSAnQGFuZ3VsYXIvY29yZSc7XHJcbmltcG9ydCB7IENvbW1vbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2NvbW1vbic7XHJcbmltcG9ydCB7IEZvcm1zTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvZm9ybXMnO1xyXG5pbXBvcnQgeyBNYXRJY29uTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvbWF0ZXJpYWwvaWNvbic7XHJcbmltcG9ydCB7IFRpY2tldExvZ2dlclNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBUaWNrZXREb21haW5PcHRpb24sIGRldGFpbHNGb3JUeXBlIH0gZnJvbSAnLi4vLi4vdXRpbHMvdGlja2V0LWZvcm0tb3B0aW9ucyc7XHJcbmltcG9ydCB7IGRyYWdIYXNGaWxlcywgZmlsZXNGcm9tQ2xpcGJvYXJkIH0gZnJvbSAnLi4vLi4vdXRpbHMvY2xpcGJvYXJkLWZpbGVzJztcclxuXHJcbkBDb21wb25lbnQoe1xyXG4gIHNlbGVjdG9yOiAnYXBwLXRpY2tldC1sb2dnZXInLFxyXG4gIHN0YW5kYWxvbmU6IHRydWUsXHJcbiAgaW1wb3J0czogW0NvbW1vbk1vZHVsZSwgRm9ybXNNb2R1bGUsIE1hdEljb25Nb2R1bGVdLFxyXG4gIHRlbXBsYXRlOiBgXHJcbiAgICA8Zm9ybSBjbGFzcz1cInRpY2tldC1sb2dcIiAobmdTdWJtaXQpPVwic3VibWl0KClcIiAocGFzdGUpPVwib25Gb3JtUGFzdGUoJGV2ZW50KVwiICpuZ0lmPVwiIWNyZWF0ZWRSZWZcIj5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJsb2FkRXJyb3JcIj57eyBsb2FkRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8bGFiZWwgY2xhc3M9XCJ0aWNrZXQtbG9nLWxhYmVsXCIgZm9yPVwidGlja2V0LWxvZy10eXBlXCI+XHJcbiAgICAgICAgVHlwZSA8c3Bhbj4qPC9zcGFuPlxyXG4gICAgICA8L2xhYmVsPlxyXG4gICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy10eXBlXCIgbmFtZT1cInR5cGVcIiBbKG5nTW9kZWwpXT1cInR5cGVcIiAobmdNb2RlbENoYW5nZSk9XCJvblR5cGVDaGFuZ2UoKVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHR5cGUuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHR5cGVzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxuZy1jb250YWluZXIgKm5nSWY9XCJkZXRhaWxPcHRpb25zLmxlbmd0aFwiPlxyXG4gICAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRldGFpbFwiPlxyXG4gICAgICAgICAgRGV0YWlsIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgICAgPC9sYWJlbD5cclxuICAgICAgICA8c2VsZWN0IGlkPVwidGlja2V0LWxvZy1kZXRhaWxcIiBuYW1lPVwidHlwZV9kZXRhaWxcIiBbKG5nTW9kZWwpXT1cInR5cGVEZXRhaWxcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRldGFpbC4uLjwvb3B0aW9uPlxyXG4gICAgICAgICAgPG9wdGlvbiAqbmdGb3I9XCJsZXQgaXRlbSBvZiBkZXRhaWxPcHRpb25zXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8L25nLWNvbnRhaW5lcj5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIj5cclxuICAgICAgICBEZXBhcnRtZW50IDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLWRlcGFydG1lbnRcIiBuYW1lPVwiZGVwYXJ0bWVudFwiIFsobmdNb2RlbCldPVwiZGVwYXJ0bWVudFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IGRlcGFydG1lbnQuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIGRlcGFydG1lbnRzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IGl0ZW0ubmFtZSB9fTwvb3B0aW9uPlxyXG4gICAgICA8L3NlbGVjdD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXRvb2xcIj5cclxuICAgICAgICBUb29sIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLXRvb2xcIiBuYW1lPVwidG9vbFwiIFsobmdNb2RlbCldPVwidG9vbFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+U2VsZWN0IHRvb2wuLi48L29wdGlvbj5cclxuICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIHRvb2xzXCIgW3ZhbHVlXT1cIml0ZW0ubmFtZVwiPnt7IHRvb2xMYWJlbChpdGVtLm5hbWUpIH19PC9vcHRpb24+XHJcbiAgICAgIDwvc2VsZWN0PlxyXG4gICAgICA8cCBjbGFzcz1cInRpY2tldC1sb2ctaGludFwiICpuZ0lmPVwiIWxvYWRpbmcgJiYgIXRvb2xzLmxlbmd0aCAmJiAhbG9hZEVycm9yXCI+XHJcbiAgICAgICAgTm8gdG9vbHMgYXJlIGxpbmtlZCB0byB5b3VyIGFjY291bnQuXHJcbiAgICAgIDwvcD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXJlcG9ydGVyXCI+XHJcbiAgICAgICAgUmVwb3J0ZWQgYnkgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgPC9sYWJlbD5cclxuICAgICAgPGlucHV0IGlkPVwidGlja2V0LWxvZy1yZXBvcnRlclwiIHR5cGU9XCJ0ZXh0XCIgW3ZhbHVlXT1cInJlcG9ydGVyXCIgcmVhZG9ubHkgLz5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLWNvbW1lbnRzXCI+Q29tbWVudHM8L2xhYmVsPlxyXG4gICAgICA8dGV4dGFyZWFcclxuICAgICAgICBpZD1cInRpY2tldC1sb2ctY29tbWVudHNcIlxyXG4gICAgICAgIG5hbWU9XCJjb21tZW50c1wiXHJcbiAgICAgICAgcm93cz1cIjRcIlxyXG4gICAgICAgIFsobmdNb2RlbCldPVwiY29tbWVudHNcIlxyXG4gICAgICAgIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIlxyXG4gICAgICAgIHBsYWNlaG9sZGVyPVwiRGVzY3JpYmUgdGhlIGlzc3VlLCBzdGVwcyB0byByZXByb2R1Y2UsIGV4cGVjdGVkIHZzIGFjdHVhbCBiZWhhdmlvdXIuLi5cIlxyXG4gICAgICA+PC90ZXh0YXJlYT5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIj5TdWJ0YXNrczwvbGFiZWw+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2tzXCI+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFza1wiICpuZ0Zvcj1cImxldCBkcmFmdCBvZiBzdWJ0YXNrRHJhZnRzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFzay1udW1cIj57eyBpICsgMSB9fS48L3NwYW4+XHJcbiAgICAgICAgICA8aW5wdXRcclxuICAgICAgICAgICAgdHlwZT1cInRleHRcIlxyXG4gICAgICAgICAgICBbKG5nTW9kZWwpXT1cImRyYWZ0LnRpdGxlXCJcclxuICAgICAgICAgICAgW25hbWVdPVwiJ3N1YnRhc2stJyArIGlcIlxyXG4gICAgICAgICAgICBwbGFjZWhvbGRlcj1cIlN1YnRhc2ssIGUuZy4gQVBJIGVuZHBvaW50IGZvciBleHBvcnRzXCJcclxuICAgICAgICAgICAgbWF4bGVuZ3RoPVwiMzAwXCJcclxuICAgICAgICAgICAgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiXHJcbiAgICAgICAgICAvPlxyXG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlXCIgKGNsaWNrKT1cInJlbW92ZVN1YnRhc2soaSlcIiB0aXRsZT1cIlJlbW92ZSBzdWJ0YXNrXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgPG1hdC1pY29uPmNsb3NlPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJ0YXNrLWFkZFwiIChjbGljayk9XCJhZGRTdWJ0YXNrKClcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCI+XHJcbiAgICAgICAgICA8bWF0LWljb24+YWRkPC9tYXQtaWNvbj5cclxuICAgICAgICAgIEFkZCBzdWJ0YXNrXHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWhpbnRcIiAqbmdJZj1cInN1YnRhc2tEcmFmdHMubGVuZ3RoXCI+XHJcbiAgICAgICAgICBTdWJ0YXNrcyBhcmUgdHJhY2tlZCBvbiB0aGUgdGlja2V0IGFuZCBtdXN0IGFsbCBiZSB0aWNrZWQgb2ZmIGJlZm9yZSB0aGUgdGlja2V0IGNhbiBjbG9zZS5cclxuICAgICAgICA8L3A+XHJcbiAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiPkF0dGFjaG1lbnRzPC9sYWJlbD5cclxuICAgICAgPGRpdlxyXG4gICAgICAgIGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWRcIlxyXG4gICAgICAgIFtjbGFzcy50aWNrZXQtbG9nLXVwbG9hZC0taG92ZXJdPVwiZHJvcEhvdmVyXCJcclxuICAgICAgICAoY2xpY2spPVwiZmlsZUlucHV0LmNsaWNrKClcIlxyXG4gICAgICAgIChkcmFnb3Zlcik9XCJvbkRyYWdPdmVyKCRldmVudClcIlxyXG4gICAgICAgIChkcmFnbGVhdmUpPVwib25EcmFnTGVhdmUoJGV2ZW50KVwiXHJcbiAgICAgICAgKGRyb3ApPVwib25Ecm9wKCRldmVudClcIlxyXG4gICAgICA+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctdXBsb2FkLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj7ihpE8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWQtdGV4dFwiPkNsaWNrLCBwYXN0ZSwgb3IgZHJvcCBmaWxlcyBhbmQgc2NyZWVuc2hvdHM8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy1maWxlc1wiICpuZ0lmPVwic2VsZWN0ZWRGaWxlcy5sZW5ndGhcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLWZpbGVcIiAqbmdGb3I9XCJsZXQgZmlsZSBvZiBzZWxlY3RlZEZpbGVzOyBsZXQgaSA9IGluZGV4XCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLW5hbWVcIj57eyBmaWxlLm5hbWUgfX08L3NwYW4+XHJcbiAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1maWxlLXJlbW92ZVwiIChjbGljayk9XCJyZW1vdmVGaWxlKGksICRldmVudClcIiB0aXRsZT1cIlJlbW92ZSBmaWxlXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmdcIj5cclxuICAgICAgICAgICAgICA8bWF0LWljb24+Y2xvc2U8L21hdC1pY29uPlxyXG4gICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuICAgICAgPGlucHV0ICNmaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvbkZpbGVTZWxlY3QoJGV2ZW50KVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIiAvPlxyXG5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJmb3JtRXJyb3JcIj57eyBmb3JtRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8YnV0dG9uIHR5cGU9XCJzdWJtaXRcIiBjbGFzcz1cInRpY2tldC1sb2ctc3VibWl0XCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxtYXQtaWNvbj5hZGQ8L21hdC1pY29uPlxyXG4gICAgICAgIHt7IHN1Ym1pdHRpbmcgPyAnTG9nZ2luZy4uLicgOiAnTG9nIHRpY2tldCcgfX1cclxuICAgICAgPC9idXR0b24+XHJcbiAgICA8L2Zvcm0+XHJcblxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctZG9uZVwiICpuZ0lmPVwiY3JlYXRlZFJlZlwiPlxyXG4gICAgICA8bWF0LWljb24+Y29uZmlybWF0aW9uX251bWJlcjwvbWF0LWljb24+XHJcbiAgICAgIDxwPlRpY2tldCA8c3Ryb25nPnt7IGNyZWF0ZWRSZWYgfX08L3N0cm9uZz4gd2FzIGxvZ2dlZC48L3A+XHJcbiAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJtaXRcIiAoY2xpY2spPVwibG9nQW5vdGhlcigpXCI+TG9nIGFub3RoZXI8L2J1dHRvbj5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgLnRpY2tldC1sb2csXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgbWFyZ2luOiA4cHggMTJweCAxMnB4O1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1sYWJlbCB7XHJcbiAgICAgIG1hcmdpbi10b3A6IDZweDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjgpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWxhYmVsIHNwYW4ge1xyXG4gICAgICBjb2xvcjogI2Y4NzE3MTtcclxuICAgIH1cclxuXHJcbiAgICBzZWxlY3QsXHJcbiAgICB0ZXh0YXJlYSxcclxuICAgIGlucHV0IHtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wNik7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIGZvbnQtZmFtaWx5OiBpbmhlcml0O1xyXG4gICAgfVxyXG5cclxuICAgIHNlbGVjdCBvcHRpb24ge1xyXG4gICAgICBjb2xvcjogIzBmMTcyYTtcclxuICAgICAgYmFja2dyb3VuZC1jb2xvcjogI2ZmZmZmZjtcclxuICAgIH1cclxuXHJcbiAgICB0ZXh0YXJlYSB7XHJcbiAgICAgIHJlc2l6ZTogdmVydGljYWw7XHJcbiAgICAgIG1pbi1oZWlnaHQ6IDcycHg7XHJcbiAgICB9XHJcblxyXG4gICAgaW5wdXRbcmVhZG9ubHldIHtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC43KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1oaW50LFxyXG4gICAgLnRpY2tldC1sb2ctZXJyb3Ige1xyXG4gICAgICBtYXJnaW46IDA7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC42NSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZXJyb3Ige1xyXG4gICAgICBjb2xvcjogI2ZjYTVhNTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy11cGxvYWQge1xyXG4gICAgICBib3JkZXI6IDJweCBkYXNoZWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjE1KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgcGFkZGluZzogMTZweDtcclxuICAgICAgdGV4dC1hbGlnbjogY2VudGVyO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMCwgMCwgMCwgMC4xNSk7XHJcbiAgICAgIHRyYW5zaXRpb246IGJvcmRlci1jb2xvciAwLjE1cyBlYXNlLCBiYWNrZ3JvdW5kIDAuMTVzIGVhc2U7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkLS1ob3ZlciB7XHJcbiAgICAgIGJvcmRlci1jb2xvcjogcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjY1KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC4yMik7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkLWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDI0cHg7XHJcbiAgICAgIGxpbmUtaGVpZ2h0OiAxO1xyXG4gICAgICBtYXJnaW4tYm90dG9tOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkLXRleHQge1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNTUpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGVzIHtcclxuICAgICAgbWFyZ2luLXRvcDogMTBweDtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZSB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNnB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDM3LCA5OSwgMjM1LCAwLjEyKTtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgzNywgOTksIDIzNSwgMC4yNSk7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDZweDtcclxuICAgICAgcGFkZGluZzogNnB4IDhweCA2cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjgpO1xyXG4gICAgICB0ZXh0LWFsaWduOiBsZWZ0O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGUtbmFtZSB7XHJcbiAgICAgIGZsZXg6IDE7XHJcbiAgICAgIG1pbi13aWR0aDogMDtcclxuICAgICAgd29yZC1icmVhazogYnJlYWstd29yZDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1maWxlLXJlbW92ZSB7XHJcbiAgICAgIGZsZXg6IDAgMCBhdXRvO1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGJvcmRlcjogbm9uZTtcclxuICAgICAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNyk7XHJcbiAgICAgIHBhZGRpbmc6IDJweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogNHB4O1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZS1yZW1vdmUgbWF0LWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDE0cHg7XHJcbiAgICAgIHdpZHRoOiAxNHB4O1xyXG4gICAgICBoZWlnaHQ6IDE0cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFza3Mge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1udW0ge1xyXG4gICAgICBmbGV4OiAwIDAgYXV0bztcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjY1KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrIGlucHV0IHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlLFxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1hZGQge1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNHB4O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTgpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDYpO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjkpO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLXJlbW92ZSB7XHJcbiAgICAgIHBhZGRpbmc6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLWFkZCB7XHJcbiAgICAgIGFsaWduLXNlbGY6IGZsZXgtc3RhcnQ7XHJcbiAgICAgIHBhZGRpbmc6IDZweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGZvbnQtd2VpZ2h0OiA2MDA7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1yZW1vdmUgbWF0LWljb24sXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLWFkZCBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTRweDtcclxuICAgICAgd2lkdGg6IDE0cHg7XHJcbiAgICAgIGhlaWdodDogMTRweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJtaXQge1xyXG4gICAgICBtYXJnaW4tdG9wOiA4cHg7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA0cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMTI3LCAxODAsIDI1NSwgMC41KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC40NSk7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGZvbnQtd2VpZ2h0OiA3MDA7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJtaXQ6ZGlzYWJsZWQge1xyXG4gICAgICBvcGFjaXR5OiAwLjY7XHJcbiAgICAgIGN1cnNvcjogZGVmYXVsdDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJtaXQgbWF0LWljb24sXHJcbiAgICAudGlja2V0LWxvZy1kb25lIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAxNnB4O1xyXG4gICAgICB3aWR0aDogMTZweDtcclxuICAgICAgaGVpZ2h0OiAxNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWRvbmUge1xyXG4gICAgICBhbGlnbi1pdGVtczogZmxleC1zdGFydDtcclxuICAgICAgcGFkZGluZzogMTJweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjM1KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC4xOCk7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZG9uZSBwIHtcclxuICAgICAgbWFyZ2luOiAwO1xyXG4gICAgfVxyXG4gIGBdLFxyXG59KVxyXG5leHBvcnQgY2xhc3MgVGlja2V0TG9nZ2VyQ29tcG9uZW50IGltcGxlbWVudHMgT25Jbml0IHtcclxuICBAT3V0cHV0KCkgbG9nZ2VkID0gbmV3IEV2ZW50RW1pdHRlcjxzdHJpbmc+KCk7XHJcblxyXG4gIGxvYWRpbmcgPSBmYWxzZTtcclxuICBzdWJtaXR0aW5nID0gZmFsc2U7XHJcbiAgbG9hZEVycm9yID0gJyc7XHJcbiAgZm9ybUVycm9yID0gJyc7XHJcbiAgY3JlYXRlZFJlZiA9ICcnO1xyXG4gIHJlcG9ydGVyID0gJyc7XHJcblxyXG4gIHR5cGVzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG4gIGRldGFpbHM6IFRpY2tldERvbWFpbk9wdGlvbltdID0gW107XHJcbiAgZGVwYXJ0bWVudHM6IFRpY2tldERvbWFpbk9wdGlvbltdID0gW107XHJcbiAgdG9vbHM6IFRpY2tldERvbWFpbk9wdGlvbltdID0gW107XHJcblxyXG4gIHR5cGUgPSAnJztcclxuICB0eXBlRGV0YWlsID0gJyc7XHJcbiAgZGVwYXJ0bWVudCA9ICcnO1xyXG4gIHRvb2wgPSAnJztcclxuICBjb21tZW50cyA9ICcnO1xyXG4gIHNlbGVjdGVkRmlsZXM6IEZpbGVbXSA9IFtdO1xyXG4gIGRyb3BIb3ZlciA9IGZhbHNlO1xyXG4gIHN1YnRhc2tEcmFmdHM6IEFycmF5PHsgdGl0bGU6IHN0cmluZzsgcHJpb3JpdHk6ICdMb3cnIHwgJ01lZCcgfCAnSGlnaCcgfT4gPSBbXTtcclxuXHJcbiAgY29uc3RydWN0b3IocHJpdmF0ZSBsb2dnZXI6IFRpY2tldExvZ2dlclNlcnZpY2UpIHt9XHJcblxyXG4gIG5nT25Jbml0KCk6IHZvaWQge1xyXG4gICAgdGhpcy5yZXBvcnRlciA9IHRoaXMubG9nZ2VyLnJlcG9ydGVyRW1haWwoKTtcclxuICAgIHRoaXMubG9hZGluZyA9IHRydWU7XHJcbiAgICB0aGlzLmxvZ2dlci5sb2FkRm9ybU9wdGlvbnMoKS5zdWJzY3JpYmUoe1xyXG4gICAgICBuZXh0OiAob3B0aW9ucykgPT4ge1xyXG4gICAgICAgIHRoaXMudHlwZXMgPSBvcHRpb25zLnR5cGVzO1xyXG4gICAgICAgIHRoaXMuZGV0YWlscyA9IG9wdGlvbnMuZGV0YWlscztcclxuICAgICAgICB0aGlzLmRlcGFydG1lbnRzID0gb3B0aW9ucy5kZXBhcnRtZW50cztcclxuICAgICAgICB0aGlzLnRvb2xzID0gb3B0aW9ucy50b29scztcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6IChlcnJvcikgPT4ge1xyXG4gICAgICAgIHRoaXMubG9hZGluZyA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMubG9hZEVycm9yID0gdGhpcy5sb2dnZXIuZmFpbHVyZU1lc3NhZ2UoZXJyb3IpO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBnZXQgZGV0YWlsT3B0aW9ucygpOiBUaWNrZXREb21haW5PcHRpb25bXSB7XHJcbiAgICByZXR1cm4gZGV0YWlsc0ZvclR5cGUodGhpcy50eXBlLCB0aGlzLmRldGFpbHMpO1xyXG4gIH1cclxuXHJcbiAgdG9vbExhYmVsKG5hbWU6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICByZXR1cm4gbmFtZS5yZXBsYWNlKC9fL2csICcgJyk7XHJcbiAgfVxyXG5cclxuICBvblR5cGVDaGFuZ2UoKTogdm9pZCB7XHJcbiAgICB0aGlzLnR5cGVEZXRhaWwgPSAnJztcclxuICB9XHJcblxyXG4gIG9uRmlsZVNlbGVjdChldmVudDogRXZlbnQpOiB2b2lkIHtcclxuICAgIGNvbnN0IGlucHV0ID0gZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgICBpZiAoaW5wdXQuZmlsZXM/Lmxlbmd0aCkge1xyXG4gICAgICB0aGlzLmFkZEZpbGVzKEFycmF5LmZyb20oaW5wdXQuZmlsZXMpKTtcclxuICAgICAgaW5wdXQudmFsdWUgPSAnJztcclxuICAgIH1cclxuICB9XHJcblxyXG4gIG9uRm9ybVBhc3RlKGV2ZW50OiBDbGlwYm9hcmRFdmVudCk6IHZvaWQge1xyXG4gICAgaWYgKHRoaXMuc3VibWl0dGluZyB8fCB0aGlzLmxvYWRpbmcpIHJldHVybjtcclxuICAgIGNvbnN0IGZpbGVzID0gZmlsZXNGcm9tQ2xpcGJvYXJkKGV2ZW50KTtcclxuICAgIGlmICghZmlsZXMubGVuZ3RoKSByZXR1cm47XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgdGhpcy5hZGRGaWxlcyhmaWxlcyk7XHJcbiAgfVxyXG5cclxuICBvbkRyYWdPdmVyKGV2ZW50OiBEcmFnRXZlbnQpOiB2b2lkIHtcclxuICAgIGlmICh0aGlzLnN1Ym1pdHRpbmcgfHwgdGhpcy5sb2FkaW5nIHx8ICFkcmFnSGFzRmlsZXMoZXZlbnQpKSByZXR1cm47XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgaWYgKGV2ZW50LmRhdGFUcmFuc2ZlcikgZXZlbnQuZGF0YVRyYW5zZmVyLmRyb3BFZmZlY3QgPSAnY29weSc7XHJcbiAgICB0aGlzLmRyb3BIb3ZlciA9IHRydWU7XHJcbiAgfVxyXG5cclxuICBvbkRyYWdMZWF2ZShldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBuZXh0ID0gZXZlbnQucmVsYXRlZFRhcmdldCBhcyBOb2RlIHwgbnVsbDtcclxuICAgIGNvbnN0IHpvbmUgPSBldmVudC5jdXJyZW50VGFyZ2V0IGFzIEhUTUxFbGVtZW50O1xyXG4gICAgaWYgKG5leHQgJiYgem9uZS5jb250YWlucyhuZXh0KSkgcmV0dXJuO1xyXG4gICAgdGhpcy5kcm9wSG92ZXIgPSBmYWxzZTtcclxuICB9XHJcblxyXG4gIG9uRHJvcChldmVudDogRHJhZ0V2ZW50KTogdm9pZCB7XHJcbiAgICBpZiAoIWRyYWdIYXNGaWxlcyhldmVudCkpIHJldHVybjtcclxuICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XHJcbiAgICBldmVudC5zdG9wUHJvcGFnYXRpb24oKTtcclxuICAgIHRoaXMuZHJvcEhvdmVyID0gZmFsc2U7XHJcbiAgICBpZiAodGhpcy5zdWJtaXR0aW5nIHx8IHRoaXMubG9hZGluZykgcmV0dXJuO1xyXG4gICAgdGhpcy5hZGRGaWxlcyhBcnJheS5mcm9tKGV2ZW50LmRhdGFUcmFuc2Zlcj8uZmlsZXMgfHwgW10pKTtcclxuICB9XHJcblxyXG4gIHJlbW92ZUZpbGUoaW5kZXg6IG51bWJlciwgZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBldmVudC5zdG9wUHJvcGFnYXRpb24oKTtcclxuICAgIHRoaXMuc2VsZWN0ZWRGaWxlcy5zcGxpY2UoaW5kZXgsIDEpO1xyXG4gIH1cclxuXHJcbiAgcHJpdmF0ZSBhZGRGaWxlcyhmaWxlczogRmlsZVtdKTogdm9pZCB7XHJcbiAgICBpZiAoIWZpbGVzLmxlbmd0aCkgcmV0dXJuO1xyXG4gICAgdGhpcy5zZWxlY3RlZEZpbGVzID0gWy4uLnRoaXMuc2VsZWN0ZWRGaWxlcywgLi4uZmlsZXNdO1xyXG4gIH1cclxuXHJcbiAgYWRkU3VidGFzaygpOiB2b2lkIHtcclxuICAgIHRoaXMuc3VidGFza0RyYWZ0cy5wdXNoKHsgdGl0bGU6ICcnLCBwcmlvcml0eTogJ01lZCcgfSk7XHJcbiAgfVxyXG5cclxuICByZW1vdmVTdWJ0YXNrKGluZGV4OiBudW1iZXIpOiB2b2lkIHtcclxuICAgIHRoaXMuc3VidGFza0RyYWZ0cy5zcGxpY2UoaW5kZXgsIDEpO1xyXG4gIH1cclxuXHJcbiAgc3VibWl0KCk6IHZvaWQge1xyXG4gICAgdGhpcy5mb3JtRXJyb3IgPSAnJztcclxuICAgIGlmICghdGhpcy50eXBlKSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gJ1NlbGVjdCBhIHRpY2tldCB0eXBlLic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICh0aGlzLmRldGFpbE9wdGlvbnMubGVuZ3RoICYmICF0aGlzLnR5cGVEZXRhaWwpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnU2VsZWN0IGEgdHlwZSBkZXRhaWwuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgaWYgKCF0aGlzLmRlcGFydG1lbnQpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnU2VsZWN0IGEgZGVwYXJ0bWVudC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBpZiAoIXRoaXMudG9vbCkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9IHRoaXMudG9vbHMubGVuZ3RoID8gJ1NlbGVjdCBhIHRvb2wuJyA6ICdObyB0b29scyBhcmUgbGlua2VkIHRvIHlvdXIgYWNjb3VudC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBpZiAoIXRoaXMuY29tbWVudHMudHJpbSgpKSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gJ0FkZCBhIGNvbW1lbnQuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG5cclxuICAgIHRoaXMuc3VibWl0dGluZyA9IHRydWU7XHJcbiAgICBjb25zdCBmaWxlcyA9IFsuLi50aGlzLnNlbGVjdGVkRmlsZXNdO1xyXG4gICAgdGhpcy5sb2dnZXIudXBsb2FkRmlsZXMoZmlsZXMpLnN1YnNjcmliZSh7XHJcbiAgICAgIG5leHQ6ICh1cGxvYWRlZCkgPT4ge1xyXG4gICAgICAgIHRoaXMubG9nZ2VyLmNyZWF0ZVRpY2tldCh7XHJcbiAgICAgICAgICB0eXBlOiB0aGlzLnR5cGUsXHJcbiAgICAgICAgICB0eXBlX2RldGFpbDogdGhpcy50eXBlRGV0YWlsIHx8IHRoaXMudHlwZSxcclxuICAgICAgICAgIGRlcGFydG1lbnQ6IHRoaXMuZGVwYXJ0bWVudCxcclxuICAgICAgICAgIHBsYXRmb3JtOiB0aGlzLnRvb2wsXHJcbiAgICAgICAgICBjb21tZW50czogdGhpcy5jb21tZW50cy50cmltKCksXHJcbiAgICAgICAgICB1c2VyX3JlcXVlc3RlZDogdGhpcy5yZXBvcnRlciB8fCAnVW5rbm93bicsXHJcbiAgICAgICAgICBhdHRhY2htZW50X2lkczogdXBsb2FkZWQubWFwKChmaWxlKSA9PiBmaWxlLmZpbGVfaWQpLFxyXG4gICAgICAgICAgZmlsZW5hbWVzOiB1cGxvYWRlZC5tYXAoKGZpbGUpID0+IGZpbGUuZmlsZW5hbWUpLFxyXG4gICAgICAgICAgc3VidGFza3M6IHRoaXMuc3VidGFza0RyYWZ0c1xyXG4gICAgICAgICAgICAubWFwKChkcmFmdCkgPT4gKHsgdGl0bGU6IGRyYWZ0LnRpdGxlLnRyaW0oKSwgcHJpb3JpdHk6IGRyYWZ0LnByaW9yaXR5IH0pKVxyXG4gICAgICAgICAgICAuZmlsdGVyKChkcmFmdCkgPT4gISFkcmFmdC50aXRsZSksXHJcbiAgICAgICAgfSkuc3Vic2NyaWJlKHtcclxuICAgICAgICAgIG5leHQ6IChyZXN1bHQpID0+IHtcclxuICAgICAgICAgICAgdGhpcy5zdWJtaXR0aW5nID0gZmFsc2U7XHJcbiAgICAgICAgICAgIHRoaXMuY3JlYXRlZFJlZiA9IHJlc3VsdD8udGlja2V0X3JlZiB8fCAnJztcclxuICAgICAgICAgICAgdGhpcy5sb2dnZWQuZW1pdCh0aGlzLmNyZWF0ZWRSZWYpO1xyXG4gICAgICAgICAgfSxcclxuICAgICAgICAgIGVycm9yOiAoZXJyb3IpID0+IHtcclxuICAgICAgICAgICAgdGhpcy5zdWJtaXR0aW5nID0gZmFsc2U7XHJcbiAgICAgICAgICAgIHRoaXMuZm9ybUVycm9yID0gdGhpcy5sb2dnZXIuZmFpbHVyZU1lc3NhZ2UoZXJyb3IpO1xyXG4gICAgICAgICAgfSxcclxuICAgICAgICB9KTtcclxuICAgICAgfSxcclxuICAgICAgZXJyb3I6IChlcnJvcikgPT4ge1xyXG4gICAgICAgIHRoaXMuc3VibWl0dGluZyA9IGZhbHNlO1xyXG4gICAgICAgIHRoaXMuZm9ybUVycm9yID0gdGhpcy5sb2dnZXIuZmFpbHVyZU1lc3NhZ2UoZXJyb3IpO1xyXG4gICAgICB9LFxyXG4gICAgfSk7XHJcbiAgfVxyXG5cclxuICBsb2dBbm90aGVyKCk6IHZvaWQge1xyXG4gICAgdGhpcy5jcmVhdGVkUmVmID0gJyc7XHJcbiAgICB0aGlzLnR5cGUgPSAnJztcclxuICAgIHRoaXMudHlwZURldGFpbCA9ICcnO1xyXG4gICAgdGhpcy5kZXBhcnRtZW50ID0gJyc7XHJcbiAgICB0aGlzLnRvb2wgPSAnJztcclxuICAgIHRoaXMuY29tbWVudHMgPSAnJztcclxuICAgIHRoaXMuc2VsZWN0ZWRGaWxlcyA9IFtdO1xyXG4gICAgdGhpcy5kcm9wSG92ZXIgPSBmYWxzZTtcclxuICAgIHRoaXMuc3VidGFza0RyYWZ0cyA9IFtdO1xyXG4gICAgdGhpcy5mb3JtRXJyb3IgPSAnJztcclxuICB9XHJcbn1cclxuIl19