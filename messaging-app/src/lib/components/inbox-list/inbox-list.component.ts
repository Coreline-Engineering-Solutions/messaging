import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { MessagingStoreService } from '../../services/messaging-store.service';
import { TicketNotificationService } from '../../services/ticket-notification.service';
import { InboxItem, isProjectContainer, isProjectConversation, isProjectSubgroup } from '../../models/messaging.models';
import { TicketNotificationItem } from '../../models/ticket-notification.model';
import { TicketLoggerComponent } from '../ticket-logger/ticket-logger.component';

type InboxTab = 'all' | 'direct' | 'groups' | 'projects' | 'tickets' | 'settings';
type TicketSection = 'available' | 'log';

@Component({
  selector: 'app-inbox-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatRippleModule, MatTooltipModule, TicketLoggerComponent],
  template: `
    <div class="inbox-container">
      <div *ngIf="activeTab !== 'settings' && activeTab !== 'tickets'" class="search-bar">
        <mat-icon class="search-icon">search</mat-icon>
        <input
          type="text"
          [(ngModel)]="searchQuery"
          placeholder="Search conversations..."
          class="search-input"
        />
      </div>

      <div class="conversation-list">
        <ng-container *ngIf="activeTab === 'tickets'">
          <div class="ticket-section-tabs" role="tablist" aria-label="Ticket views">
            <button
              type="button"
              class="ticket-section-tab"
              [class.active]="ticketSection === 'available'"
              (click)="showAvailableTickets()"
            >
              <mat-icon>confirmation_number</mat-icon>
              My Tickets
            </button>
            <button
              type="button"
              class="ticket-section-tab"
              [class.active]="ticketSection === 'log'"
              (click)="ticketSection = 'log'"
            >
              <mat-icon>add</mat-icon>
              Log a ticket
            </button>
          </div>

          <app-ticket-logger *ngIf="ticketSection === 'log'" (logged)="onTicketLogged()"></app-ticket-logger>

          <ng-container *ngIf="ticketSection === 'available'">
          <div class="ticket-filters">
            <div class="ticket-search">
              <mat-icon>search</mat-icon>
              <input
                type="text"
                [(ngModel)]="ticketSearch"
                placeholder="Search ticket number..."
              />
            </div>
            <div class="ticket-filter-row">
              <select [(ngModel)]="ticketStatusFilter" aria-label="Filter by status">
                <option value="">All statuses</option>
                <option *ngFor="let status of ticketStatusOptions" [value]="status">{{ status }}</option>
              </select>
              <select [(ngModel)]="ticketPriorityFilter" aria-label="Filter by priority">
                <option value="">All priorities</option>
                <option *ngFor="let priority of ticketPriorityOptions" [value]="priority">{{ priority }}</option>
              </select>
              <select [(ngModel)]="ticketDateSort" aria-label="Sort by date requested">
                <option value="newest">Newest requested</option>
                <option value="oldest">Oldest requested</option>
              </select>
            </div>
          </div>
          <div
            *ngFor="let ticket of orderedTickets"
            class="ticket-item"
            [class.unseen]="!ticket.is_seen"
          >
            <div class="ticket-item-header">
              <span class="ticket-ref">{{ ticketLabel(ticket) }}</span>
              <span class="ticket-new" *ngIf="!ticket.is_seen">New</span>
              <span class="ticket-status" [attr.data-status]="ticket.ticket_status">{{ ticket.ticket_status }}</span>
            </div>
            <div class="ticket-role-row">
              <span class="ticket-role" *ngIf="ticket.is_assigned" data-role="assigned">Assigned to you</span>
              <span class="ticket-role" *ngIf="ticket.is_submitted" data-role="submitted">You submitted</span>
              <span class="ticket-priority" *ngIf="ticket.priority_level">{{ ticket.priority_level }}</span>
            </div>
            <div class="ticket-item-body">
              <p class="ticket-type">{{ ticket.type }}<ng-container *ngIf="ticket.type_detail"> — {{ ticket.type_detail }}</ng-container></p>
              <p class="ticket-meta" *ngIf="ticket.user_requested">Requested by {{ ticket.user_requested }}</p>
              <p class="ticket-meta" *ngIf="ticket.created_at">{{ formatTicketDate(ticket.created_at) }}</p>
            </div>
            <div class="ticket-item-actions">
              <button type="button" class="ticket-action-btn ticket-action-btn--primary" (click)="openTicket(ticket, $event)">
                <mat-icon>forum</mat-icon>
                Open in chat
              </button>
              <button
                type="button"
                class="ticket-action-btn"
                *ngIf="!ticket.is_seen"
                (click)="markTicketRead(ticket)"
              >
                <mat-icon>done</mat-icon>
                Mark as read
              </button>
            </div>
            <span class="ticket-unseen-dot" *ngIf="!ticket.is_seen"></span>
          </div>
          </ng-container>
        </ng-container>

        <ng-container *ngIf="activeTab === 'projects' && projectGroupsEnabled">
          <div *ngFor="let project of projectContainers" class="project-container">
            <div class="project-header" (click)="toggleProject(project)">
              <div class="avatar project-avatar">
                <mat-icon>workspaces</mat-icon>
              </div>
              <div class="conversation-info">
                <div class="info-top">
                  <span class="conv-name">{{ project.name || 'Project Group' }}</span>
                  <button
                    type="button"
                    class="subgroup-create"
                    (click)="createSubgroup(project, $event)"
                    matTooltip="Create subgroup"
                    matTooltipPosition="above"
                  >
                    <mat-icon>add</mat-icon>
                  </button>
                </div>
                <div class="info-bottom">
                  <span class="conv-preview">{{ projectSubgroups(project).length }} subgroup{{ projectSubgroups(project).length === 1 ? '' : 's' }}</span>
                  <mat-icon class="expand-icon">{{ isProjectExpanded(project) ? 'expand_less' : 'expand_more' }}</mat-icon>
                </div>
              </div>
            </div>

            <div *ngIf="isProjectExpanded(project)" class="subgroup-list">
              <div
                *ngFor="let item of projectSubgroups(project)"
                class="conversation-item subgroup-item"
                matRipple
                [class.has-unread]="item.unread_count > 0"
                (click)="openConversation(item)"
                (contextmenu)="onContextMenu($event, item)"
              >
                <div class="avatar subgroup-avatar">
                  <mat-icon>forum</mat-icon>
                </div>
                <div class="conversation-info">
                  <div class="info-top">
                    <span class="conv-name">{{ item.name || 'Subgroup' }}</span>
                    <span class="conv-time">{{ formatTime(item.last_message_at) }}</span>
                  </div>
                  <div class="info-bottom">
                    <span class="conv-preview">{{ item.subgroup_subject || item.last_message_preview || 'No messages yet' }}</span>
                    <span *ngIf="item.unread_count > 0" class="unread-badge">
                      {{ item.unread_count > 99 ? '99+' : item.unread_count }}
                    </span>
                  </div>
                </div>
              </div>
              <div *ngIf="projectSubgroups(project).length === 0" class="empty-subgroups">
                No subgroups yet
              </div>
            </div>
          </div>
        </ng-container>

        <ng-container *ngIf="activeTab !== 'tickets' && activeTab !== 'settings' && !(activeTab === 'projects' && projectGroupsEnabled)">
          <div
            *ngFor="let item of filteredInbox"
            class="conversation-item"
            matRipple
            [class.has-unread]="item.unread_count > 0"
            (click)="openConversation(item)"
            (contextmenu)="onContextMenu($event, item)"
          >
            <div
              class="avatar"
              [class.group-avatar]="item.is_group && !isProject(item)"
              [class.project-avatar]="isProject(item)"
            >
              <mat-icon>{{ isProject(item) ? 'forum' : item.is_group ? 'group' : 'person' }}</mat-icon>
            </div>
            <div class="conversation-info">
              <div class="info-top">
                <span class="conv-name">{{ item.name || 'Direct Message' }}</span>
                <span class="conv-time">{{ formatTime(item.last_message_at) }}</span>
              </div>
              <div class="info-bottom">
                <span class="conv-preview">{{ item.subgroup_subject || item.last_message_preview || 'No messages yet' }}</span>
                <span
                  *ngIf="item.has_mention"
                  class="mention-badge"
                  matTooltip="You were mentioned"
                  matTooltipPosition="above"
                >&#64;</span>
                <span *ngIf="item.unread_count > 0" class="unread-badge">
                  {{ item.unread_count > 99 ? '99+' : item.unread_count }}
                </span>
              </div>
            </div>
          </div>
        </ng-container>

        <div *ngIf="showEmptyState" class="empty-state">
          <mat-icon>{{ emptyStateIcon }}</mat-icon>
          <p>{{ emptyStateText }}</p>
          <button *ngIf="!searchQuery && activeTab !== 'groups' && activeTab !== 'projects' && activeTab !== 'tickets'" mat-stroked-button color="primary" (click)="onNewConversation()">
            Start a conversation
          </button>
          <button *ngIf="!searchQuery && activeTab === 'groups'" mat-stroked-button color="primary" (click)="onCreateGroup()">
            Create a group
          </button>
        </div>

        <div *ngIf="activeTab === 'settings'" class="settings-panel">
          <div class="settings-card">
            <div class="settings-header">
              <div class="settings-icon">
                <mat-icon>{{ notificationsMuted || notificationVolume <= 0 ? 'volume_off' : 'volume_up' }}</mat-icon>
              </div>
              <div>
                <h4>Notification Sound</h4>
                <p>Control message alerts for this browser.</p>
              </div>
            </div>

            <button
              type="button"
              mat-stroked-button
              class="settings-toggle"
              (click)="toggleNotificationsMuted()"
            >
              <mat-icon>{{ notificationsMuted ? 'volume_up' : 'volume_off' }}</mat-icon>
              {{ notificationsMuted ? 'Unmute notifications' : 'Mute notifications' }}
            </button>

            <label class="volume-label" for="messaging-volume-slider">
              Volume
              <span>{{ (notificationVolume * 100) | number:'1.0-0' }}%</span>
            </label>
            <input
              id="messaging-volume-slider"
              type="range"
              min="0"
              max="1"
              step="0.05"
              class="settings-volume"
              [(ngModel)]="notificationVolume"
              (ngModelChange)="onNotificationVolumeChange($event)"
              (change)="previewNotificationSound()"
            />
          </div>

          <div class="settings-card">
            <div class="settings-header">
              <div class="settings-icon display-icon">
                <mat-icon>text_fields</mat-icon>
              </div>
              <div>
                <h4>Display Size</h4>
                <p>Adjust message text and programming block sizes.</p>
              </div>
            </div>

            <label class="volume-label" for="messaging-message-size-slider">
              Message size
              <span>{{ (messageTextScale * 100) | number:'1.0-0' }}%</span>
            </label>
            <input
              id="messaging-message-size-slider"
              type="range"
              min="0.8"
              max="1.5"
              step="0.05"
              class="settings-volume"
              [(ngModel)]="messageTextScale"
              (ngModelChange)="onMessageTextScaleChange($event)"
            />
            <div class="settings-preview message-preview" [style.font-size.px]="13 * messageTextScale">
              This is how normal message text will appear in chat.
            </div>

            <label class="volume-label" for="messaging-code-size-slider">
              Programming size
              <span>{{ (codeTextScale * 100) | number:'1.0-0' }}%</span>
            </label>
            <input
              id="messaging-code-size-slider"
              type="range"
              min="0.8"
              max="1.5"
              step="0.05"
              class="settings-volume"
              [(ngModel)]="codeTextScale"
              (ngModelChange)="onCodeTextScaleChange($event)"
            />
            <pre class="settings-preview code-preview" [style.font-size.px]="12 * codeTextScale"><code>SELECT ticket_ref, status
FROM logging.ticket
WHERE status = 'Open';</code></pre>
          </div>
        </div>
      </div>

      <div class="inbox-tabs" role="tablist" aria-label="Conversation filters" [style.--tab-count]="visibleTabCount">
        <button
          type="button"
          class="inbox-tab"
          [class.active]="activeTab === 'all'"
          (click)="setActiveTab('all')"
          matTooltip="All"
          matTooltipPosition="above"
        >
          <mat-icon>forum</mat-icon>
          <span *ngIf="messageUnreadCount > 0" class="tab-badge">{{ messageUnreadCount > 9 ? '9+' : messageUnreadCount }}</span>
        </button>
        <button
          type="button"
          class="inbox-tab"
          [class.active]="activeTab === 'direct'"
          (click)="setActiveTab('direct')"
          matTooltip="Chats"
          matTooltipPosition="above"
        >
          <mat-icon>chat</mat-icon>
        </button>
        <button
          type="button"
          class="inbox-tab"
          [class.active]="activeTab === 'groups'"
          (click)="setActiveTab('groups')"
          matTooltip="Groups"
          matTooltipPosition="above"
        >
          <mat-icon>groups</mat-icon>
        </button>
        <button
          *ngIf="projectGroupsEnabled"
          type="button"
          class="inbox-tab"
          [class.active]="activeTab === 'projects'"
          (click)="setActiveTab('projects')"
          matTooltip="Projects"
          matTooltipPosition="above"
        >
          <mat-icon>workspaces</mat-icon>
        </button>
        <button
          *ngIf="ticketsTabVisible"
          type="button"
          class="inbox-tab inbox-tab--tickets"
          [class.active]="activeTab === 'tickets'"
          (click)="setActiveTab('tickets')"
          matTooltip="Tickets"
          matTooltipPosition="above"
        >
          <mat-icon>confirmation_number</mat-icon>
          <span *ngIf="ticketUnseenCount > 0" class="tab-badge">{{ ticketUnseenCount > 9 ? '9+' : ticketUnseenCount }}</span>
        </button>
        <button
          type="button"
          class="inbox-tab"
          [class.active]="activeTab === 'settings'"
          (click)="setActiveTab('settings')"
          matTooltip="Settings"
          matTooltipPosition="above"
        >
          <mat-icon>settings</mat-icon>
        </button>
      </div>

      <!-- Context Menu -->
      <div
        *ngIf="contextMenu"
        class="context-menu"
        [style.top.px]="contextMenu.y"
        [style.left.px]="contextMenu.x"
      >
        <div class="ctx-item" (click)="clearChat()">
          <mat-icon>cleaning_services</mat-icon>
          <span>Clear conversation</span>
        </div>
        <div class="ctx-item ctx-danger" (click)="deleteChat()">
          <mat-icon>{{ contextMenu.item.is_group ? 'logout' : 'delete' }}</mat-icon>
          <span>{{ contextMenu.item.is_group ? 'Exit group' : 'Delete conversation' }}</span>
        </div>
      </div>
      <div *ngIf="contextMenu" class="ctx-backdrop" (click)="closeContextMenu()"></div>
    </div>
  `,
  styles: [`
    .inbox-container {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: transparent;
      container-type: inline-size;
    }

    .search-bar {
      display: flex;
      align-items: center;
      margin: 8px 16px;
      padding: 8px 12px;
      background: transparent;
      border-radius: 10px;
    }

    .search-icon {
      color: rgba(255, 255, 255, 0.7);
      font-size: 18px;
      width: 20px;
      height: 20px;
      margin-right: 8px;
    }

    .search-input {
      flex: 1;
      border: none;
      outline: none;
      background: transparent;
      font-size: 14px;
      color: #fff;
    }

    .search-input::placeholder {
      color: rgba(255, 255, 255, 0.6);
    }

    .inbox-tabs {
      display: grid;
      grid-template-columns: repeat(var(--tab-count, 5), minmax(0, 1fr));
      gap: 5px;
      padding: 10px 16px 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
      flex-shrink: 0;
    }

    .inbox-tab {
      position: relative;
    }

    .tab-badge {
      position: absolute;
      top: -6px;
      right: -2px;
      min-width: 14px;
      height: 14px;
      padding: 0 3px;
      border-radius: 7px;
      background: #ef4444;
      color: #fff;
      font-size: 9px;
      font-weight: 700;
      line-height: 14px;
      text-align: center;
    }

    .ticket-section-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin: 10px 12px 4px;
    }

    .ticket-section-tab {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 0;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.78);
      border-radius: 8px;
      padding: 7px 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .ticket-section-tab mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }

    .ticket-section-tab.active {
      background: rgba(26, 95, 168, 0.4);
      border-color: rgba(127, 180, 255, 0.5);
      color: #fff;
    }

    .ticket-filters {
      margin: 4px 12px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ticket-search {
      display: flex;
      align-items: center;
      gap: 6px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      border-radius: 8px;
      padding: 6px 10px;
    }

    .ticket-search mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: rgba(255, 255, 255, 0.55);
    }

    .ticket-search input {
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      color: #fff;
      font-size: 12px;
    }

    .ticket-filter-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }

    .ticket-filter-row select {
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.9);
      border-radius: 8px;
      padding: 6px 8px;
      font-size: 11px;
    }

    .ticket-filter-row select:last-child {
      grid-column: 1 / -1;
    }

    .ticket-item {
      position: relative;
      margin: 8px 12px;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.04);
    }

    .ticket-role-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 6px;
    }

    .ticket-role,
    .ticket-priority {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.02em;
      border-radius: 999px;
      padding: 2px 7px;
    }

    .ticket-role[data-role='assigned'] {
      background: rgba(56, 189, 248, 0.22);
      color: #bae6fd;
    }

    .ticket-role[data-role='submitted'] {
      background: rgba(52, 211, 153, 0.22);
      color: #bbf7d0;
    }

    .ticket-priority {
      background: rgba(251, 191, 36, 0.18);
      color: #fde68a;
    }

    .ticket-item.unseen {
      border-color: #7fb4ff;
      background: rgba(26, 95, 168, 0.28);
      box-shadow: inset 3px 0 0 #60a5fa;
    }

    .ticket-new {
      margin-right: auto;
      margin-left: 8px;
      background: #ef4444;
      color: #fff;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      padding: 2px 7px;
    }

    .ticket-item-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    .ticket-ref {
      font-weight: 700;
      font-size: 13px;
      color: #fff;
    }

    .ticket-status {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.12);
      color: rgba(255, 255, 255, 0.85);
      white-space: nowrap;
    }

    .ticket-item-body {
      margin-bottom: 10px;
    }

    .ticket-type {
      margin: 0 0 4px;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.9);
    }

    .ticket-meta {
      margin: 0;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.65);
    }

    .ticket-item-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .ticket-action-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.9);
      border-radius: 6px;
      padding: 5px 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }

    .ticket-action-btn mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .ticket-action-btn--primary {
      border-color: rgba(127, 180, 255, 0.5);
      background: rgba(26, 95, 168, 0.35);
      color: #fff;
    }

    .ticket-action-btn:hover {
      background: rgba(255, 255, 255, 0.14);
    }

    .ticket-unseen-dot {
      position: absolute;
      top: 10px;
      left: 6px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #60a5fa;
    }

    .inbox-tab {
      min-width: 0;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.72);
      border-radius: 999px;
      padding: 6px 4px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }

    .inbox-tab mat-icon {
      font-size: clamp(17px, 6cqw, 21px);
      width: clamp(17px, 6cqw, 21px);
      height: clamp(17px, 6cqw, 21px);
      line-height: clamp(17px, 6cqw, 21px);
    }

    .inbox-tab:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
    }

    .inbox-tab.active {
      background: rgba(26, 95, 168, 0.35);
      border-color: rgba(127, 180, 255, 0.45);
      color: #fff;
    }

    @container (max-width: 330px) {
      .inbox-tabs {
        gap: 3px;
        padding: 8px 8px 10px;
      }

      .inbox-tab {
        padding: 6px 2px;
        letter-spacing: -0.2px;
      }
    }

    @container (max-width: 280px) {
      .inbox-tabs {
        gap: 2px;
        padding-left: 6px;
        padding-right: 6px;
      }

      .inbox-tab {
        font-size: 8.5px;
      }
    }

    .conversation-list {
      flex: 1;
      overflow-y: auto;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }

    .conversation-list::-webkit-scrollbar {
      display: none;
    }

    .conversation-item {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      cursor: pointer;
      transition: background 0.15s;
      gap: 12px;
    }

    .conversation-item:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .conversation-item.has-unread {
      background: rgba(26, 95, 168, 0.28);
      box-shadow: inset 3px 0 0 #60a5fa;
    }

    .avatar {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: #0d2540;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .avatar mat-icon {
      color: rgba(255, 255, 255, 0.7);
      font-size: 24px;
    }

    .group-avatar {
      background: #0a1f38;
    }

    .group-avatar mat-icon {
      color: rgba(255, 255, 255, 0.7);
    }

    .project-avatar {
      background: rgba(37, 99, 235, 0.2);
    }

    .project-avatar mat-icon {
      color: #bfdbfe;
    }

    .project-container {
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }

    .project-header {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      cursor: pointer;
      gap: 12px;
      transition: background 0.15s;
    }

    .project-header:hover {
      background: rgba(255, 255, 255, 0.08);
    }

    .subgroup-create {
      width: 28px;
      height: 28px;
      border: 1px solid rgba(191, 219, 254, 0.35);
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.18);
      color: #bfdbfe;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
    }

    .subgroup-create mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }

    .expand-icon {
      color: rgba(255, 255, 255, 0.6);
      font-size: 20px;
      width: 20px;
      height: 20px;
      flex-shrink: 0;
    }

    .subgroup-list {
      padding-bottom: 6px;
    }

    .subgroup-item {
      padding-left: 32px;
      background: rgba(255, 255, 255, 0.025);
    }

    .subgroup-avatar {
      width: 38px;
      height: 38px;
      background: rgba(59, 130, 246, 0.14);
    }

    .subgroup-avatar mat-icon {
      color: #dbeafe;
      font-size: 21px;
    }

    .empty-subgroups {
      padding: 8px 16px 12px 92px;
      color: rgba(255, 255, 255, 0.55);
      font-size: 12px;
    }

    .conversation-info {
      flex: 1;
      min-width: 0;
    }

    .info-top {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 2px;
    }

    .conv-name {
      font-weight: 600;
      font-size: 14px;
      color: #fff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 200px;
    }

    .conv-time {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.7);
      flex-shrink: 0;
      margin-left: 8px;
    }

    .info-bottom {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }

    .conv-preview {
      font-size: 13px;
      color: rgba(255, 255, 255, 0.7);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 220px;
    }

    .has-unread .conv-name {
      color: #fff;
    }

    .has-unread .conv-preview {
      color: rgba(255, 255, 255, 0.9);
      font-weight: 500;
    }

    .unread-badge {
      background: #ef4444;
      color: #fff;
      border-radius: 10px;
      min-width: 20px;
      height: 20px;
      font-size: 11px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 6px;
      flex-shrink: 0;
    }

    .mention-badge {
      width: 20px;
      height: 20px;
      border-radius: 999px;
      background: rgba(127, 180, 255, 0.2);
      border: 1px solid rgba(127, 180, 255, 0.55);
      color: #bfdbfe;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 800;
      flex-shrink: 0;
      margin-left: 6px;
      box-shadow: 0 0 0 2px rgba(127, 180, 255, 0.06);
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 48px 24px;
      color: #9ca3af;
    }

    .empty-state mat-icon {
      font-size: 48px;
      width: 48px;
      height: 48px;
      margin-bottom: 12px;
    }

    .empty-state p {
      margin: 0 0 16px;
      font-size: 14px;
    }

    .settings-panel {
      padding: 16px;
      color: #fff;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .settings-card {
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.12);
      padding: 16px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
    }

    .settings-header {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      margin-bottom: 16px;
    }

    .settings-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(26, 95, 168, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .settings-icon mat-icon {
      color: #bfdbfe;
    }

    .settings-icon.display-icon {
      background: rgba(134, 239, 172, 0.14);
    }

    .settings-icon.display-icon mat-icon {
      color: #bbf7d0;
    }

    .settings-header h4 {
      margin: 0 0 4px;
      font-size: 15px;
      font-weight: 700;
    }

    .settings-header p {
      margin: 0;
      color: rgba(255, 255, 255, 0.65);
      font-size: 12px;
      line-height: 1.4;
    }

    .settings-toggle {
      width: 100%;
      justify-content: center;
      border-radius: 10px;
      color: #fff !important;
      border-color: rgba(255, 255, 255, 0.2) !important;
      margin-bottom: 16px;
    }

    .settings-toggle mat-icon {
      margin-right: 8px;
      font-size: 18px;
      width: 18px;
      height: 18px;
    }

    .volume-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: rgba(255, 255, 255, 0.78);
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 8px;
    }

    .settings-volume {
      width: 100%;
      accent-color: #7fb4ff;
      cursor: pointer;
      margin-bottom: 12px;
    }

    .settings-preview {
      margin: 0 0 16px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.06);
      color: #f5f7ff;
      box-sizing: border-box;
    }

    .message-preview {
      padding: 9px 11px;
      line-height: 1.35;
    }

    .code-preview {
      padding: 10px 11px;
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      line-height: 1.45;
      white-space: pre-wrap;
      color: #dbeafe;
      background: #061827;
      margin-bottom: 0;
    }

    .context-menu {
      position: fixed;
      z-index: 10001;
      background: #071d30;
      border-radius: 8px;
      padding: 4px 0;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
      min-width: 200px;
    }

    .ctx-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      cursor: pointer;
      color: rgba(255, 255, 255, 0.9);
      font-size: 13px;
      transition: background 0.15s;
    }

    .ctx-item:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .ctx-item mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }

    .ctx-danger {
      color: #f87171;
    }

    .ctx-danger:hover {
      background: rgba(248, 113, 113, 0.15);
    }

    .ctx-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10000;
    }
  `],
})
export class InboxListComponent implements OnInit, OnDestroy {
  inbox: InboxItem[] = [];
  myTickets: TicketNotificationItem[] = [];
  ticketUnseenCount = 0;
  ticketSection: TicketSection = 'available';
  ticketSearch = '';
  ticketStatusFilter = '';
  ticketPriorityFilter = '';
  ticketDateSort: 'newest' | 'oldest' = 'newest';
  searchQuery = '';
  activeTab: InboxTab = 'all';
  notificationVolume = 0.35;
  notificationsMuted = false;
  messageTextScale = 1;
  codeTextScale = 1;
  contextMenu: { x: number; y: number; item: InboxItem } | null = null;
  expandedProjectIds = new Set<string>();
  private readonly tabStorageKey = 'messaging_inbox_active_tab';
  private sub!: Subscription;

