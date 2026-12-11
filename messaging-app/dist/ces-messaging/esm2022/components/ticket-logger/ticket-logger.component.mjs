import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { detailsForType } from '../../utils/ticket-form-options';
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
        if (input.files && input.files.length > 0) {
            this.selectedFiles = Array.from(input.files);
        }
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
        this.subtaskDrafts = [];
        this.formError = '';
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, deps: [{ token: i1.TicketLoggerService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketLoggerComponent, isStandalone: true, selector: "app-ticket-logger", outputs: { logged: "logged" }, ngImport: i0, template: `
    <form class="ticket-log" (ngSubmit)="submit()" *ngIf="!createdRef">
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
        <div class="ticket-log-upload-text">Click to upload files or screenshots</div>
        <div class="ticket-log-files" *ngIf="selectedFiles.length">
          <div class="ticket-log-file" *ngFor="let file of selectedFiles">{{ file.name }}</div>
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
  `, isInline: true, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#0f172a;background-color:#fff}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 10px;font-size:11px;color:#fffc;text-align:left;word-break:break-word}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i2.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i2.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i3.ɵNgNoValidate, selector: "form:not([ngNoForm]):not([ngNativeValidate])" }, { kind: "directive", type: i3.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i3.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i3.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i3.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i3.NgControlStatusGroup, selector: "[formGroupName],[formArrayName],[ngModelGroup],[formGroup],form:not([ngNoForm]),[ngForm]" }, { kind: "directive", type: i3.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i3.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "directive", type: i3.NgForm, selector: "form:not([ngNoForm]):not([formGroup]),ng-form,[ngForm]", inputs: ["ngFormOptions"], outputs: ["ngSubmit"], exportAs: ["ngForm"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i4.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-logger', standalone: true, imports: [CommonModule, FormsModule, MatIconModule], template: `
    <form class="ticket-log" (ngSubmit)="submit()" *ngIf="!createdRef">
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
        <div class="ticket-log-upload-text">Click to upload files or screenshots</div>
        <div class="ticket-log-files" *ngIf="selectedFiles.length">
          <div class="ticket-log-file" *ngFor="let file of selectedFiles">{{ file.name }}</div>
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
  `, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#0f172a;background-color:#fff}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 10px;font-size:11px;color:#fffc;text-align:left;word-break:break-word}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"] }]
        }], ctorParameters: () => [{ type: i1.TicketLoggerService }], propDecorators: { logged: [{
                type: Output
            }] } });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGlja2V0LWxvZ2dlci5jb21wb25lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi8uLi8uLi9zcmMvbGliL2NvbXBvbmVudHMvdGlja2V0LWxvZ2dlci90aWNrZXQtbG9nZ2VyLmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFFLFlBQVksRUFBVSxNQUFNLEVBQUUsTUFBTSxlQUFlLENBQUM7QUFDeEUsT0FBTyxFQUFFLFlBQVksRUFBRSxNQUFNLGlCQUFpQixDQUFDO0FBQy9DLE9BQU8sRUFBRSxXQUFXLEVBQUUsTUFBTSxnQkFBZ0IsQ0FBQztBQUM3QyxPQUFPLEVBQUUsYUFBYSxFQUFFLE1BQU0sd0JBQXdCLENBQUM7QUFFdkQsT0FBTyxFQUFzQixjQUFjLEVBQUUsTUFBTSxpQ0FBaUMsQ0FBQzs7Ozs7O0FBaVRyRixNQUFNLE9BQU8scUJBQXFCO0lBdUJaO0lBdEJWLE1BQU0sR0FBRyxJQUFJLFlBQVksRUFBVSxDQUFDO0lBRTlDLE9BQU8sR0FBRyxLQUFLLENBQUM7SUFDaEIsVUFBVSxHQUFHLEtBQUssQ0FBQztJQUNuQixTQUFTLEdBQUcsRUFBRSxDQUFDO0lBQ2YsU0FBUyxHQUFHLEVBQUUsQ0FBQztJQUNmLFVBQVUsR0FBRyxFQUFFLENBQUM7SUFDaEIsUUFBUSxHQUFHLEVBQUUsQ0FBQztJQUVkLEtBQUssR0FBeUIsRUFBRSxDQUFDO0lBQ2pDLE9BQU8sR0FBeUIsRUFBRSxDQUFDO0lBQ25DLFdBQVcsR0FBeUIsRUFBRSxDQUFDO0lBQ3ZDLEtBQUssR0FBeUIsRUFBRSxDQUFDO0lBRWpDLElBQUksR0FBRyxFQUFFLENBQUM7SUFDVixVQUFVLEdBQUcsRUFBRSxDQUFDO0lBQ2hCLFVBQVUsR0FBRyxFQUFFLENBQUM7SUFDaEIsSUFBSSxHQUFHLEVBQUUsQ0FBQztJQUNWLFFBQVEsR0FBRyxFQUFFLENBQUM7SUFDZCxhQUFhLEdBQVcsRUFBRSxDQUFDO0lBQzNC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QUUsQ0FBQztRQUNyQixJQUFJLENBQUMsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUNmLElBQUksQ0FBQyxRQUFRLEdBQUcsRUFBRSxDQUFDO1FBQ25CLElBQUksQ0FBQyxhQUFhLEdBQUcsRUFBRSxDQUFDO1FBQ3hCLElBQUksQ0FBQyxhQUFhLEdBQUcsRUFBRSxDQUFDO1FBQ3hCLElBQUksQ0FBQyxTQUFTLEdBQUcsRUFBRSxDQUFDO0lBQ3RCLENBQUM7d0dBMUlVLHFCQUFxQjs0RkFBckIscUJBQXFCLDRHQTNTdEI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBd0dULDY5RUF6R1MsWUFBWSwrUEFBRSxXQUFXLHFtREFBRSxhQUFhOzs0RkE0U3ZDLHFCQUFxQjtrQkEvU2pDLFNBQVM7K0JBQ0UsbUJBQW1CLGNBQ2pCLElBQUksV0FDUCxDQUFDLFlBQVksRUFBRSxXQUFXLEVBQUUsYUFBYSxDQUFDLFlBQ3pDOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQXdHVDt3RkFvTVMsTUFBTTtzQkFBZixNQUFNIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBFdmVudEVtaXR0ZXIsIE9uSW5pdCwgT3V0cHV0IH0gZnJvbSAnQGFuZ3VsYXIvY29yZSc7XHJcbmltcG9ydCB7IENvbW1vbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2NvbW1vbic7XHJcbmltcG9ydCB7IEZvcm1zTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvZm9ybXMnO1xyXG5pbXBvcnQgeyBNYXRJY29uTW9kdWxlIH0gZnJvbSAnQGFuZ3VsYXIvbWF0ZXJpYWwvaWNvbic7XHJcbmltcG9ydCB7IFRpY2tldExvZ2dlclNlcnZpY2UgfSBmcm9tICcuLi8uLi9zZXJ2aWNlcy90aWNrZXQtbG9nZ2VyLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBUaWNrZXREb21haW5PcHRpb24sIGRldGFpbHNGb3JUeXBlIH0gZnJvbSAnLi4vLi4vdXRpbHMvdGlja2V0LWZvcm0tb3B0aW9ucyc7XHJcblxyXG5AQ29tcG9uZW50KHtcclxuICBzZWxlY3RvcjogJ2FwcC10aWNrZXQtbG9nZ2VyJyxcclxuICBzdGFuZGFsb25lOiB0cnVlLFxyXG4gIGltcG9ydHM6IFtDb21tb25Nb2R1bGUsIEZvcm1zTW9kdWxlLCBNYXRJY29uTW9kdWxlXSxcclxuICB0ZW1wbGF0ZTogYFxyXG4gICAgPGZvcm0gY2xhc3M9XCJ0aWNrZXQtbG9nXCIgKG5nU3VibWl0KT1cInN1Ym1pdCgpXCIgKm5nSWY9XCIhY3JlYXRlZFJlZlwiPlxyXG4gICAgICA8cCBjbGFzcz1cInRpY2tldC1sb2ctZXJyb3JcIiAqbmdJZj1cImxvYWRFcnJvclwiPnt7IGxvYWRFcnJvciB9fTwvcD5cclxuXHJcbiAgICAgIDxsYWJlbCBjbGFzcz1cInRpY2tldC1sb2ctbGFiZWxcIiBmb3I9XCJ0aWNrZXQtbG9nLXR5cGVcIj5cclxuICAgICAgICBUeXBlIDxzcGFuPio8L3NwYW4+XHJcbiAgICAgIDwvbGFiZWw+XHJcbiAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLXR5cGVcIiBuYW1lPVwidHlwZVwiIFsobmdNb2RlbCldPVwidHlwZVwiIChuZ01vZGVsQ2hhbmdlKT1cIm9uVHlwZUNoYW5nZSgpXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5TZWxlY3QgdHlwZS4uLjwvb3B0aW9uPlxyXG4gICAgICAgIDxvcHRpb24gKm5nRm9yPVwibGV0IGl0ZW0gb2YgdHlwZXNcIiBbdmFsdWVdPVwiaXRlbS5uYW1lXCI+e3sgaXRlbS5uYW1lIH19PC9vcHRpb24+XHJcbiAgICAgIDwvc2VsZWN0PlxyXG5cclxuICAgICAgPG5nLWNvbnRhaW5lciAqbmdJZj1cImRldGFpbE9wdGlvbnMubGVuZ3RoXCI+XHJcbiAgICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiIGZvcj1cInRpY2tldC1sb2ctZGV0YWlsXCI+XHJcbiAgICAgICAgICBEZXRhaWwgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgICA8L2xhYmVsPlxyXG4gICAgICAgIDxzZWxlY3QgaWQ9XCJ0aWNrZXQtbG9nLWRldGFpbFwiIG5hbWU9XCJ0eXBlX2RldGFpbFwiIFsobmdNb2RlbCldPVwidHlwZURldGFpbFwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5TZWxlY3QgZGV0YWlsLi4uPC9vcHRpb24+XHJcbiAgICAgICAgICA8b3B0aW9uICpuZ0Zvcj1cImxldCBpdGVtIG9mIGRldGFpbE9wdGlvbnNcIiBbdmFsdWVdPVwiaXRlbS5uYW1lXCI+e3sgaXRlbS5uYW1lIH19PC9vcHRpb24+XHJcbiAgICAgICAgPC9zZWxlY3Q+XHJcbiAgICAgIDwvbmctY29udGFpbmVyPlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiIGZvcj1cInRpY2tldC1sb2ctZGVwYXJ0bWVudFwiPlxyXG4gICAgICAgIERlcGFydG1lbnQgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgPC9sYWJlbD5cclxuICAgICAgPHNlbGVjdCBpZD1cInRpY2tldC1sb2ctZGVwYXJ0bWVudFwiIG5hbWU9XCJkZXBhcnRtZW50XCIgWyhuZ01vZGVsKV09XCJkZXBhcnRtZW50XCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5TZWxlY3QgZGVwYXJ0bWVudC4uLjwvb3B0aW9uPlxyXG4gICAgICAgIDxvcHRpb24gKm5nRm9yPVwibGV0IGl0ZW0gb2YgZGVwYXJ0bWVudHNcIiBbdmFsdWVdPVwiaXRlbS5uYW1lXCI+e3sgaXRlbS5uYW1lIH19PC9vcHRpb24+XHJcbiAgICAgIDwvc2VsZWN0PlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiIGZvcj1cInRpY2tldC1sb2ctdG9vbFwiPlxyXG4gICAgICAgIFRvb2wgPHNwYW4+Kjwvc3Bhbj5cclxuICAgICAgPC9sYWJlbD5cclxuICAgICAgPHNlbGVjdCBpZD1cInRpY2tldC1sb2ctdG9vbFwiIG5hbWU9XCJ0b29sXCIgWyhuZ01vZGVsKV09XCJ0b29sXCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5TZWxlY3QgdG9vbC4uLjwvb3B0aW9uPlxyXG4gICAgICAgIDxvcHRpb24gKm5nRm9yPVwibGV0IGl0ZW0gb2YgdG9vbHNcIiBbdmFsdWVdPVwiaXRlbS5uYW1lXCI+e3sgdG9vbExhYmVsKGl0ZW0ubmFtZSkgfX08L29wdGlvbj5cclxuICAgICAgPC9zZWxlY3Q+XHJcbiAgICAgIDxwIGNsYXNzPVwidGlja2V0LWxvZy1oaW50XCIgKm5nSWY9XCIhbG9hZGluZyAmJiAhdG9vbHMubGVuZ3RoICYmICFsb2FkRXJyb3JcIj5cclxuICAgICAgICBObyB0b29scyBhcmUgbGlua2VkIHRvIHlvdXIgYWNjb3VudC5cclxuICAgICAgPC9wPlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiIGZvcj1cInRpY2tldC1sb2ctcmVwb3J0ZXJcIj5cclxuICAgICAgICBSZXBvcnRlZCBieSA8c3Bhbj4qPC9zcGFuPlxyXG4gICAgICA8L2xhYmVsPlxyXG4gICAgICA8aW5wdXQgaWQ9XCJ0aWNrZXQtbG9nLXJlcG9ydGVyXCIgdHlwZT1cInRleHRcIiBbdmFsdWVdPVwicmVwb3J0ZXJcIiByZWFkb25seSAvPlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiIGZvcj1cInRpY2tldC1sb2ctY29tbWVudHNcIj5Db21tZW50czwvbGFiZWw+XHJcbiAgICAgIDx0ZXh0YXJlYVxyXG4gICAgICAgIGlkPVwidGlja2V0LWxvZy1jb21tZW50c1wiXHJcbiAgICAgICAgbmFtZT1cImNvbW1lbnRzXCJcclxuICAgICAgICByb3dzPVwiNFwiXHJcbiAgICAgICAgWyhuZ01vZGVsKV09XCJjb21tZW50c1wiXHJcbiAgICAgICAgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiXHJcbiAgICAgICAgcGxhY2Vob2xkZXI9XCJEZXNjcmliZSB0aGUgaXNzdWUsIHN0ZXBzIHRvIHJlcHJvZHVjZSwgZXhwZWN0ZWQgdnMgYWN0dWFsIGJlaGF2aW91ci4uLlwiXHJcbiAgICAgID48L3RleHRhcmVhPlxyXG5cclxuICAgICAgPGxhYmVsIGNsYXNzPVwidGlja2V0LWxvZy1sYWJlbFwiPlN1YnRhc2tzPC9sYWJlbD5cclxuICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFza3NcIj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy1zdWJ0YXNrXCIgKm5nRm9yPVwibGV0IGRyYWZ0IG9mIHN1YnRhc2tEcmFmdHM7IGxldCBpID0gaW5kZXhcIj5cclxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LWxvZy1zdWJ0YXNrLW51bVwiPnt7IGkgKyAxIH19Ljwvc3Bhbj5cclxuICAgICAgICAgIDxpbnB1dFxyXG4gICAgICAgICAgICB0eXBlPVwidGV4dFwiXHJcbiAgICAgICAgICAgIFsobmdNb2RlbCldPVwiZHJhZnQudGl0bGVcIlxyXG4gICAgICAgICAgICBbbmFtZV09XCInc3VidGFzay0nICsgaVwiXHJcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiU3VidGFzaywgZS5nLiBBUEkgZW5kcG9pbnQgZm9yIGV4cG9ydHNcIlxyXG4gICAgICAgICAgICBtYXhsZW5ndGg9XCIzMDBcIlxyXG4gICAgICAgICAgICBbZGlzYWJsZWRdPVwic3VibWl0dGluZyB8fCBsb2FkaW5nXCJcclxuICAgICAgICAgIC8+XHJcbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInRpY2tldC1sb2ctc3VidGFzay1yZW1vdmVcIiAoY2xpY2spPVwicmVtb3ZlU3VidGFzayhpKVwiIHRpdGxlPVwiUmVtb3ZlIHN1YnRhc2tcIiBbZGlzYWJsZWRdPVwic3VibWl0dGluZ1wiPlxyXG4gICAgICAgICAgICA8bWF0LWljb24+Y2xvc2U8L21hdC1pY29uPlxyXG4gICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0aWNrZXQtbG9nLXN1YnRhc2stYWRkXCIgKGNsaWNrKT1cImFkZFN1YnRhc2soKVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIj5cclxuICAgICAgICAgIDxtYXQtaWNvbj5hZGQ8L21hdC1pY29uPlxyXG4gICAgICAgICAgQWRkIHN1YnRhc2tcclxuICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8cCBjbGFzcz1cInRpY2tldC1sb2ctaGludFwiICpuZ0lmPVwic3VidGFza0RyYWZ0cy5sZW5ndGhcIj5cclxuICAgICAgICAgIFN1YnRhc2tzIGFyZSB0cmFja2VkIG9uIHRoZSB0aWNrZXQgYW5kIG11c3QgYWxsIGJlIHRpY2tlZCBvZmYgYmVmb3JlIHRoZSB0aWNrZXQgY2FuIGNsb3NlLlxyXG4gICAgICAgIDwvcD5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8bGFiZWwgY2xhc3M9XCJ0aWNrZXQtbG9nLWxhYmVsXCI+QXR0YWNobWVudHM8L2xhYmVsPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWRcIiAoY2xpY2spPVwiZmlsZUlucHV0LmNsaWNrKClcIj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy11cGxvYWQtaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPuKGkTwvZGl2PlxyXG4gICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtbG9nLXVwbG9hZC10ZXh0XCI+Q2xpY2sgdG8gdXBsb2FkIGZpbGVzIG9yIHNjcmVlbnNob3RzPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctZmlsZXNcIiAqbmdJZj1cInNlbGVjdGVkRmlsZXMubGVuZ3RoXCI+XHJcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWxvZy1maWxlXCIgKm5nRm9yPVwibGV0IGZpbGUgb2Ygc2VsZWN0ZWRGaWxlc1wiPnt7IGZpbGUubmFtZSB9fTwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuICAgICAgPGlucHV0ICNmaWxlSW5wdXQgdHlwZT1cImZpbGVcIiBtdWx0aXBsZSBoaWRkZW4gKGNoYW5nZSk9XCJvbkZpbGVTZWxlY3QoJGV2ZW50KVwiIFtkaXNhYmxlZF09XCJzdWJtaXR0aW5nIHx8IGxvYWRpbmdcIiAvPlxyXG5cclxuICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbG9nLWVycm9yXCIgKm5nSWY9XCJmb3JtRXJyb3JcIj57eyBmb3JtRXJyb3IgfX08L3A+XHJcblxyXG4gICAgICA8YnV0dG9uIHR5cGU9XCJzdWJtaXRcIiBjbGFzcz1cInRpY2tldC1sb2ctc3VibWl0XCIgW2Rpc2FibGVkXT1cInN1Ym1pdHRpbmcgfHwgbG9hZGluZ1wiPlxyXG4gICAgICAgIDxtYXQtaWNvbj5hZGQ8L21hdC1pY29uPlxyXG4gICAgICAgIHt7IHN1Ym1pdHRpbmcgPyAnTG9nZ2luZy4uLicgOiAnTG9nIHRpY2tldCcgfX1cclxuICAgICAgPC9idXR0b24+XHJcbiAgICA8L2Zvcm0+XHJcblxyXG4gICAgPGRpdiBjbGFzcz1cInRpY2tldC1sb2ctZG9uZVwiICpuZ0lmPVwiY3JlYXRlZFJlZlwiPlxyXG4gICAgICA8bWF0LWljb24+Y29uZmlybWF0aW9uX251bWJlcjwvbWF0LWljb24+XHJcbiAgICAgIDxwPlRpY2tldCA8c3Ryb25nPnt7IGNyZWF0ZWRSZWYgfX08L3N0cm9uZz4gd2FzIGxvZ2dlZC48L3A+XHJcbiAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWxvZy1zdWJtaXRcIiAoY2xpY2spPVwibG9nQW5vdGhlcigpXCI+TG9nIGFub3RoZXI8L2J1dHRvbj5cclxuICAgIDwvZGl2PlxyXG4gIGAsXHJcbiAgc3R5bGVzOiBbYFxyXG4gICAgLnRpY2tldC1sb2csXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgbWFyZ2luOiA4cHggMTJweCAxMnB4O1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBmbGV4LWRpcmVjdGlvbjogY29sdW1uO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1sYWJlbCB7XHJcbiAgICAgIG1hcmdpbi10b3A6IDZweDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjgpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWxhYmVsIHNwYW4ge1xyXG4gICAgICBjb2xvcjogI2Y4NzE3MTtcclxuICAgIH1cclxuXHJcbiAgICBzZWxlY3QsXHJcbiAgICB0ZXh0YXJlYSxcclxuICAgIGlucHV0IHtcclxuICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xOCk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wNik7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDhweCAxMHB4O1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIGZvbnQtZmFtaWx5OiBpbmhlcml0O1xyXG4gICAgfVxyXG5cclxuICAgIHNlbGVjdCBvcHRpb24ge1xyXG4gICAgICBjb2xvcjogIzBmMTcyYTtcclxuICAgICAgYmFja2dyb3VuZC1jb2xvcjogI2ZmZmZmZjtcclxuICAgIH1cclxuXHJcbiAgICB0ZXh0YXJlYSB7XHJcbiAgICAgIHJlc2l6ZTogdmVydGljYWw7XHJcbiAgICAgIG1pbi1oZWlnaHQ6IDcycHg7XHJcbiAgICB9XHJcblxyXG4gICAgaW5wdXRbcmVhZG9ubHldIHtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC43KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1oaW50LFxyXG4gICAgLnRpY2tldC1sb2ctZXJyb3Ige1xyXG4gICAgICBtYXJnaW46IDA7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC42NSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZXJyb3Ige1xyXG4gICAgICBjb2xvcjogI2ZjYTVhNTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy11cGxvYWQge1xyXG4gICAgICBib3JkZXI6IDJweCBkYXNoZWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjE1KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgcGFkZGluZzogMTZweDtcclxuICAgICAgdGV4dC1hbGlnbjogY2VudGVyO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMCwgMCwgMCwgMC4xNSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkLWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDI0cHg7XHJcbiAgICAgIGxpbmUtaGVpZ2h0OiAxO1xyXG4gICAgICBtYXJnaW4tYm90dG9tOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctdXBsb2FkLXRleHQge1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNTUpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWZpbGVzIHtcclxuICAgICAgbWFyZ2luLXRvcDogMTBweDtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctZmlsZSB7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMzcsIDk5LCAyMzUsIDAuMTIpO1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDM3LCA5OSwgMjM1LCAwLjI1KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogNnB4O1xyXG4gICAgICBwYWRkaW5nOiA2cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMXB4O1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjgpO1xyXG4gICAgICB0ZXh0LWFsaWduOiBsZWZ0O1xyXG4gICAgICB3b3JkLWJyZWFrOiBicmVhay13b3JkO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2tzIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzayB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stbnVtIHtcclxuICAgICAgZmxleDogMCAwIGF1dG87XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC42NSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzayBpbnB1dCB7XHJcbiAgICAgIGZsZXg6IDE7XHJcbiAgICAgIG1pbi13aWR0aDogMDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1zdWJ0YXNrLXJlbW92ZSxcclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stYWRkIHtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjE4KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA2KTtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC45KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1yZW1vdmUge1xyXG4gICAgICBwYWRkaW5nOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1hZGQge1xyXG4gICAgICBhbGlnbi1zZWxmOiBmbGV4LXN0YXJ0O1xyXG4gICAgICBwYWRkaW5nOiA2cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLXN1YnRhc2stcmVtb3ZlIG1hdC1pY29uLFxyXG4gICAgLnRpY2tldC1sb2ctc3VidGFzay1hZGQgbWF0LWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDE0cHg7XHJcbiAgICAgIHdpZHRoOiAxNHB4O1xyXG4gICAgICBoZWlnaHQ6IDE0cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0IHtcclxuICAgICAgbWFyZ2luLXRvcDogOHB4O1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGdhcDogNHB4O1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDEyNywgMTgwLCAyNTUsIDAuNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuNDUpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTBweDtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBmb250LXdlaWdodDogNzAwO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0OmRpc2FibGVkIHtcclxuICAgICAgb3BhY2l0eTogMC42O1xyXG4gICAgICBjdXJzb3I6IGRlZmF1bHQ7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1sb2ctc3VibWl0IG1hdC1pY29uLFxyXG4gICAgLnRpY2tldC1sb2ctZG9uZSBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTZweDtcclxuICAgICAgd2lkdGg6IDE2cHg7XHJcbiAgICAgIGhlaWdodDogMTZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWxvZy1kb25lIHtcclxuICAgICAgYWxpZ24taXRlbXM6IGZsZXgtc3RhcnQ7XHJcbiAgICAgIHBhZGRpbmc6IDEycHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMTI3LCAxODAsIDI1NSwgMC4zNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMTgpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgZm9udC1zaXplOiAxM3B4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbG9nLWRvbmUgcCB7XHJcbiAgICAgIG1hcmdpbjogMDtcclxuICAgIH1cclxuICBgXSxcclxufSlcclxuZXhwb3J0IGNsYXNzIFRpY2tldExvZ2dlckNvbXBvbmVudCBpbXBsZW1lbnRzIE9uSW5pdCB7XHJcbiAgQE91dHB1dCgpIGxvZ2dlZCA9IG5ldyBFdmVudEVtaXR0ZXI8c3RyaW5nPigpO1xyXG5cclxuICBsb2FkaW5nID0gZmFsc2U7XHJcbiAgc3VibWl0dGluZyA9IGZhbHNlO1xyXG4gIGxvYWRFcnJvciA9ICcnO1xyXG4gIGZvcm1FcnJvciA9ICcnO1xyXG4gIGNyZWF0ZWRSZWYgPSAnJztcclxuICByZXBvcnRlciA9ICcnO1xyXG5cclxuICB0eXBlczogVGlja2V0RG9tYWluT3B0aW9uW10gPSBbXTtcclxuICBkZXRhaWxzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG4gIGRlcGFydG1lbnRzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG4gIHRvb2xzOiBUaWNrZXREb21haW5PcHRpb25bXSA9IFtdO1xyXG5cclxuICB0eXBlID0gJyc7XHJcbiAgdHlwZURldGFpbCA9ICcnO1xyXG4gIGRlcGFydG1lbnQgPSAnJztcclxuICB0b29sID0gJyc7XHJcbiAgY29tbWVudHMgPSAnJztcclxuICBzZWxlY3RlZEZpbGVzOiBGaWxlW10gPSBbXTtcclxuICBzdWJ0YXNrRHJhZnRzOiBBcnJheTx7IHRpdGxlOiBzdHJpbmc7IHByaW9yaXR5OiAnTG93JyB8ICdNZWQnIHwgJ0hpZ2gnIH0+ID0gW107XHJcblxyXG4gIGNvbnN0cnVjdG9yKHByaXZhdGUgbG9nZ2VyOiBUaWNrZXRMb2dnZXJTZXJ2aWNlKSB7fVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIHRoaXMucmVwb3J0ZXIgPSB0aGlzLmxvZ2dlci5yZXBvcnRlckVtYWlsKCk7XHJcbiAgICB0aGlzLmxvYWRpbmcgPSB0cnVlO1xyXG4gICAgdGhpcy5sb2dnZXIubG9hZEZvcm1PcHRpb25zKCkuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKG9wdGlvbnMpID0+IHtcclxuICAgICAgICB0aGlzLnR5cGVzID0gb3B0aW9ucy50eXBlcztcclxuICAgICAgICB0aGlzLmRldGFpbHMgPSBvcHRpb25zLmRldGFpbHM7XHJcbiAgICAgICAgdGhpcy5kZXBhcnRtZW50cyA9IG9wdGlvbnMuZGVwYXJ0bWVudHM7XHJcbiAgICAgICAgdGhpcy50b29scyA9IG9wdGlvbnMudG9vbHM7XHJcbiAgICAgICAgdGhpcy5sb2FkaW5nID0gZmFsc2U7XHJcbiAgICAgIH0sXHJcbiAgICAgIGVycm9yOiAoZXJyb3IpID0+IHtcclxuICAgICAgICB0aGlzLmxvYWRpbmcgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLmxvYWRFcnJvciA9IHRoaXMubG9nZ2VyLmZhaWx1cmVNZXNzYWdlKGVycm9yKTtcclxuICAgICAgfSxcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGRldGFpbE9wdGlvbnMoKTogVGlja2V0RG9tYWluT3B0aW9uW10ge1xyXG4gICAgcmV0dXJuIGRldGFpbHNGb3JUeXBlKHRoaXMudHlwZSwgdGhpcy5kZXRhaWxzKTtcclxuICB9XHJcblxyXG4gIHRvb2xMYWJlbChuYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgcmV0dXJuIG5hbWUucmVwbGFjZSgvXy9nLCAnICcpO1xyXG4gIH1cclxuXHJcbiAgb25UeXBlQ2hhbmdlKCk6IHZvaWQge1xyXG4gICAgdGhpcy50eXBlRGV0YWlsID0gJyc7XHJcbiAgfVxyXG5cclxuICBvbkZpbGVTZWxlY3QoZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBjb25zdCBpbnB1dCA9IGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50O1xyXG4gICAgaWYgKGlucHV0LmZpbGVzICYmIGlucHV0LmZpbGVzLmxlbmd0aCA+IDApIHtcclxuICAgICAgdGhpcy5zZWxlY3RlZEZpbGVzID0gQXJyYXkuZnJvbShpbnB1dC5maWxlcyk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBhZGRTdWJ0YXNrKCk6IHZvaWQge1xyXG4gICAgdGhpcy5zdWJ0YXNrRHJhZnRzLnB1c2goeyB0aXRsZTogJycsIHByaW9yaXR5OiAnTWVkJyB9KTtcclxuICB9XHJcblxyXG4gIHJlbW92ZVN1YnRhc2soaW5kZXg6IG51bWJlcik6IHZvaWQge1xyXG4gICAgdGhpcy5zdWJ0YXNrRHJhZnRzLnNwbGljZShpbmRleCwgMSk7XHJcbiAgfVxyXG5cclxuICBzdWJtaXQoKTogdm9pZCB7XHJcbiAgICB0aGlzLmZvcm1FcnJvciA9ICcnO1xyXG4gICAgaWYgKCF0aGlzLnR5cGUpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnU2VsZWN0IGEgdGlja2V0IHR5cGUuJztcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgaWYgKHRoaXMuZGV0YWlsT3B0aW9ucy5sZW5ndGggJiYgIXRoaXMudHlwZURldGFpbCkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdTZWxlY3QgYSB0eXBlIGRldGFpbC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBpZiAoIXRoaXMuZGVwYXJ0bWVudCkge1xyXG4gICAgICB0aGlzLmZvcm1FcnJvciA9ICdTZWxlY3QgYSBkZXBhcnRtZW50Lic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICghdGhpcy50b29sKSB7XHJcbiAgICAgIHRoaXMuZm9ybUVycm9yID0gdGhpcy50b29scy5sZW5ndGggPyAnU2VsZWN0IGEgdG9vbC4nIDogJ05vIHRvb2xzIGFyZSBsaW5rZWQgdG8geW91ciBhY2NvdW50Lic7XHJcbiAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGlmICghdGhpcy5jb21tZW50cy50cmltKCkpIHtcclxuICAgICAgdGhpcy5mb3JtRXJyb3IgPSAnQWRkIGEgY29tbWVudC4nO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcblxyXG4gICAgdGhpcy5zdWJtaXR0aW5nID0gdHJ1ZTtcclxuICAgIGNvbnN0IGZpbGVzID0gWy4uLnRoaXMuc2VsZWN0ZWRGaWxlc107XHJcbiAgICB0aGlzLmxvZ2dlci51cGxvYWRGaWxlcyhmaWxlcykuc3Vic2NyaWJlKHtcclxuICAgICAgbmV4dDogKHVwbG9hZGVkKSA9PiB7XHJcbiAgICAgICAgdGhpcy5sb2dnZXIuY3JlYXRlVGlja2V0KHtcclxuICAgICAgICAgIHR5cGU6IHRoaXMudHlwZSxcclxuICAgICAgICAgIHR5cGVfZGV0YWlsOiB0aGlzLnR5cGVEZXRhaWwgfHwgdGhpcy50eXBlLFxyXG4gICAgICAgICAgZGVwYXJ0bWVudDogdGhpcy5kZXBhcnRtZW50LFxyXG4gICAgICAgICAgcGxhdGZvcm06IHRoaXMudG9vbCxcclxuICAgICAgICAgIGNvbW1lbnRzOiB0aGlzLmNvbW1lbnRzLnRyaW0oKSxcclxuICAgICAgICAgIHVzZXJfcmVxdWVzdGVkOiB0aGlzLnJlcG9ydGVyIHx8ICdVbmtub3duJyxcclxuICAgICAgICAgIGF0dGFjaG1lbnRfaWRzOiB1cGxvYWRlZC5tYXAoKGZpbGUpID0+IGZpbGUuZmlsZV9pZCksXHJcbiAgICAgICAgICBmaWxlbmFtZXM6IHVwbG9hZGVkLm1hcCgoZmlsZSkgPT4gZmlsZS5maWxlbmFtZSksXHJcbiAgICAgICAgICBzdWJ0YXNrczogdGhpcy5zdWJ0YXNrRHJhZnRzXHJcbiAgICAgICAgICAgIC5tYXAoKGRyYWZ0KSA9PiAoeyB0aXRsZTogZHJhZnQudGl0bGUudHJpbSgpLCBwcmlvcml0eTogZHJhZnQucHJpb3JpdHkgfSkpXHJcbiAgICAgICAgICAgIC5maWx0ZXIoKGRyYWZ0KSA9PiAhIWRyYWZ0LnRpdGxlKSxcclxuICAgICAgICB9KS5zdWJzY3JpYmUoe1xyXG4gICAgICAgICAgbmV4dDogKHJlc3VsdCkgPT4ge1xyXG4gICAgICAgICAgICB0aGlzLnN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICAgICAgICAgICAgdGhpcy5jcmVhdGVkUmVmID0gcmVzdWx0Py50aWNrZXRfcmVmIHx8ICcnO1xyXG4gICAgICAgICAgICB0aGlzLmxvZ2dlZC5lbWl0KHRoaXMuY3JlYXRlZFJlZik7XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAgZXJyb3I6IChlcnJvcikgPT4ge1xyXG4gICAgICAgICAgICB0aGlzLnN1Ym1pdHRpbmcgPSBmYWxzZTtcclxuICAgICAgICAgICAgdGhpcy5mb3JtRXJyb3IgPSB0aGlzLmxvZ2dlci5mYWlsdXJlTWVzc2FnZShlcnJvcik7XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgIH0pO1xyXG4gICAgICB9LFxyXG4gICAgICBlcnJvcjogKGVycm9yKSA9PiB7XHJcbiAgICAgICAgdGhpcy5zdWJtaXR0aW5nID0gZmFsc2U7XHJcbiAgICAgICAgdGhpcy5mb3JtRXJyb3IgPSB0aGlzLmxvZ2dlci5mYWlsdXJlTWVzc2FnZShlcnJvcik7XHJcbiAgICAgIH0sXHJcbiAgICB9KTtcclxuICB9XHJcblxyXG4gIGxvZ0Fub3RoZXIoKTogdm9pZCB7XHJcbiAgICB0aGlzLmNyZWF0ZWRSZWYgPSAnJztcclxuICAgIHRoaXMudHlwZSA9ICcnO1xyXG4gICAgdGhpcy50eXBlRGV0YWlsID0gJyc7XHJcbiAgICB0aGlzLmRlcGFydG1lbnQgPSAnJztcclxuICAgIHRoaXMudG9vbCA9ICcnO1xyXG4gICAgdGhpcy5jb21tZW50cyA9ICcnO1xyXG4gICAgdGhpcy5zZWxlY3RlZEZpbGVzID0gW107XHJcbiAgICB0aGlzLnN1YnRhc2tEcmFmdHMgPSBbXTtcclxuICAgIHRoaXMuZm9ybUVycm9yID0gJyc7XHJcbiAgfVxyXG59XHJcbiJdfQ==