  constructor(
    private store: MessagingStoreService,
    private ticketNotifications: TicketNotificationService
  ) {}

  get projectGroupsEnabled(): boolean {
    return this.store.projectGroupsEnabled;
  }

  get ticketsTabVisible(): boolean {
    return this.ticketNotifications.enabled;
  }

  get visibleTabCount(): number {
    let count = 4;
    if (this.projectGroupsEnabled) count++;
    if (this.ticketsTabVisible) count++;
    return count;
  }

  ngOnInit(): void {
    const savedTab = this.getSavedTab();
    this.activeTab = savedTab === 'tickets' ? 'all' : savedTab;
    const restoreTicketsTab = savedTab === 'tickets';
    this.sub = new Subscription();
    this.sub.add(this.store.inbox.subscribe((items) => (this.inbox = items)));
    this.sub.add(this.store.notificationVolume.subscribe((volume) => (this.notificationVolume = volume)));
    this.sub.add(this.store.notificationsMuted.subscribe((muted) => (this.notificationsMuted = muted)));
    this.sub.add(this.store.messageTextScale.subscribe((scale) => (this.messageTextScale = scale)));
    this.sub.add(this.store.codeTextScale.subscribe((scale) => (this.codeTextScale = scale)));
    if (this.ticketNotifications.enabled) {
      let restoredTicketsTab = false;
      this.sub.add(this.ticketNotifications.tickets.subscribe((tickets) => {
        this.myTickets = tickets;
        if (!restoredTicketsTab && restoreTicketsTab) {
          restoredTicketsTab = true;
          this.setActiveTab('tickets');
        }
      }));
      this.sub.add(this.ticketNotifications.unseenCount.subscribe((count) => (this.ticketUnseenCount = count)));
      this.ticketNotifications.loadTickets();
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get filteredInbox(): InboxItem[] {
    if (this.activeTab === 'settings') return [];
    const tabbed = this.inbox.filter((item) => {
      const project = this.isProject(item);
      if (this.activeTab === 'direct') return !item.is_group;
      if (this.activeTab === 'groups') return item.is_group && !project;
      if (this.activeTab === 'projects') return [];
      return !isProjectContainer(item);
    });
    if (!this.searchQuery.trim()) return this.byFreshness(tabbed);
    const q = this.searchQuery.toLowerCase();
    return this.byFreshness(tabbed.filter(
      (item) =>
        (item.name || '').toLowerCase().includes(q) ||
        (item.last_message_preview || '').toLowerCase().includes(q)
    ));
  }

  get projectContainers(): InboxItem[] {
    const containers = this.inbox.filter((item) => isProjectContainer(item));
    if (!this.searchQuery.trim()) return containers;
    const q = this.searchQuery.toLowerCase();
    return containers.filter((project) => {
      const projectMatch = (project.name || '').toLowerCase().includes(q);
      const subgroupMatch = this.projectSubgroups(project, false).some(
        (item) =>
          (item.name || '').toLowerCase().includes(q) ||
          (item.subgroup_subject || '').toLowerCase().includes(q) ||
          (item.last_message_preview || '').toLowerCase().includes(q)
      );
      return projectMatch || subgroupMatch;
    });
  }

  get ticketStatusOptions(): string[] {
    return [...new Set(
      this.myTickets
        .map((ticket) => (ticket.ticket_status || '').trim())
        .filter(Boolean),
    )].sort((a, b) => a.localeCompare(b));
  }

  get ticketPriorityOptions(): string[] {
    return [...new Set(
      this.myTickets
        .map((ticket) => (ticket.priority_level || '').trim())
        .filter(Boolean),
    )].sort((a, b) => a.localeCompare(b));
  }

  get orderedTickets(): TicketNotificationItem[] {
    const query = this.ticketSearch.trim().toLowerCase();
    const status = this.ticketStatusFilter.trim().toLowerCase();
    const priority = this.ticketPriorityFilter.trim().toLowerCase();
    const rows = this.myTickets.filter((ticket) => {
      if ((ticket.ticket_status || '').trim().toLowerCase() === 'closed') return false;
      if (status && (ticket.ticket_status || '').trim().toLowerCase() !== status) return false;
      if (priority && (ticket.priority_level || '').trim().toLowerCase() !== priority) return false;
      if (!query) return true;
      const ref = (ticket.ticket_ref || '').toLowerCase();
      const title = (ticket.title || '').toLowerCase();
      return ref.includes(query) || title.includes(query) || this.ticketLabel(ticket).toLowerCase().includes(query);
    });
    return rows.sort((a, b) => {
      const unread = Number(!b.is_seen) - Number(!a.is_seen);
      if (unread) return unread;
      const aTime = new Date(a.created_at || 0).getTime();
      const bTime = new Date(b.created_at || 0).getTime();
      return this.ticketDateSort === 'oldest' ? aTime - bTime : bTime - aTime;
    });
  }

  ticketLabel(ticket: TicketNotificationItem): string {
    const ref = (ticket.ticket_ref || '').trim();
    const title = (ticket.title || '').trim();
    return title ? `${ref} ${title}` : ref;
  }

  get messageUnreadCount(): number {
    return this.inbox.reduce((total, item) => total + (item.unread_count > 0 ? item.unread_count : 0), 0);
  }

  private byFreshness(items: InboxItem[]): InboxItem[] {
    return [...items].sort((a, b) => {
      const unread = Number(b.unread_count > 0) - Number(a.unread_count > 0);
      if (unread) return unread;
      return new Date(b.last_message_at || 0).getTime() - new Date(a.last_message_at || 0).getTime();
    });
  }

  get showEmptyState(): boolean {
    if (this.activeTab === 'settings') return false;
    if (this.activeTab === 'tickets') {
      return this.ticketSection === 'available' && this.orderedTickets.length === 0;
    }
    if (this.activeTab === 'projects') return this.projectContainers.length === 0;
    return this.filteredInbox.length === 0;
  }

  get emptyStateIcon(): string {
    if (this.activeTab === 'tickets') return 'confirmation_number';
    if (this.activeTab === 'projects') return 'workspaces';
    if (this.activeTab === 'groups') return 'group';
    return 'forum';
  }

  get emptyStateText(): string {
    if (this.searchQuery.trim()) return 'No matching conversations';
    if (this.activeTab === 'direct') return 'No chats yet';
    if (this.activeTab === 'groups') return 'No groups yet';
    if (this.activeTab === 'projects') return 'No project chats yet';
    if (this.activeTab === 'tickets') {
      if (this.ticketSearch.trim() || this.ticketStatusFilter || this.ticketPriorityFilter) {
        return 'No tickets match these filters';
      }
      return 'No tickets assigned to you or submitted by you';
    }
    return 'No conversations yet';
  }

  isProject(item: InboxItem): boolean {
    return isProjectConversation(item);
  }

  projectSubgroups(project: InboxItem, applySearch = true): InboxItem[] {
    const parentId = String(project.conversation_id);
    let subgroups = this.inbox.filter(
      (item) => isProjectSubgroup(item) && String(item.parent_conversation_id || '') === parentId
    );
    if (applySearch && this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      subgroups = subgroups.filter(
        (item) =>
          (item.name || '').toLowerCase().includes(q) ||
          (item.subgroup_subject || '').toLowerCase().includes(q) ||
          (item.last_message_preview || '').toLowerCase().includes(q)
      );
    }
    return subgroups;
  }

  isProjectExpanded(project: InboxItem): boolean {
    return this.expandedProjectIds.has(String(project.conversation_id));
  }

  toggleProject(project: InboxItem): void {
    const id = String(project.conversation_id);
    const next = new Set(this.expandedProjectIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.expandedProjectIds = next;
  }

  createSubgroup(project: InboxItem, event: Event): void {
    event.stopPropagation();
    this.expandedProjectIds.add(String(project.conversation_id));
    this.store.openProjectSubgroupCreator(project);
  }

  setActiveTab(tab: InboxTab): void {
    if (tab === 'projects' && !this.projectGroupsEnabled) tab = 'all';
    if (tab === 'tickets' && !this.ticketsTabVisible) tab = 'all';
    this.activeTab = tab;
    localStorage.setItem(this.tabStorageKey, tab);
    this.contextMenu = null;
    if (tab === 'tickets') {
      this.ticketNotifications.loadTickets();
    }
  }

  private getSavedTab(): InboxTab {
    const saved = localStorage.getItem(this.tabStorageKey);
    if (saved === 'projects' && !this.projectGroupsEnabled) return 'all';
    if (saved === 'tickets') return 'tickets';
    return saved === 'direct' || saved === 'groups' || saved === 'projects' || saved === 'settings' || saved === 'all'
      ? saved
      : 'all';
  }

  showAvailableTickets(): void {
    this.ticketSection = 'available';
    this.ticketNotifications.loadTickets();
  }

  onTicketLogged(): void {
    this.ticketNotifications.loadTickets();
  }

  markTicketRead(ticket: TicketNotificationItem): void {
    this.ticketNotifications.markSeen(ticket);
  }

  /** Open this ticket in the chat so it can be commented on and given files. */
  openTicket(ticket: TicketNotificationItem, event: Event): void {
    event.stopPropagation();
    this.markTicketRead(ticket);
    this.store.openTicket(ticket.ticket_ref);
  }

  formatTicketDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  }

  toggleNotificationsMuted(): void {
    const nextMuted = !this.notificationsMuted;
    this.store.setNotificationsMuted(nextMuted);
    if (!nextMuted && this.notificationVolume > 0) {
      this.store.testNotificationSound();
    }
  }

  onNotificationVolumeChange(value: number | string): void {
    this.store.setNotificationVolume(Number(value));
  }

  previewNotificationSound(): void {
    if (!this.notificationsMuted && this.notificationVolume > 0) {
      this.store.testNotificationSound();
    }
  }

  onMessageTextScaleChange(value: number | string): void {
    this.store.setMessageTextScale(Number(value));
  }

  onCodeTextScaleChange(value: number | string): void {
    this.store.setCodeTextScale(Number(value));
  }

  openConversation(item: InboxItem): void {
    if (isProjectContainer(item)) {
      this.toggleProject(item);
      return;
    }
    this.store.openConversation(
      item.conversation_id,
      item.name || 'Chat',
      item.is_group,
      this.isProject(item),
      isProjectSubgroup(item),
      item.db_gid,
      item.project_gid,
      item.parent_conversation_id,
      item.subgroup_subject,
    );
  }

  onNewConversation(): void {
    this.store.setView('new-conversation');
  }

  onCreateGroup(): void {
    this.store.setView('group-manager');
  }

  onContextMenu(event: MouseEvent, item: InboxItem): void {
    event.preventDefault();
    event.stopPropagation();
    this.contextMenu = { x: event.clientX, y: event.clientY, item };
  }

  closeContextMenu(): void {
    this.contextMenu = null;
  }

  clearChat(): void {
    if (!this.contextMenu) return;
    const id = this.contextMenu.item.conversation_id;
    this.store.clearConversation(id);
    this.contextMenu = null;
  }

  deleteChat(): void {
    if (!this.contextMenu) return;
    const item = this.contextMenu.item;
    if (item.is_group) {
      this.store.deleteGroup(item.conversation_id);
    } else {
      this.store.deleteConversation(item.conversation_id);
    }
    this.contextMenu = null;
  }

  formatTime(dateStr: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24) return `${diffHours}h`;
    if (diffDays < 7) return `${diffDays}d`;

    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
}
