import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { isProjectContainer, isProjectConversation, isProjectSubgroup } from '../../models/messaging.models';
import { TicketLoggerComponent } from '../ticket-logger/ticket-logger.component';
import * as i0 from "@angular/core";
import * as i1 from "../../services/messaging-store.service";
import * as i2 from "../../services/ticket-notification.service";
import * as i3 from "@angular/common";
import * as i4 from "@angular/forms";
import * as i5 from "@angular/material/icon";
import * as i6 from "@angular/material/button";
import * as i7 from "@angular/material/core";
import * as i8 from "@angular/material/tooltip";
export class InboxListComponent {
    store;
    ticketNotifications;
    inbox = [];
    myTickets = [];
    ticketUnseenCount = 0;
    ticketSection = 'available';
    searchQuery = '';
    activeTab = 'all';
    notificationVolume = 0.35;
    notificationsMuted = false;
    messageTextScale = 1;
    codeTextScale = 1;
    contextMenu = null;
    expandedProjectIds = new Set();
    tabStorageKey = 'messaging_inbox_active_tab';
    sub;
    constructor(store, ticketNotifications) {
        this.store = store;
        this.ticketNotifications = ticketNotifications;
    }
    get projectGroupsEnabled() {
        return this.store.projectGroupsEnabled;
    }
    get ticketsTabVisible() {
        return this.ticketNotifications.enabled;
    }
    get visibleTabCount() {
        let count = 4;
        if (this.projectGroupsEnabled)
            count++;
        if (this.ticketsTabVisible)
            count++;
        return count;
    }
    ngOnInit() {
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
    ngOnDestroy() {
        this.sub?.unsubscribe();
    }
    get filteredInbox() {
        if (this.activeTab === 'settings')
            return [];
        const tabbed = this.inbox.filter((item) => {
            const project = this.isProject(item);
            if (this.activeTab === 'direct')
                return !item.is_group;
            if (this.activeTab === 'groups')
                return item.is_group && !project;
            if (this.activeTab === 'projects')
                return [];
            return !isProjectContainer(item);
        });
        if (!this.searchQuery.trim())
            return this.byFreshness(tabbed);
        const q = this.searchQuery.toLowerCase();
        return this.byFreshness(tabbed.filter((item) => (item.name || '').toLowerCase().includes(q) ||
            (item.last_message_preview || '').toLowerCase().includes(q)));
    }
    get projectContainers() {
        const containers = this.inbox.filter((item) => isProjectContainer(item));
        if (!this.searchQuery.trim())
            return containers;
        const q = this.searchQuery.toLowerCase();
        return containers.filter((project) => {
            const projectMatch = (project.name || '').toLowerCase().includes(q);
            const subgroupMatch = this.projectSubgroups(project, false).some((item) => (item.name || '').toLowerCase().includes(q) ||
                (item.subgroup_subject || '').toLowerCase().includes(q) ||
                (item.last_message_preview || '').toLowerCase().includes(q));
            return projectMatch || subgroupMatch;
        });
    }
    get orderedTickets() {
        return [...this.myTickets]
            .filter((ticket) => (ticket.ticket_status || '').trim().toLowerCase() !== 'closed')
            .sort((a, b) => {
            const unread = Number(!b.is_seen) - Number(!a.is_seen);
            if (unread)
                return unread;
            return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        });
    }
    get messageUnreadCount() {
        return this.inbox.reduce((total, item) => total + (item.unread_count > 0 ? item.unread_count : 0), 0);
    }
    byFreshness(items) {
        return [...items].sort((a, b) => {
            const unread = Number(b.unread_count > 0) - Number(a.unread_count > 0);
            if (unread)
                return unread;
            return new Date(b.last_message_at || 0).getTime() - new Date(a.last_message_at || 0).getTime();
        });
    }
    get showEmptyState() {
        if (this.activeTab === 'settings')
            return false;
        if (this.activeTab === 'tickets') {
            return this.ticketSection === 'available' && this.myTickets.length === 0;
        }
        if (this.activeTab === 'projects')
            return this.projectContainers.length === 0;
        return this.filteredInbox.length === 0;
    }
    get emptyStateIcon() {
        if (this.activeTab === 'tickets')
            return 'confirmation_number';
        if (this.activeTab === 'projects')
            return 'workspaces';
        if (this.activeTab === 'groups')
            return 'group';
        return 'forum';
    }
    get emptyStateText() {
        if (this.searchQuery.trim())
            return 'No matching conversations';
        if (this.activeTab === 'direct')
            return 'No chats yet';
        if (this.activeTab === 'groups')
            return 'No groups yet';
        if (this.activeTab === 'projects')
            return 'No project chats yet';
        if (this.activeTab === 'tickets')
            return 'No tickets assigned to you';
        return 'No conversations yet';
    }
    isProject(item) {
        return isProjectConversation(item);
    }
    projectSubgroups(project, applySearch = true) {
        const parentId = String(project.conversation_id);
        let subgroups = this.inbox.filter((item) => isProjectSubgroup(item) && String(item.parent_conversation_id || '') === parentId);
        if (applySearch && this.searchQuery.trim()) {
            const q = this.searchQuery.toLowerCase();
            subgroups = subgroups.filter((item) => (item.name || '').toLowerCase().includes(q) ||
                (item.subgroup_subject || '').toLowerCase().includes(q) ||
                (item.last_message_preview || '').toLowerCase().includes(q));
        }
        return subgroups;
    }
    isProjectExpanded(project) {
        return this.expandedProjectIds.has(String(project.conversation_id));
    }
    toggleProject(project) {
        const id = String(project.conversation_id);
        const next = new Set(this.expandedProjectIds);
        if (next.has(id)) {
            next.delete(id);
        }
        else {
            next.add(id);
        }
        this.expandedProjectIds = next;
    }
    createSubgroup(project, event) {
        event.stopPropagation();
        this.expandedProjectIds.add(String(project.conversation_id));
        this.store.openProjectSubgroupCreator(project);
    }
    setActiveTab(tab) {
        if (tab === 'projects' && !this.projectGroupsEnabled)
            tab = 'all';
        if (tab === 'tickets' && !this.ticketsTabVisible)
            tab = 'all';
        this.activeTab = tab;
        localStorage.setItem(this.tabStorageKey, tab);
        this.contextMenu = null;
        if (tab === 'tickets') {
            this.ticketNotifications.loadTickets();
        }
    }
    getSavedTab() {
        const saved = localStorage.getItem(this.tabStorageKey);
        if (saved === 'projects' && !this.projectGroupsEnabled)
            return 'all';
        if (saved === 'tickets')
            return 'tickets';
        return saved === 'direct' || saved === 'groups' || saved === 'projects' || saved === 'settings' || saved === 'all'
            ? saved
            : 'all';
    }
    showAvailableTickets() {
        this.ticketSection = 'available';
        this.ticketNotifications.loadTickets();
    }
    onTicketLogged() {
        this.ticketNotifications.loadTickets();
    }
    markTicketRead(ticket) {
        this.ticketNotifications.markSeen(ticket);
    }
    /** Open this ticket in the chat so it can be commented on and given files. */
    openTicket(ticket, event) {
        event.stopPropagation();
        this.markTicketRead(ticket);
        this.store.openTicket(ticket.ticket_ref);
    }
    goToTicketingDashboard() {
        this.ticketNotifications.navigateToDashboard();
    }
    formatTicketDate(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime()))
            return value;
        return date.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
    }
    toggleNotificationsMuted() {
        const nextMuted = !this.notificationsMuted;
        this.store.setNotificationsMuted(nextMuted);
        if (!nextMuted && this.notificationVolume > 0) {
            this.store.testNotificationSound();
        }
    }
    onNotificationVolumeChange(value) {
        this.store.setNotificationVolume(Number(value));
    }
    previewNotificationSound() {
        if (!this.notificationsMuted && this.notificationVolume > 0) {
            this.store.testNotificationSound();
        }
    }
    onMessageTextScaleChange(value) {
        this.store.setMessageTextScale(Number(value));
    }
    onCodeTextScaleChange(value) {
        this.store.setCodeTextScale(Number(value));
    }
    openConversation(item) {
        if (isProjectContainer(item)) {
            this.toggleProject(item);
            return;
        }
        this.store.openConversation(item.conversation_id, item.name || 'Chat', item.is_group, this.isProject(item), isProjectSubgroup(item), item.db_gid, item.project_gid, item.parent_conversation_id, item.subgroup_subject);
    }
    onNewConversation() {
        this.store.setView('new-conversation');
    }
    onCreateGroup() {
        this.store.setView('group-manager');
    }
    onContextMenu(event, item) {
        event.preventDefault();
        event.stopPropagation();
        this.contextMenu = { x: event.clientX, y: event.clientY, item };
    }
    closeContextMenu() {
        this.contextMenu = null;
    }
    clearChat() {
        if (!this.contextMenu)
            return;
        const id = this.contextMenu.item.conversation_id;
        this.store.clearConversation(id);
        this.contextMenu = null;
    }
    deleteChat() {
        if (!this.contextMenu)
            return;
        const item = this.contextMenu.item;
        if (item.is_group) {
            this.store.deleteGroup(item.conversation_id);
        }
        else {
            this.store.deleteConversation(item.conversation_id);
        }
        this.contextMenu = null;
    }
    formatTime(dateStr) {
        if (!dateStr)
            return '';
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        if (diffMins < 1)
            return 'now';
        if (diffMins < 60)
            return `${diffMins}m`;
        if (diffHours < 24)
            return `${diffHours}h`;
        if (diffDays < 7)
            return `${diffDays}d`;
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: InboxListComponent, deps: [{ token: i1.MessagingStoreService }, { token: i2.TicketNotificationService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: InboxListComponent, isStandalone: true, selector: "app-inbox-list", ngImport: i0, template: `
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
          <div
            *ngFor="let ticket of orderedTickets"
            class="ticket-item"
            [class.unseen]="!ticket.is_seen"
          >
            <div class="ticket-item-header">
              <span class="ticket-ref">{{ ticket.ticket_ref }}</span>
              <span class="ticket-new" *ngIf="!ticket.is_seen">New</span>
              <span class="ticket-status" [attr.data-status]="ticket.ticket_status">{{ ticket.ticket_status }}</span>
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
              <button type="button" class="ticket-action-btn" (click)="goToTicketingDashboard(); $event.stopPropagation()">
                <mat-icon>open_in_new</mat-icon>
                Take me there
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
  `, isInline: true, styles: [".inbox-container{display:flex;flex-direction:column;height:100%;background:transparent;container-type:inline-size}.search-bar{display:flex;align-items:center;margin:8px 16px;padding:8px 12px;background:transparent;border-radius:10px}.search-icon{color:#ffffffb3;font-size:18px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.inbox-tabs{display:grid;grid-template-columns:repeat(var(--tab-count, 5),minmax(0,1fr));gap:5px;padding:10px 16px 12px;border-top:1px solid rgba(255,255,255,.1);flex-shrink:0}.inbox-tab{position:relative}.tab-badge{position:absolute;top:-6px;right:-2px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#ef4444;color:#fff;font-size:9px;font-weight:700;line-height:14px;text-align:center}.ticket-section-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 12px 4px}.ticket-section-tab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid rgba(255,255,255,.16);background:#ffffff0f;color:#ffffffc7;border-radius:8px;padding:7px 8px;font-size:12px;font-weight:700;cursor:pointer}.ticket-section-tab mat-icon{font-size:15px;width:15px;height:15px}.ticket-section-tab.active{background:#1a5fa866;border-color:#7fb4ff80;color:#fff}.ticket-item{position:relative;margin:8px 12px;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0a}.ticket-item.unseen{border-color:#7fb4ff;background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.ticket-new{margin-right:auto;margin-left:8px;background:#ef4444;color:#fff;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px}.ticket-item-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.ticket-ref{font-weight:700;font-size:13px;color:#fff}.ticket-status{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:2px 6px;border-radius:4px;background:#ffffff1f;color:#ffffffd9;white-space:nowrap}.ticket-item-body{margin-bottom:10px}.ticket-type{margin:0 0 4px;font-size:12px;color:#ffffffe6}.ticket-meta{margin:0;font-size:11px;color:#ffffffa6}.ticket-item-actions{display:flex;flex-wrap:wrap;gap:6px}.ticket-action-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.2);background:#ffffff14;color:#ffffffe6;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:600;cursor:pointer}.ticket-action-btn mat-icon{font-size:14px;width:14px;height:14px}.ticket-action-btn--primary{border-color:#7fb4ff80;background:#1a5fa859;color:#fff}.ticket-action-btn:hover{background:#ffffff24}.ticket-unseen-dot{position:absolute;top:10px;left:6px;width:6px;height:6px;border-radius:50%;background:#60a5fa}.inbox-tab{min-width:0;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffb8;border-radius:999px;padding:6px 4px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s,color .15s}.inbox-tab mat-icon{font-size:clamp(17px,6cqw,21px);width:clamp(17px,6cqw,21px);height:clamp(17px,6cqw,21px);line-height:clamp(17px,6cqw,21px)}.inbox-tab:hover{background:#ffffff1f;color:#fff}.inbox-tab.active{background:#1a5fa859;border-color:#7fb4ff73;color:#fff}@container (max-width: 330px){.inbox-tabs{gap:3px;padding:8px 8px 10px}.inbox-tab{padding:6px 2px;letter-spacing:-.2px}}@container (max-width: 280px){.inbox-tabs{gap:2px;padding-left:6px;padding-right:6px}.inbox-tab{font-size:8.5px}}.conversation-list{flex:1;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.conversation-list::-webkit-scrollbar{display:none}.conversation-item{display:flex;align-items:center;padding:12px 16px;cursor:pointer;transition:background .15s;gap:12px}.conversation-item:hover{background:#ffffff1a}.conversation-item.has-unread{background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.avatar{width:48px;height:48px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.avatar mat-icon{color:#ffffffb3;font-size:24px}.group-avatar{background:#0a1f38}.group-avatar mat-icon{color:#ffffffb3}.project-avatar{background:#2563eb33}.project-avatar mat-icon{color:#bfdbfe}.project-container{border-bottom:1px solid rgba(255,255,255,.06)}.project-header{display:flex;align-items:center;padding:12px 16px;cursor:pointer;gap:12px;transition:background .15s}.project-header:hover{background:#ffffff14}.subgroup-create{width:28px;height:28px;border:1px solid rgba(191,219,254,.35);border-radius:999px;background:#2563eb2e;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}.subgroup-create mat-icon{font-size:18px;width:18px;height:18px}.expand-icon{color:#fff9;font-size:20px;width:20px;height:20px;flex-shrink:0}.subgroup-list{padding-bottom:6px}.subgroup-item{padding-left:32px;background:#ffffff06}.subgroup-avatar{width:38px;height:38px;background:#3b82f624}.subgroup-avatar mat-icon{color:#dbeafe;font-size:21px}.empty-subgroups{padding:8px 16px 12px 92px;color:#ffffff8c;font-size:12px}.conversation-info{flex:1;min-width:0}.info-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}.conv-name{font-weight:600;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}.conv-time{font-size:11px;color:#ffffffb3;flex-shrink:0;margin-left:8px}.info-bottom{display:flex;justify-content:space-between;align-items:center;gap:6px}.conv-preview{font-size:13px;color:#ffffffb3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}.has-unread .conv-name{color:#fff}.has-unread .conv-preview{color:#ffffffe6;font-weight:500}.unread-badge{background:#ef4444;color:#fff;border-radius:10px;min-width:20px;height:20px;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 6px;flex-shrink:0}.mention-badge{width:20px;height:20px;border-radius:999px;background:#7fb4ff33;border:1px solid rgba(127,180,255,.55);color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px #7fb4ff0f}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#9ca3af}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{margin:0 0 16px;font-size:14px}.settings-panel{padding:16px;color:#fff;display:flex;flex-direction:column;gap:12px}.settings-card{border-radius:14px;background:#ffffff12;border:1px solid rgba(255,255,255,.12);padding:16px;box-shadow:0 10px 28px #0000002e}.settings-header{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}.settings-icon{width:36px;height:36px;border-radius:10px;background:#1a5fa859;display:flex;align-items:center;justify-content:center;flex-shrink:0}.settings-icon mat-icon{color:#bfdbfe}.settings-icon.display-icon{background:#86efac24}.settings-icon.display-icon mat-icon{color:#bbf7d0}.settings-header h4{margin:0 0 4px;font-size:15px;font-weight:700}.settings-header p{margin:0;color:#ffffffa6;font-size:12px;line-height:1.4}.settings-toggle{width:100%;justify-content:center;border-radius:10px;color:#fff!important;border-color:#fff3!important;margin-bottom:16px}.settings-toggle mat-icon{margin-right:8px;font-size:18px;width:18px;height:18px}.volume-label{display:flex;justify-content:space-between;align-items:center;color:#ffffffc7;font-size:12px;font-weight:600;margin-bottom:8px}.settings-volume{width:100%;accent-color:#7fb4ff;cursor:pointer;margin-bottom:12px}.settings-preview{margin:0 0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0f;color:#f5f7ff;box-sizing:border-box}.message-preview{padding:9px 11px;line-height:1.35}.code-preview{padding:10px 11px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;line-height:1.45;white-space:pre-wrap;color:#dbeafe;background:#061827;margin-bottom:0}.context-menu{position:fixed;z-index:10001;background:#071d30;border-radius:8px;padding:4px 0;box-shadow:0 8px 24px #0000004d;min-width:200px}.ctx-item{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;color:#ffffffe6;font-size:13px;transition:background .15s}.ctx-item:hover{background:#ffffff1a}.ctx-item mat-icon{font-size:18px;width:18px;height:18px}.ctx-danger{color:#f87171}.ctx-danger:hover{background:#f8717126}.ctx-backdrop{position:fixed;inset:0;z-index:10000}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "pipe", type: i3.DecimalPipe, name: "number" }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.RangeValueAccessor, selector: "input[type=range][formControlName],input[type=range][formControl],input[type=range][ngModel]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatButton, selector: "    button[mat-button], button[mat-raised-button], button[mat-flat-button],    button[mat-stroked-button]  ", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatRippleModule }, { kind: "directive", type: i7.MatRipple, selector: "[mat-ripple], [matRipple]", inputs: ["matRippleColor", "matRippleUnbounded", "matRippleCentered", "matRippleRadius", "matRippleAnimation", "matRippleDisabled", "matRippleTrigger"], exportAs: ["matRipple"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }, { kind: "component", type: TicketLoggerComponent, selector: "app-ticket-logger", outputs: ["logged"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: InboxListComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-inbox-list', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatRippleModule, MatTooltipModule, TicketLoggerComponent], template: `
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
          <div
            *ngFor="let ticket of orderedTickets"
            class="ticket-item"
            [class.unseen]="!ticket.is_seen"
          >
            <div class="ticket-item-header">
              <span class="ticket-ref">{{ ticket.ticket_ref }}</span>
              <span class="ticket-new" *ngIf="!ticket.is_seen">New</span>
              <span class="ticket-status" [attr.data-status]="ticket.ticket_status">{{ ticket.ticket_status }}</span>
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
              <button type="button" class="ticket-action-btn" (click)="goToTicketingDashboard(); $event.stopPropagation()">
                <mat-icon>open_in_new</mat-icon>
                Take me there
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
  `, styles: [".inbox-container{display:flex;flex-direction:column;height:100%;background:transparent;container-type:inline-size}.search-bar{display:flex;align-items:center;margin:8px 16px;padding:8px 12px;background:transparent;border-radius:10px}.search-icon{color:#ffffffb3;font-size:18px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.inbox-tabs{display:grid;grid-template-columns:repeat(var(--tab-count, 5),minmax(0,1fr));gap:5px;padding:10px 16px 12px;border-top:1px solid rgba(255,255,255,.1);flex-shrink:0}.inbox-tab{position:relative}.tab-badge{position:absolute;top:-6px;right:-2px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#ef4444;color:#fff;font-size:9px;font-weight:700;line-height:14px;text-align:center}.ticket-section-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 12px 4px}.ticket-section-tab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid rgba(255,255,255,.16);background:#ffffff0f;color:#ffffffc7;border-radius:8px;padding:7px 8px;font-size:12px;font-weight:700;cursor:pointer}.ticket-section-tab mat-icon{font-size:15px;width:15px;height:15px}.ticket-section-tab.active{background:#1a5fa866;border-color:#7fb4ff80;color:#fff}.ticket-item{position:relative;margin:8px 12px;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0a}.ticket-item.unseen{border-color:#7fb4ff;background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.ticket-new{margin-right:auto;margin-left:8px;background:#ef4444;color:#fff;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px}.ticket-item-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.ticket-ref{font-weight:700;font-size:13px;color:#fff}.ticket-status{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:2px 6px;border-radius:4px;background:#ffffff1f;color:#ffffffd9;white-space:nowrap}.ticket-item-body{margin-bottom:10px}.ticket-type{margin:0 0 4px;font-size:12px;color:#ffffffe6}.ticket-meta{margin:0;font-size:11px;color:#ffffffa6}.ticket-item-actions{display:flex;flex-wrap:wrap;gap:6px}.ticket-action-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.2);background:#ffffff14;color:#ffffffe6;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:600;cursor:pointer}.ticket-action-btn mat-icon{font-size:14px;width:14px;height:14px}.ticket-action-btn--primary{border-color:#7fb4ff80;background:#1a5fa859;color:#fff}.ticket-action-btn:hover{background:#ffffff24}.ticket-unseen-dot{position:absolute;top:10px;left:6px;width:6px;height:6px;border-radius:50%;background:#60a5fa}.inbox-tab{min-width:0;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffb8;border-radius:999px;padding:6px 4px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s,color .15s}.inbox-tab mat-icon{font-size:clamp(17px,6cqw,21px);width:clamp(17px,6cqw,21px);height:clamp(17px,6cqw,21px);line-height:clamp(17px,6cqw,21px)}.inbox-tab:hover{background:#ffffff1f;color:#fff}.inbox-tab.active{background:#1a5fa859;border-color:#7fb4ff73;color:#fff}@container (max-width: 330px){.inbox-tabs{gap:3px;padding:8px 8px 10px}.inbox-tab{padding:6px 2px;letter-spacing:-.2px}}@container (max-width: 280px){.inbox-tabs{gap:2px;padding-left:6px;padding-right:6px}.inbox-tab{font-size:8.5px}}.conversation-list{flex:1;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.conversation-list::-webkit-scrollbar{display:none}.conversation-item{display:flex;align-items:center;padding:12px 16px;cursor:pointer;transition:background .15s;gap:12px}.conversation-item:hover{background:#ffffff1a}.conversation-item.has-unread{background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.avatar{width:48px;height:48px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.avatar mat-icon{color:#ffffffb3;font-size:24px}.group-avatar{background:#0a1f38}.group-avatar mat-icon{color:#ffffffb3}.project-avatar{background:#2563eb33}.project-avatar mat-icon{color:#bfdbfe}.project-container{border-bottom:1px solid rgba(255,255,255,.06)}.project-header{display:flex;align-items:center;padding:12px 16px;cursor:pointer;gap:12px;transition:background .15s}.project-header:hover{background:#ffffff14}.subgroup-create{width:28px;height:28px;border:1px solid rgba(191,219,254,.35);border-radius:999px;background:#2563eb2e;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}.subgroup-create mat-icon{font-size:18px;width:18px;height:18px}.expand-icon{color:#fff9;font-size:20px;width:20px;height:20px;flex-shrink:0}.subgroup-list{padding-bottom:6px}.subgroup-item{padding-left:32px;background:#ffffff06}.subgroup-avatar{width:38px;height:38px;background:#3b82f624}.subgroup-avatar mat-icon{color:#dbeafe;font-size:21px}.empty-subgroups{padding:8px 16px 12px 92px;color:#ffffff8c;font-size:12px}.conversation-info{flex:1;min-width:0}.info-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}.conv-name{font-weight:600;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}.conv-time{font-size:11px;color:#ffffffb3;flex-shrink:0;margin-left:8px}.info-bottom{display:flex;justify-content:space-between;align-items:center;gap:6px}.conv-preview{font-size:13px;color:#ffffffb3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}.has-unread .conv-name{color:#fff}.has-unread .conv-preview{color:#ffffffe6;font-weight:500}.unread-badge{background:#ef4444;color:#fff;border-radius:10px;min-width:20px;height:20px;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 6px;flex-shrink:0}.mention-badge{width:20px;height:20px;border-radius:999px;background:#7fb4ff33;border:1px solid rgba(127,180,255,.55);color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px #7fb4ff0f}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#9ca3af}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{margin:0 0 16px;font-size:14px}.settings-panel{padding:16px;color:#fff;display:flex;flex-direction:column;gap:12px}.settings-card{border-radius:14px;background:#ffffff12;border:1px solid rgba(255,255,255,.12);padding:16px;box-shadow:0 10px 28px #0000002e}.settings-header{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}.settings-icon{width:36px;height:36px;border-radius:10px;background:#1a5fa859;display:flex;align-items:center;justify-content:center;flex-shrink:0}.settings-icon mat-icon{color:#bfdbfe}.settings-icon.display-icon{background:#86efac24}.settings-icon.display-icon mat-icon{color:#bbf7d0}.settings-header h4{margin:0 0 4px;font-size:15px;font-weight:700}.settings-header p{margin:0;color:#ffffffa6;font-size:12px;line-height:1.4}.settings-toggle{width:100%;justify-content:center;border-radius:10px;color:#fff!important;border-color:#fff3!important;margin-bottom:16px}.settings-toggle mat-icon{margin-right:8px;font-size:18px;width:18px;height:18px}.volume-label{display:flex;justify-content:space-between;align-items:center;color:#ffffffc7;font-size:12px;font-weight:600;margin-bottom:8px}.settings-volume{width:100%;accent-color:#7fb4ff;cursor:pointer;margin-bottom:12px}.settings-preview{margin:0 0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0f;color:#f5f7ff;box-sizing:border-box}.message-preview{padding:9px 11px;line-height:1.35}.code-preview{padding:10px 11px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;line-height:1.45;white-space:pre-wrap;color:#dbeafe;background:#061827;margin-bottom:0}.context-menu{position:fixed;z-index:10001;background:#071d30;border-radius:8px;padding:4px 0;box-shadow:0 8px 24px #0000004d;min-width:200px}.ctx-item{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;color:#ffffffe6;font-size:13px;transition:background .15s}.ctx-item:hover{background:#ffffff1a}.ctx-item mat-icon{font-size:18px;width:18px;height:18px}.ctx-danger{color:#f87171}.ctx-danger:hover{background:#f8717126}.ctx-backdrop{position:fixed;inset:0;z-index:10000}\n"] }]
        }], ctorParameters: () => [{ type: i1.MessagingStoreService }, { type: i2.TicketNotificationService }] });
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5ib3gtbGlzdC5jb21wb25lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi8uLi8uLi9zcmMvbGliL2NvbXBvbmVudHMvaW5ib3gtbGlzdC9pbmJveC1saXN0LmNvbXBvbmVudC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQSxPQUFPLEVBQUUsU0FBUyxFQUFxQixNQUFNLGVBQWUsQ0FBQztBQUM3RCxPQUFPLEVBQUUsWUFBWSxFQUFFLE1BQU0saUJBQWlCLENBQUM7QUFDL0MsT0FBTyxFQUFFLFdBQVcsRUFBRSxNQUFNLGdCQUFnQixDQUFDO0FBQzdDLE9BQU8sRUFBRSxhQUFhLEVBQUUsTUFBTSx3QkFBd0IsQ0FBQztBQUN2RCxPQUFPLEVBQUUsZUFBZSxFQUFFLE1BQU0sMEJBQTBCLENBQUM7QUFDM0QsT0FBTyxFQUFFLGVBQWUsRUFBRSxNQUFNLHdCQUF3QixDQUFDO0FBQ3pELE9BQU8sRUFBRSxnQkFBZ0IsRUFBRSxNQUFNLDJCQUEyQixDQUFDO0FBQzdELE9BQU8sRUFBRSxZQUFZLEVBQUUsTUFBTSxNQUFNLENBQUM7QUFHcEMsT0FBTyxFQUFhLGtCQUFrQixFQUFFLHFCQUFxQixFQUFFLGlCQUFpQixFQUFFLE1BQU0sK0JBQStCLENBQUM7QUFFeEgsT0FBTyxFQUFFLHFCQUFxQixFQUFFLE1BQU0sMENBQTBDLENBQUM7Ozs7Ozs7Ozs7QUFxaENqRixNQUFNLE9BQU8sa0JBQWtCO0lBaUJuQjtJQUNBO0lBakJWLEtBQUssR0FBZ0IsRUFBRSxDQUFDO0lBQ3hCLFNBQVMsR0FBNkIsRUFBRSxDQUFDO0lBQ3pDLGlCQUFpQixHQUFHLENBQUMsQ0FBQztJQUN0QixhQUFhLEdBQWtCLFdBQVcsQ0FBQztJQUMzQyxXQUFXLEdBQUcsRUFBRSxDQUFDO0lBQ2pCLFNBQVMsR0FBYSxLQUFLLENBQUM7SUFDNUIsa0JBQWtCLEdBQUcsSUFBSSxDQUFDO0lBQzFCLGtCQUFrQixHQUFHLEtBQUssQ0FBQztJQUMzQixnQkFBZ0Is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Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0dBcVdUIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgQ29tcG9uZW50LCBPbkluaXQsIE9uRGVzdHJveSB9IGZyb20gJ0Bhbmd1bGFyL2NvcmUnO1xyXG5pbXBvcnQgeyBDb21tb25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9jb21tb24nO1xyXG5pbXBvcnQgeyBGb3Jtc01vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL2Zvcm1zJztcclxuaW1wb3J0IHsgTWF0SWNvbk1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL2ljb24nO1xyXG5pbXBvcnQgeyBNYXRCdXR0b25Nb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9idXR0b24nO1xyXG5pbXBvcnQgeyBNYXRSaXBwbGVNb2R1bGUgfSBmcm9tICdAYW5ndWxhci9tYXRlcmlhbC9jb3JlJztcclxuaW1wb3J0IHsgTWF0VG9vbHRpcE1vZHVsZSB9IGZyb20gJ0Bhbmd1bGFyL21hdGVyaWFsL3Rvb2x0aXAnO1xyXG5pbXBvcnQgeyBTdWJzY3JpcHRpb24gfSBmcm9tICdyeGpzJztcclxuaW1wb3J0IHsgTWVzc2FnaW5nU3RvcmVTZXJ2aWNlIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvbWVzc2FnaW5nLXN0b3JlLnNlcnZpY2UnO1xyXG5pbXBvcnQgeyBUaWNrZXROb3RpZmljYXRpb25TZXJ2aWNlIH0gZnJvbSAnLi4vLi4vc2VydmljZXMvdGlja2V0LW5vdGlmaWNhdGlvbi5zZXJ2aWNlJztcclxuaW1wb3J0IHsgSW5ib3hJdGVtLCBpc1Byb2plY3RDb250YWluZXIsIGlzUHJvamVjdENvbnZlcnNhdGlvbiwgaXNQcm9qZWN0U3ViZ3JvdXAgfSBmcm9tICcuLi8uLi9tb2RlbHMvbWVzc2FnaW5nLm1vZGVscyc7XHJcbmltcG9ydCB7IFRpY2tldE5vdGlmaWNhdGlvbkl0ZW0gfSBmcm9tICcuLi8uLi9tb2RlbHMvdGlja2V0LW5vdGlmaWNhdGlvbi5tb2RlbCc7XHJcbmltcG9ydCB7IFRpY2tldExvZ2dlckNvbXBvbmVudCB9IGZyb20gJy4uL3RpY2tldC1sb2dnZXIvdGlja2V0LWxvZ2dlci5jb21wb25lbnQnO1xyXG5cclxudHlwZSBJbmJveFRhYiA9ICdhbGwnIHwgJ2RpcmVjdCcgfCAnZ3JvdXBzJyB8ICdwcm9qZWN0cycgfCAndGlja2V0cycgfCAnc2V0dGluZ3MnO1xyXG50eXBlIFRpY2tldFNlY3Rpb24gPSAnYXZhaWxhYmxlJyB8ICdsb2cnO1xyXG5cclxuQENvbXBvbmVudCh7XHJcbiAgc2VsZWN0b3I6ICdhcHAtaW5ib3gtbGlzdCcsXHJcbiAgc3RhbmRhbG9uZTogdHJ1ZSxcclxuICBpbXBvcnRzOiBbQ29tbW9uTW9kdWxlLCBGb3Jtc01vZHVsZSwgTWF0SWNvbk1vZHVsZSwgTWF0QnV0dG9uTW9kdWxlLCBNYXRSaXBwbGVNb2R1bGUsIE1hdFRvb2x0aXBNb2R1bGUsIFRpY2tldExvZ2dlckNvbXBvbmVudF0sXHJcbiAgdGVtcGxhdGU6IGBcclxuICAgIDxkaXYgY2xhc3M9XCJpbmJveC1jb250YWluZXJcIj5cclxuICAgICAgPGRpdiAqbmdJZj1cImFjdGl2ZVRhYiAhPT0gJ3NldHRpbmdzJyAmJiBhY3RpdmVUYWIgIT09ICd0aWNrZXRzJ1wiIGNsYXNzPVwic2VhcmNoLWJhclwiPlxyXG4gICAgICAgIDxtYXQtaWNvbiBjbGFzcz1cInNlYXJjaC1pY29uXCI+c2VhcmNoPC9tYXQtaWNvbj5cclxuICAgICAgICA8aW5wdXRcclxuICAgICAgICAgIHR5cGU9XCJ0ZXh0XCJcclxuICAgICAgICAgIFsobmdNb2RlbCldPVwic2VhcmNoUXVlcnlcIlxyXG4gICAgICAgICAgcGxhY2Vob2xkZXI9XCJTZWFyY2ggY29udmVyc2F0aW9ucy4uLlwiXHJcbiAgICAgICAgICBjbGFzcz1cInNlYXJjaC1pbnB1dFwiXHJcbiAgICAgICAgLz5cclxuICAgICAgPC9kaXY+XHJcblxyXG4gICAgICA8ZGl2IGNsYXNzPVwiY29udmVyc2F0aW9uLWxpc3RcIj5cclxuICAgICAgICA8bmctY29udGFpbmVyICpuZ0lmPVwiYWN0aXZlVGFiID09PSAndGlja2V0cydcIj5cclxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtc2VjdGlvbi10YWJzXCIgcm9sZT1cInRhYmxpc3RcIiBhcmlhLWxhYmVsPVwiVGlja2V0IHZpZXdzXCI+XHJcbiAgICAgICAgICAgIDxidXR0b25cclxuICAgICAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcclxuICAgICAgICAgICAgICBjbGFzcz1cInRpY2tldC1zZWN0aW9uLXRhYlwiXHJcbiAgICAgICAgICAgICAgW2NsYXNzLmFjdGl2ZV09XCJ0aWNrZXRTZWN0aW9uID09PSAnYXZhaWxhYmxlJ1wiXHJcbiAgICAgICAgICAgICAgKGNsaWNrKT1cInNob3dBdmFpbGFibGVUaWNrZXRzKClcIlxyXG4gICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgPG1hdC1pY29uPmNvbmZpcm1hdGlvbl9udW1iZXI8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgIE15IFRpY2tldHNcclxuICAgICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICAgIDxidXR0b25cclxuICAgICAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcclxuICAgICAgICAgICAgICBjbGFzcz1cInRpY2tldC1zZWN0aW9uLXRhYlwiXHJcbiAgICAgICAgICAgICAgW2NsYXNzLmFjdGl2ZV09XCJ0aWNrZXRTZWN0aW9uID09PSAnbG9nJ1wiXHJcbiAgICAgICAgICAgICAgKGNsaWNrKT1cInRpY2tldFNlY3Rpb24gPSAnbG9nJ1wiXHJcbiAgICAgICAgICAgID5cclxuICAgICAgICAgICAgICA8bWF0LWljb24+YWRkPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICBMb2cgYSB0aWNrZXRcclxuICAgICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgICA8YXBwLXRpY2tldC1sb2dnZXIgKm5nSWY9XCJ0aWNrZXRTZWN0aW9uID09PSAnbG9nJ1wiIChsb2dnZWQpPVwib25UaWNrZXRMb2dnZWQoKVwiPjwvYXBwLXRpY2tldC1sb2dnZXI+XHJcblxyXG4gICAgICAgICAgPG5nLWNvbnRhaW5lciAqbmdJZj1cInRpY2tldFNlY3Rpb24gPT09ICdhdmFpbGFibGUnXCI+XHJcbiAgICAgICAgICA8ZGl2XHJcbiAgICAgICAgICAgICpuZ0Zvcj1cImxldCB0aWNrZXQgb2Ygb3JkZXJlZFRpY2tldHNcIlxyXG4gICAgICAgICAgICBjbGFzcz1cInRpY2tldC1pdGVtXCJcclxuICAgICAgICAgICAgW2NsYXNzLnVuc2Vlbl09XCIhdGlja2V0LmlzX3NlZW5cIlxyXG4gICAgICAgICAgPlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidGlja2V0LWl0ZW0taGVhZGVyXCI+XHJcbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtcmVmXCI+e3sgdGlja2V0LnRpY2tldF9yZWYgfX08L3NwYW4+XHJcbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtbmV3XCIgKm5nSWY9XCIhdGlja2V0LmlzX3NlZW5cIj5OZXc8L3NwYW4+XHJcbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aWNrZXQtc3RhdHVzXCIgW2F0dHIuZGF0YS1zdGF0dXNdPVwidGlja2V0LnRpY2tldF9zdGF0dXNcIj57eyB0aWNrZXQudGlja2V0X3N0YXR1cyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaXRlbS1ib2R5XCI+XHJcbiAgICAgICAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtdHlwZVwiPnt7IHRpY2tldC50eXBlIH19PG5nLWNvbnRhaW5lciAqbmdJZj1cInRpY2tldC50eXBlX2RldGFpbFwiPiDigJQge3sgdGlja2V0LnR5cGVfZGV0YWlsIH19PC9uZy1jb250YWluZXI+PC9wPlxyXG4gICAgICAgICAgICAgIDxwIGNsYXNzPVwidGlja2V0LW1ldGFcIiAqbmdJZj1cInRpY2tldC51c2VyX3JlcXVlc3RlZFwiPlJlcXVlc3RlZCBieSB7eyB0aWNrZXQudXNlcl9yZXF1ZXN0ZWQgfX08L3A+XHJcbiAgICAgICAgICAgICAgPHAgY2xhc3M9XCJ0aWNrZXQtbWV0YVwiICpuZ0lmPVwidGlja2V0LmNyZWF0ZWRfYXRcIj57eyBmb3JtYXRUaWNrZXREYXRlKHRpY2tldC5jcmVhdGVkX2F0KSB9fTwvcD5cclxuICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0aWNrZXQtaXRlbS1hY3Rpb25zXCI+XHJcbiAgICAgICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ0aWNrZXQtYWN0aW9uLWJ0biB0aWNrZXQtYWN0aW9uLWJ0bi0tcHJpbWFyeVwiIChjbGljayk9XCJvcGVuVGlja2V0KHRpY2tldCwgJGV2ZW50KVwiPlxyXG4gICAgICAgICAgICAgICAgPG1hdC1pY29uPmZvcnVtPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICAgIE9wZW4gaW4gY2hhdFxyXG4gICAgICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwidGlja2V0LWFjdGlvbi1idG5cIiAoY2xpY2spPVwiZ29Ub1RpY2tldGluZ0Rhc2hib2FyZCgpOyAkZXZlbnQuc3RvcFByb3BhZ2F0aW9uKClcIj5cclxuICAgICAgICAgICAgICAgIDxtYXQtaWNvbj5vcGVuX2luX25ldzwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICBUYWtlIG1lIHRoZXJlXHJcbiAgICAgICAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICAgICAgICBjbGFzcz1cInRpY2tldC1hY3Rpb24tYnRuXCJcclxuICAgICAgICAgICAgICAgICpuZ0lmPVwiIXRpY2tldC5pc19zZWVuXCJcclxuICAgICAgICAgICAgICAgIChjbGljayk9XCJtYXJrVGlja2V0UmVhZCh0aWNrZXQpXCJcclxuICAgICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgICA8bWF0LWljb24+ZG9uZTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICBNYXJrIGFzIHJlYWRcclxuICAgICAgICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidGlja2V0LXVuc2Vlbi1kb3RcIiAqbmdJZj1cIiF0aWNrZXQuaXNfc2VlblwiPjwvc3Bhbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPC9uZy1jb250YWluZXI+XHJcbiAgICAgICAgPC9uZy1jb250YWluZXI+XHJcblxyXG4gICAgICAgIDxuZy1jb250YWluZXIgKm5nSWY9XCJhY3RpdmVUYWIgPT09ICdwcm9qZWN0cycgJiYgcHJvamVjdEdyb3Vwc0VuYWJsZWRcIj5cclxuICAgICAgICAgIDxkaXYgKm5nRm9yPVwibGV0IHByb2plY3Qgb2YgcHJvamVjdENvbnRhaW5lcnNcIiBjbGFzcz1cInByb2plY3QtY29udGFpbmVyXCI+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJwcm9qZWN0LWhlYWRlclwiIChjbGljayk9XCJ0b2dnbGVQcm9qZWN0KHByb2plY3QpXCI+XHJcbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImF2YXRhciBwcm9qZWN0LWF2YXRhclwiPlxyXG4gICAgICAgICAgICAgICAgPG1hdC1pY29uPndvcmtzcGFjZXM8L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjb252ZXJzYXRpb24taW5mb1wiPlxyXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImluZm8tdG9wXCI+XHJcbiAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY29udi1uYW1lXCI+e3sgcHJvamVjdC5uYW1lIHx8ICdQcm9qZWN0IEdyb3VwJyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgICAgICAgICAgIHR5cGU9XCJidXR0b25cIlxyXG4gICAgICAgICAgICAgICAgICAgIGNsYXNzPVwic3ViZ3JvdXAtY3JlYXRlXCJcclxuICAgICAgICAgICAgICAgICAgICAoY2xpY2spPVwiY3JlYXRlU3ViZ3JvdXAocHJvamVjdCwgJGV2ZW50KVwiXHJcbiAgICAgICAgICAgICAgICAgICAgbWF0VG9vbHRpcD1cIkNyZWF0ZSBzdWJncm91cFwiXHJcbiAgICAgICAgICAgICAgICAgICAgbWF0VG9vbHRpcFBvc2l0aW9uPVwiYWJvdmVcIlxyXG4gICAgICAgICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgICAgICAgPG1hdC1pY29uPmFkZDwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaW5mby1ib3R0b21cIj5cclxuICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjb252LXByZXZpZXdcIj57eyBwcm9qZWN0U3ViZ3JvdXBzKHByb2plY3QpLmxlbmd0aCB9fSBzdWJncm91cHt7IHByb2plY3RTdWJncm91cHMocHJvamVjdCkubGVuZ3RoID09PSAxID8gJycgOiAncycgfX08L3NwYW4+XHJcbiAgICAgICAgICAgICAgICAgIDxtYXQtaWNvbiBjbGFzcz1cImV4cGFuZC1pY29uXCI+e3sgaXNQcm9qZWN0RXhwYW5kZWQocHJvamVjdCkgPyAnZXhwYW5kX2xlc3MnIDogJ2V4cGFuZF9tb3JlJyB9fTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgPC9kaXY+XHJcblxyXG4gICAgICAgICAgICA8ZGl2ICpuZ0lmPVwiaXNQcm9qZWN0RXhwYW5kZWQocHJvamVjdClcIiBjbGFzcz1cInN1Ymdyb3VwLWxpc3RcIj5cclxuICAgICAgICAgICAgICA8ZGl2XHJcbiAgICAgICAgICAgICAgICAqbmdGb3I9XCJsZXQgaXRlbSBvZiBwcm9qZWN0U3ViZ3JvdXBzKHByb2plY3QpXCJcclxuICAgICAgICAgICAgICAgIGNsYXNzPVwiY29udmVyc2F0aW9uLWl0ZW0gc3ViZ3JvdXAtaXRlbVwiXHJcbiAgICAgICAgICAgICAgICBtYXRSaXBwbGVcclxuICAgICAgICAgICAgICAgIFtjbGFzcy5oYXMtdW5yZWFkXT1cIml0ZW0udW5yZWFkX2NvdW50ID4gMFwiXHJcbiAgICAgICAgICAgICAgICAoY2xpY2spPVwib3BlbkNvbnZlcnNhdGlvbihpdGVtKVwiXHJcbiAgICAgICAgICAgICAgICAoY29udGV4dG1lbnUpPVwib25Db250ZXh0TWVudSgkZXZlbnQsIGl0ZW0pXCJcclxuICAgICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiYXZhdGFyIHN1Ymdyb3VwLWF2YXRhclwiPlxyXG4gICAgICAgICAgICAgICAgICA8bWF0LWljb24+Zm9ydW08L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udmVyc2F0aW9uLWluZm9cIj5cclxuICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImluZm8tdG9wXCI+XHJcbiAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjb252LW5hbWVcIj57eyBpdGVtLm5hbWUgfHwgJ1N1Ymdyb3VwJyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNvbnYtdGltZVwiPnt7IGZvcm1hdFRpbWUoaXRlbS5sYXN0X21lc3NhZ2VfYXQpIH19PC9zcGFuPlxyXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImluZm8tYm90dG9tXCI+XHJcbiAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjb252LXByZXZpZXdcIj57eyBpdGVtLnN1Ymdyb3VwX3N1YmplY3QgfHwgaXRlbS5sYXN0X21lc3NhZ2VfcHJldmlldyB8fCAnTm8gbWVzc2FnZXMgeWV0JyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgICAgICAgICA8c3BhbiAqbmdJZj1cIml0ZW0udW5yZWFkX2NvdW50ID4gMFwiIGNsYXNzPVwidW5yZWFkLWJhZGdlXCI+XHJcbiAgICAgICAgICAgICAgICAgICAgICB7eyBpdGVtLnVucmVhZF9jb3VudCA+IDk5ID8gJzk5KycgOiBpdGVtLnVucmVhZF9jb3VudCB9fVxyXG4gICAgICAgICAgICAgICAgICAgIDwvc3Bhbj5cclxuICAgICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICA8ZGl2ICpuZ0lmPVwicHJvamVjdFN1Ymdyb3Vwcyhwcm9qZWN0KS5sZW5ndGggPT09IDBcIiBjbGFzcz1cImVtcHR5LXN1Ymdyb3Vwc1wiPlxyXG4gICAgICAgICAgICAgICAgTm8gc3ViZ3JvdXBzIHlldFxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvbmctY29udGFpbmVyPlxyXG5cclxuICAgICAgICA8bmctY29udGFpbmVyICpuZ0lmPVwiYWN0aXZlVGFiICE9PSAndGlja2V0cycgJiYgYWN0aXZlVGFiICE9PSAnc2V0dGluZ3MnICYmICEoYWN0aXZlVGFiID09PSAncHJvamVjdHMnICYmIHByb2plY3RHcm91cHNFbmFibGVkKVwiPlxyXG4gICAgICAgICAgPGRpdlxyXG4gICAgICAgICAgICAqbmdGb3I9XCJsZXQgaXRlbSBvZiBmaWx0ZXJlZEluYm94XCJcclxuICAgICAgICAgICAgY2xhc3M9XCJjb252ZXJzYXRpb24taXRlbVwiXHJcbiAgICAgICAgICAgIG1hdFJpcHBsZVxyXG4gICAgICAgICAgICBbY2xhc3MuaGFzLXVucmVhZF09XCJpdGVtLnVucmVhZF9jb3VudCA+IDBcIlxyXG4gICAgICAgICAgICAoY2xpY2spPVwib3BlbkNvbnZlcnNhdGlvbihpdGVtKVwiXHJcbiAgICAgICAgICAgIChjb250ZXh0bWVudSk9XCJvbkNvbnRleHRNZW51KCRldmVudCwgaXRlbSlcIlxyXG4gICAgICAgICAgPlxyXG4gICAgICAgICAgICA8ZGl2XHJcbiAgICAgICAgICAgICAgY2xhc3M9XCJhdmF0YXJcIlxyXG4gICAgICAgICAgICAgIFtjbGFzcy5ncm91cC1hdmF0YXJdPVwiaXRlbS5pc19ncm91cCAmJiAhaXNQcm9qZWN0KGl0ZW0pXCJcclxuICAgICAgICAgICAgICBbY2xhc3MucHJvamVjdC1hdmF0YXJdPVwiaXNQcm9qZWN0KGl0ZW0pXCJcclxuICAgICAgICAgICAgPlxyXG4gICAgICAgICAgICAgIDxtYXQtaWNvbj57eyBpc1Byb2plY3QoaXRlbSkgPyAnZm9ydW0nIDogaXRlbS5pc19ncm91cCA/ICdncm91cCcgOiAncGVyc29uJyB9fTwvbWF0LWljb24+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udmVyc2F0aW9uLWluZm9cIj5cclxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaW5mby10b3BcIj5cclxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY29udi1uYW1lXCI+e3sgaXRlbS5uYW1lIHx8ICdEaXJlY3QgTWVzc2FnZScgfX08L3NwYW4+XHJcbiAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNvbnYtdGltZVwiPnt7IGZvcm1hdFRpbWUoaXRlbS5sYXN0X21lc3NhZ2VfYXQpIH19PC9zcGFuPlxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJpbmZvLWJvdHRvbVwiPlxyXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjb252LXByZXZpZXdcIj57eyBpdGVtLnN1Ymdyb3VwX3N1YmplY3QgfHwgaXRlbS5sYXN0X21lc3NhZ2VfcHJldmlldyB8fCAnTm8gbWVzc2FnZXMgeWV0JyB9fTwvc3Bhbj5cclxuICAgICAgICAgICAgICAgIDxzcGFuXHJcbiAgICAgICAgICAgICAgICAgICpuZ0lmPVwiaXRlbS5oYXNfbWVudGlvblwiXHJcbiAgICAgICAgICAgICAgICAgIGNsYXNzPVwibWVudGlvbi1iYWRnZVwiXHJcbiAgICAgICAgICAgICAgICAgIG1hdFRvb2x0aXA9XCJZb3Ugd2VyZSBtZW50aW9uZWRcIlxyXG4gICAgICAgICAgICAgICAgICBtYXRUb29sdGlwUG9zaXRpb249XCJhYm92ZVwiXHJcbiAgICAgICAgICAgICAgICA+JiM2NDs8L3NwYW4+XHJcbiAgICAgICAgICAgICAgICA8c3BhbiAqbmdJZj1cIml0ZW0udW5yZWFkX2NvdW50ID4gMFwiIGNsYXNzPVwidW5yZWFkLWJhZGdlXCI+XHJcbiAgICAgICAgICAgICAgICAgIHt7IGl0ZW0udW5yZWFkX2NvdW50ID4gOTkgPyAnOTkrJyA6IGl0ZW0udW5yZWFkX2NvdW50IH19XHJcbiAgICAgICAgICAgICAgICA8L3NwYW4+XHJcbiAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPC9uZy1jb250YWluZXI+XHJcblxyXG4gICAgICAgIDxkaXYgKm5nSWY9XCJzaG93RW1wdHlTdGF0ZVwiIGNsYXNzPVwiZW1wdHktc3RhdGVcIj5cclxuICAgICAgICAgIDxtYXQtaWNvbj57eyBlbXB0eVN0YXRlSWNvbiB9fTwvbWF0LWljb24+XHJcbiAgICAgICAgICA8cD57eyBlbXB0eVN0YXRlVGV4dCB9fTwvcD5cclxuICAgICAgICAgIDxidXR0b24gKm5nSWY9XCIhc2VhcmNoUXVlcnkgJiYgYWN0aXZlVGFiICE9PSAnZ3JvdXBzJyAmJiBhY3RpdmVUYWIgIT09ICdwcm9qZWN0cycgJiYgYWN0aXZlVGFiICE9PSAndGlja2V0cydcIiBtYXQtc3Ryb2tlZC1idXR0b24gY29sb3I9XCJwcmltYXJ5XCIgKGNsaWNrKT1cIm9uTmV3Q29udmVyc2F0aW9uKClcIj5cclxuICAgICAgICAgICAgU3RhcnQgYSBjb252ZXJzYXRpb25cclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgICAgPGJ1dHRvbiAqbmdJZj1cIiFzZWFyY2hRdWVyeSAmJiBhY3RpdmVUYWIgPT09ICdncm91cHMnXCIgbWF0LXN0cm9rZWQtYnV0dG9uIGNvbG9yPVwicHJpbWFyeVwiIChjbGljayk9XCJvbkNyZWF0ZUdyb3VwKClcIj5cclxuICAgICAgICAgICAgQ3JlYXRlIGEgZ3JvdXBcclxuICAgICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICA8ZGl2ICpuZ0lmPVwiYWN0aXZlVGFiID09PSAnc2V0dGluZ3MnXCIgY2xhc3M9XCJzZXR0aW5ncy1wYW5lbFwiPlxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cInNldHRpbmdzLWNhcmRcIj5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInNldHRpbmdzLWhlYWRlclwiPlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJzZXR0aW5ncy1pY29uXCI+XHJcbiAgICAgICAgICAgICAgICA8bWF0LWljb24+e3sgbm90aWZpY2F0aW9uc011dGVkIHx8IG5vdGlmaWNhdGlvblZvbHVtZSA8PSAwID8gJ3ZvbHVtZV9vZmYnIDogJ3ZvbHVtZV91cCcgfX08L21hdC1pY29uPlxyXG4gICAgICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICAgICAgIDxkaXY+XHJcbiAgICAgICAgICAgICAgICA8aDQ+Tm90aWZpY2F0aW9uIFNvdW5kPC9oND5cclxuICAgICAgICAgICAgICAgIDxwPkNvbnRyb2wgbWVzc2FnZSBhbGVydHMgZm9yIHRoaXMgYnJvd3Nlci48L3A+XHJcbiAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgICAgIHR5cGU9XCJidXR0b25cIlxyXG4gICAgICAgICAgICAgIG1hdC1zdHJva2VkLWJ1dHRvblxyXG4gICAgICAgICAgICAgIGNsYXNzPVwic2V0dGluZ3MtdG9nZ2xlXCJcclxuICAgICAgICAgICAgICAoY2xpY2spPVwidG9nZ2xlTm90aWZpY2F0aW9uc011dGVkKClcIlxyXG4gICAgICAgICAgICA+XHJcbiAgICAgICAgICAgICAgPG1hdC1pY29uPnt7IG5vdGlmaWNhdGlvbnNNdXRlZCA/ICd2b2x1bWVfdXAnIDogJ3ZvbHVtZV9vZmYnIH19PC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICB7eyBub3RpZmljYXRpb25zTXV0ZWQgPyAnVW5tdXRlIG5vdGlmaWNhdGlvbnMnIDogJ011dGUgbm90aWZpY2F0aW9ucycgfX1cclxuICAgICAgICAgICAgPC9idXR0b24+XHJcblxyXG4gICAgICAgICAgICA8bGFiZWwgY2xhc3M9XCJ2b2x1bWUtbGFiZWxcIiBmb3I9XCJtZXNzYWdpbmctdm9sdW1lLXNsaWRlclwiPlxyXG4gICAgICAgICAgICAgIFZvbHVtZVxyXG4gICAgICAgICAgICAgIDxzcGFuPnt7IChub3RpZmljYXRpb25Wb2x1bWUgKiAxMDApIHwgbnVtYmVyOicxLjAtMCcgfX0lPC9zcGFuPlxyXG4gICAgICAgICAgICA8L2xhYmVsPlxyXG4gICAgICAgICAgICA8aW5wdXRcclxuICAgICAgICAgICAgICBpZD1cIm1lc3NhZ2luZy12b2x1bWUtc2xpZGVyXCJcclxuICAgICAgICAgICAgICB0eXBlPVwicmFuZ2VcIlxyXG4gICAgICAgICAgICAgIG1pbj1cIjBcIlxyXG4gICAgICAgICAgICAgIG1heD1cIjFcIlxyXG4gICAgICAgICAgICAgIHN0ZXA9XCIwLjA1XCJcclxuICAgICAgICAgICAgICBjbGFzcz1cInNldHRpbmdzLXZvbHVtZVwiXHJcbiAgICAgICAgICAgICAgWyhuZ01vZGVsKV09XCJub3RpZmljYXRpb25Wb2x1bWVcIlxyXG4gICAgICAgICAgICAgIChuZ01vZGVsQ2hhbmdlKT1cIm9uTm90aWZpY2F0aW9uVm9sdW1lQ2hhbmdlKCRldmVudClcIlxyXG4gICAgICAgICAgICAgIChjaGFuZ2UpPVwicHJldmlld05vdGlmaWNhdGlvblNvdW5kKClcIlxyXG4gICAgICAgICAgICAvPlxyXG4gICAgICAgICAgPC9kaXY+XHJcblxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cInNldHRpbmdzLWNhcmRcIj5cclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInNldHRpbmdzLWhlYWRlclwiPlxyXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJzZXR0aW5ncy1pY29uIGRpc3BsYXktaWNvblwiPlxyXG4gICAgICAgICAgICAgICAgPG1hdC1pY29uPnRleHRfZmllbGRzPC9tYXQtaWNvbj5cclxuICAgICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICAgICAgICA8ZGl2PlxyXG4gICAgICAgICAgICAgICAgPGg0PkRpc3BsYXkgU2l6ZTwvaDQ+XHJcbiAgICAgICAgICAgICAgICA8cD5BZGp1c3QgbWVzc2FnZSB0ZXh0IGFuZCBwcm9ncmFtbWluZyBibG9jayBzaXplcy48L3A+XHJcbiAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgIDwvZGl2PlxyXG5cclxuICAgICAgICAgICAgPGxhYmVsIGNsYXNzPVwidm9sdW1lLWxhYmVsXCIgZm9yPVwibWVzc2FnaW5nLW1lc3NhZ2Utc2l6ZS1zbGlkZXJcIj5cclxuICAgICAgICAgICAgICBNZXNzYWdlIHNpemVcclxuICAgICAgICAgICAgICA8c3Bhbj57eyAobWVzc2FnZVRleHRTY2FsZSAqIDEwMCkgfCBudW1iZXI6JzEuMC0wJyB9fSU8L3NwYW4+XHJcbiAgICAgICAgICAgIDwvbGFiZWw+XHJcbiAgICAgICAgICAgIDxpbnB1dFxyXG4gICAgICAgICAgICAgIGlkPVwibWVzc2FnaW5nLW1lc3NhZ2Utc2l6ZS1zbGlkZXJcIlxyXG4gICAgICAgICAgICAgIHR5cGU9XCJyYW5nZVwiXHJcbiAgICAgICAgICAgICAgbWluPVwiMC44XCJcclxuICAgICAgICAgICAgICBtYXg9XCIxLjVcIlxyXG4gICAgICAgICAgICAgIHN0ZXA9XCIwLjA1XCJcclxuICAgICAgICAgICAgICBjbGFzcz1cInNldHRpbmdzLXZvbHVtZVwiXHJcbiAgICAgICAgICAgICAgWyhuZ01vZGVsKV09XCJtZXNzYWdlVGV4dFNjYWxlXCJcclxuICAgICAgICAgICAgICAobmdNb2RlbENoYW5nZSk9XCJvbk1lc3NhZ2VUZXh0U2NhbGVDaGFuZ2UoJGV2ZW50KVwiXHJcbiAgICAgICAgICAgIC8+XHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJzZXR0aW5ncy1wcmV2aWV3IG1lc3NhZ2UtcHJldmlld1wiIFtzdHlsZS5mb250LXNpemUucHhdPVwiMTMgKiBtZXNzYWdlVGV4dFNjYWxlXCI+XHJcbiAgICAgICAgICAgICAgVGhpcyBpcyBob3cgbm9ybWFsIG1lc3NhZ2UgdGV4dCB3aWxsIGFwcGVhciBpbiBjaGF0LlxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuXHJcbiAgICAgICAgICAgIDxsYWJlbCBjbGFzcz1cInZvbHVtZS1sYWJlbFwiIGZvcj1cIm1lc3NhZ2luZy1jb2RlLXNpemUtc2xpZGVyXCI+XHJcbiAgICAgICAgICAgICAgUHJvZ3JhbW1pbmcgc2l6ZVxyXG4gICAgICAgICAgICAgIDxzcGFuPnt7IChjb2RlVGV4dFNjYWxlICogMTAwKSB8IG51bWJlcjonMS4wLTAnIH19JTwvc3Bhbj5cclxuICAgICAgICAgICAgPC9sYWJlbD5cclxuICAgICAgICAgICAgPGlucHV0XHJcbiAgICAgICAgICAgICAgaWQ9XCJtZXNzYWdpbmctY29kZS1zaXplLXNsaWRlclwiXHJcbiAgICAgICAgICAgICAgdHlwZT1cInJhbmdlXCJcclxuICAgICAgICAgICAgICBtaW49XCIwLjhcIlxyXG4gICAgICAgICAgICAgIG1heD1cIjEuNVwiXHJcbiAgICAgICAgICAgICAgc3RlcD1cIjAuMDVcIlxyXG4gICAgICAgICAgICAgIGNsYXNzPVwic2V0dGluZ3Mtdm9sdW1lXCJcclxuICAgICAgICAgICAgICBbKG5nTW9kZWwpXT1cImNvZGVUZXh0U2NhbGVcIlxyXG4gICAgICAgICAgICAgIChuZ01vZGVsQ2hhbmdlKT1cIm9uQ29kZVRleHRTY2FsZUNoYW5nZSgkZXZlbnQpXCJcclxuICAgICAgICAgICAgLz5cclxuICAgICAgICAgICAgPHByZSBjbGFzcz1cInNldHRpbmdzLXByZXZpZXcgY29kZS1wcmV2aWV3XCIgW3N0eWxlLmZvbnQtc2l6ZS5weF09XCIxMiAqIGNvZGVUZXh0U2NhbGVcIj48Y29kZT5TRUxFQ1QgdGlja2V0X3JlZiwgc3RhdHVzXHJcbkZST00gbG9nZ2luZy50aWNrZXRcclxuV0hFUkUgc3RhdHVzID0gJ09wZW4nOzwvY29kZT48L3ByZT5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDxkaXYgY2xhc3M9XCJpbmJveC10YWJzXCIgcm9sZT1cInRhYmxpc3RcIiBhcmlhLWxhYmVsPVwiQ29udmVyc2F0aW9uIGZpbHRlcnNcIiBbc3R5bGUuLS10YWItY291bnRdPVwidmlzaWJsZVRhYkNvdW50XCI+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICBjbGFzcz1cImluYm94LXRhYlwiXHJcbiAgICAgICAgICBbY2xhc3MuYWN0aXZlXT1cImFjdGl2ZVRhYiA9PT0gJ2FsbCdcIlxyXG4gICAgICAgICAgKGNsaWNrKT1cInNldEFjdGl2ZVRhYignYWxsJylcIlxyXG4gICAgICAgICAgbWF0VG9vbHRpcD1cIkFsbFwiXHJcbiAgICAgICAgICBtYXRUb29sdGlwUG9zaXRpb249XCJhYm92ZVwiXHJcbiAgICAgICAgPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmZvcnVtPC9tYXQtaWNvbj5cclxuICAgICAgICAgIDxzcGFuICpuZ0lmPVwibWVzc2FnZVVucmVhZENvdW50ID4gMFwiIGNsYXNzPVwidGFiLWJhZGdlXCI+e3sgbWVzc2FnZVVucmVhZENvdW50ID4gOSA/ICc5KycgOiBtZXNzYWdlVW5yZWFkQ291bnQgfX08L3NwYW4+XHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICBjbGFzcz1cImluYm94LXRhYlwiXHJcbiAgICAgICAgICBbY2xhc3MuYWN0aXZlXT1cImFjdGl2ZVRhYiA9PT0gJ2RpcmVjdCdcIlxyXG4gICAgICAgICAgKGNsaWNrKT1cInNldEFjdGl2ZVRhYignZGlyZWN0JylcIlxyXG4gICAgICAgICAgbWF0VG9vbHRpcD1cIkNoYXRzXCJcclxuICAgICAgICAgIG1hdFRvb2x0aXBQb3NpdGlvbj1cImFib3ZlXCJcclxuICAgICAgICA+XHJcbiAgICAgICAgICA8bWF0LWljb24+Y2hhdDwvbWF0LWljb24+XHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXHJcbiAgICAgICAgICBjbGFzcz1cImluYm94LXRhYlwiXHJcbiAgICAgICAgICBbY2xhc3MuYWN0aXZlXT1cImFjdGl2ZVRhYiA9PT0gJ2dyb3VwcydcIlxyXG4gICAgICAgICAgKGNsaWNrKT1cInNldEFjdGl2ZVRhYignZ3JvdXBzJylcIlxyXG4gICAgICAgICAgbWF0VG9vbHRpcD1cIkdyb3Vwc1wiXHJcbiAgICAgICAgICBtYXRUb29sdGlwUG9zaXRpb249XCJhYm92ZVwiXHJcbiAgICAgICAgPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmdyb3VwczwvbWF0LWljb24+XHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgKm5nSWY9XCJwcm9qZWN0R3JvdXBzRW5hYmxlZFwiXHJcbiAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcclxuICAgICAgICAgIGNsYXNzPVwiaW5ib3gtdGFiXCJcclxuICAgICAgICAgIFtjbGFzcy5hY3RpdmVdPVwiYWN0aXZlVGFiID09PSAncHJvamVjdHMnXCJcclxuICAgICAgICAgIChjbGljayk9XCJzZXRBY3RpdmVUYWIoJ3Byb2plY3RzJylcIlxyXG4gICAgICAgICAgbWF0VG9vbHRpcD1cIlByb2plY3RzXCJcclxuICAgICAgICAgIG1hdFRvb2x0aXBQb3NpdGlvbj1cImFib3ZlXCJcclxuICAgICAgICA+XHJcbiAgICAgICAgICA8bWF0LWljb24+d29ya3NwYWNlczwvbWF0LWljb24+XHJcbiAgICAgICAgPC9idXR0b24+XHJcbiAgICAgICAgPGJ1dHRvblxyXG4gICAgICAgICAgKm5nSWY9XCJ0aWNrZXRzVGFiVmlzaWJsZVwiXHJcbiAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcclxuICAgICAgICAgIGNsYXNzPVwiaW5ib3gtdGFiIGluYm94LXRhYi0tdGlja2V0c1wiXHJcbiAgICAgICAgICBbY2xhc3MuYWN0aXZlXT1cImFjdGl2ZVRhYiA9PT0gJ3RpY2tldHMnXCJcclxuICAgICAgICAgIChjbGljayk9XCJzZXRBY3RpdmVUYWIoJ3RpY2tldHMnKVwiXHJcbiAgICAgICAgICBtYXRUb29sdGlwPVwiVGlja2V0c1wiXHJcbiAgICAgICAgICBtYXRUb29sdGlwUG9zaXRpb249XCJhYm92ZVwiXHJcbiAgICAgICAgPlxyXG4gICAgICAgICAgPG1hdC1pY29uPmNvbmZpcm1hdGlvbl9udW1iZXI8L21hdC1pY29uPlxyXG4gICAgICAgICAgPHNwYW4gKm5nSWY9XCJ0aWNrZXRVbnNlZW5Db3VudCA+IDBcIiBjbGFzcz1cInRhYi1iYWRnZVwiPnt7IHRpY2tldFVuc2VlbkNvdW50ID4gOSA/ICc5KycgOiB0aWNrZXRVbnNlZW5Db3VudCB9fTwvc3Bhbj5cclxuICAgICAgICA8L2J1dHRvbj5cclxuICAgICAgICA8YnV0dG9uXHJcbiAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcclxuICAgICAgICAgIGNsYXNzPVwiaW5ib3gtdGFiXCJcclxuICAgICAgICAgIFtjbGFzcy5hY3RpdmVdPVwiYWN0aXZlVGFiID09PSAnc2V0dGluZ3MnXCJcclxuICAgICAgICAgIChjbGljayk9XCJzZXRBY3RpdmVUYWIoJ3NldHRpbmdzJylcIlxyXG4gICAgICAgICAgbWF0VG9vbHRpcD1cIlNldHRpbmdzXCJcclxuICAgICAgICAgIG1hdFRvb2x0aXBQb3NpdGlvbj1cImFib3ZlXCJcclxuICAgICAgICA+XHJcbiAgICAgICAgICA8bWF0LWljb24+c2V0dGluZ3M8L21hdC1pY29uPlxyXG4gICAgICAgIDwvYnV0dG9uPlxyXG4gICAgICA8L2Rpdj5cclxuXHJcbiAgICAgIDwhLS0gQ29udGV4dCBNZW51IC0tPlxyXG4gICAgICA8ZGl2XHJcbiAgICAgICAgKm5nSWY9XCJjb250ZXh0TWVudVwiXHJcbiAgICAgICAgY2xhc3M9XCJjb250ZXh0LW1lbnVcIlxyXG4gICAgICAgIFtzdHlsZS50b3AucHhdPVwiY29udGV4dE1lbnUueVwiXHJcbiAgICAgICAgW3N0eWxlLmxlZnQucHhdPVwiY29udGV4dE1lbnUueFwiXHJcbiAgICAgID5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwiY3R4LWl0ZW1cIiAoY2xpY2spPVwiY2xlYXJDaGF0KClcIj5cclxuICAgICAgICAgIDxtYXQtaWNvbj5jbGVhbmluZ19zZXJ2aWNlczwvbWF0LWljb24+XHJcbiAgICAgICAgICA8c3Bhbj5DbGVhciBjb252ZXJzYXRpb248L3NwYW4+XHJcbiAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImN0eC1pdGVtIGN0eC1kYW5nZXJcIiAoY2xpY2spPVwiZGVsZXRlQ2hhdCgpXCI+XHJcbiAgICAgICAgICA8bWF0LWljb24+e3sgY29udGV4dE1lbnUuaXRlbS5pc19ncm91cCA/ICdsb2dvdXQnIDogJ2RlbGV0ZScgfX08L21hdC1pY29uPlxyXG4gICAgICAgICAgPHNwYW4+e3sgY29udGV4dE1lbnUuaXRlbS5pc19ncm91cCA/ICdFeGl0IGdyb3VwJyA6ICdEZWxldGUgY29udmVyc2F0aW9uJyB9fTwvc3Bhbj5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgPC9kaXY+XHJcbiAgICAgIDxkaXYgKm5nSWY9XCJjb250ZXh0TWVudVwiIGNsYXNzPVwiY3R4LWJhY2tkcm9wXCIgKGNsaWNrKT1cImNsb3NlQ29udGV4dE1lbnUoKVwiPjwvZGl2PlxyXG4gICAgPC9kaXY+XHJcbiAgYCxcclxuICBzdHlsZXM6IFtgXHJcbiAgICAuaW5ib3gtY29udGFpbmVyIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgaGVpZ2h0OiAxMDAlO1xyXG4gICAgICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDtcclxuICAgICAgY29udGFpbmVyLXR5cGU6IGlubGluZS1zaXplO1xyXG4gICAgfVxyXG5cclxuICAgIC5zZWFyY2gtYmFyIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgbWFyZ2luOiA4cHggMTZweDtcclxuICAgICAgcGFkZGluZzogOHB4IDEycHg7XHJcbiAgICAgIGJhY2tncm91bmQ6IHRyYW5zcGFyZW50O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiAxMHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5zZWFyY2gtaWNvbiB7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNyk7XHJcbiAgICAgIGZvbnQtc2l6ZTogMThweDtcclxuICAgICAgd2lkdGg6IDIwcHg7XHJcbiAgICAgIGhlaWdodDogMjBweDtcclxuICAgICAgbWFyZ2luLXJpZ2h0OiA4cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnNlYXJjaC1pbnB1dCB7XHJcbiAgICAgIGZsZXg6IDE7XHJcbiAgICAgIGJvcmRlcjogbm9uZTtcclxuICAgICAgb3V0bGluZTogbm9uZTtcclxuICAgICAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTRweDtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICB9XHJcblxyXG4gICAgLnNlYXJjaC1pbnB1dDo6cGxhY2Vob2xkZXIge1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjYpO1xyXG4gICAgfVxyXG5cclxuICAgIC5pbmJveC10YWJzIHtcclxuICAgICAgZGlzcGxheTogZ3JpZDtcclxuICAgICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQodmFyKC0tdGFiLWNvdW50LCA1KSwgbWlubWF4KDAsIDFmcikpO1xyXG4gICAgICBnYXA6IDVweDtcclxuICAgICAgcGFkZGluZzogMTBweCAxNnB4IDEycHg7XHJcbiAgICAgIGJvcmRlci10b3A6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMSk7XHJcbiAgICAgIGZsZXgtc2hyaW5rOiAwO1xyXG4gICAgfVxyXG5cclxuICAgIC5pbmJveC10YWIge1xyXG4gICAgICBwb3NpdGlvbjogcmVsYXRpdmU7XHJcbiAgICB9XHJcblxyXG4gICAgLnRhYi1iYWRnZSB7XHJcbiAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTtcclxuICAgICAgdG9wOiAtNnB4O1xyXG4gICAgICByaWdodDogLTJweDtcclxuICAgICAgbWluLXdpZHRoOiAxNHB4O1xyXG4gICAgICBoZWlnaHQ6IDE0cHg7XHJcbiAgICAgIHBhZGRpbmc6IDAgM3B4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA3cHg7XHJcbiAgICAgIGJhY2tncm91bmQ6ICNlZjQ0NDQ7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgICBmb250LXNpemU6IDlweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDE0cHg7XHJcbiAgICAgIHRleHQtYWxpZ246IGNlbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LXNlY3Rpb24tdGFicyB7XHJcbiAgICAgIGRpc3BsYXk6IGdyaWQ7XHJcbiAgICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogMWZyIDFmcjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICAgIG1hcmdpbjogMTBweCAxMnB4IDRweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LXNlY3Rpb24tdGFiIHtcclxuICAgICAgZGlzcGxheTogaW5saW5lLWZsZXg7XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBnYXA6IDRweDtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgICBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTYpO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDYpO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjc4KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOHB4O1xyXG4gICAgICBwYWRkaW5nOiA3cHggOHB4O1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGZvbnQtd2VpZ2h0OiA3MDA7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LXNlY3Rpb24tdGFiIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAxNXB4O1xyXG4gICAgICB3aWR0aDogMTVweDtcclxuICAgICAgaGVpZ2h0OiAxNXB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtc2VjdGlvbi10YWIuYWN0aXZlIHtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC40KTtcclxuICAgICAgYm9yZGVyLWNvbG9yOiByZ2JhKDEyNywgMTgwLCAyNTUsIDAuNSk7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtaXRlbSB7XHJcbiAgICAgIHBvc2l0aW9uOiByZWxhdGl2ZTtcclxuICAgICAgbWFyZ2luOiA4cHggMTJweDtcclxuICAgICAgcGFkZGluZzogMTJweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjEyKTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA0KTtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWl0ZW0udW5zZWVuIHtcclxuICAgICAgYm9yZGVyLWNvbG9yOiAjN2ZiNGZmO1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI2LCA5NSwgMTY4LCAwLjI4KTtcclxuICAgICAgYm94LXNoYWRvdzogaW5zZXQgM3B4IDAgMCAjNjBhNWZhO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtbmV3IHtcclxuICAgICAgbWFyZ2luLXJpZ2h0OiBhdXRvO1xyXG4gICAgICBtYXJnaW4tbGVmdDogOHB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjZWY0NDQ0O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogOTk5cHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTBweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDgwMDtcclxuICAgICAgbGV0dGVyLXNwYWNpbmc6IDAuMDRlbTtcclxuICAgICAgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTtcclxuICAgICAgcGFkZGluZzogMnB4IDdweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWl0ZW0taGVhZGVyIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuO1xyXG4gICAgICBnYXA6IDhweDtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtcmVmIHtcclxuICAgICAgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgICAgZm9udC1zaXplOiAxM3B4O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LXN0YXR1cyB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTBweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDYwMDtcclxuICAgICAgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTtcclxuICAgICAgbGV0dGVyLXNwYWNpbmc6IDAuMDNlbTtcclxuICAgICAgcGFkZGluZzogMnB4IDZweDtcclxuICAgICAgYm9yZGVyLXJhZGl1czogNHB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTIpO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjg1KTtcclxuICAgICAgd2hpdGUtc3BhY2U6IG5vd3JhcDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWl0ZW0tYm9keSB7XHJcbiAgICAgIG1hcmdpbi1ib3R0b206IDEwcHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC10eXBlIHtcclxuICAgICAgbWFyZ2luOiAwIDAgNHB4O1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuOSk7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1tZXRhIHtcclxuICAgICAgbWFyZ2luOiAwO1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNjUpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtaXRlbS1hY3Rpb25zIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC13cmFwOiB3cmFwO1xyXG4gICAgICBnYXA6IDZweDtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWFjdGlvbi1idG4ge1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA0cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4yKTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA4KTtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC45KTtcclxuICAgICAgYm9yZGVyLXJhZGl1czogNnB4O1xyXG4gICAgICBwYWRkaW5nOiA1cHggOHB4O1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGZvbnQtd2VpZ2h0OiA2MDA7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWFjdGlvbi1idG4gbWF0LWljb24ge1xyXG4gICAgICBmb250LXNpemU6IDE0cHg7XHJcbiAgICAgIHdpZHRoOiAxNHB4O1xyXG4gICAgICBoZWlnaHQ6IDE0cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnRpY2tldC1hY3Rpb24tYnRuLS1wcmltYXJ5IHtcclxuICAgICAgYm9yZGVyLWNvbG9yOiByZ2JhKDEyNywgMTgwLCAyNTUsIDAuNSk7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMzUpO1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgIH1cclxuXHJcbiAgICAudGlja2V0LWFjdGlvbi1idG46aG92ZXIge1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMTQpO1xyXG4gICAgfVxyXG5cclxuICAgIC50aWNrZXQtdW5zZWVuLWRvdCB7XHJcbiAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTtcclxuICAgICAgdG9wOiAxMHB4O1xyXG4gICAgICBsZWZ0OiA2cHg7XHJcbiAgICAgIHdpZHRoOiA2cHg7XHJcbiAgICAgIGhlaWdodDogNnB4O1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA1MCU7XHJcbiAgICAgIGJhY2tncm91bmQ6ICM2MGE1ZmE7XHJcbiAgICB9XHJcblxyXG4gICAgLmluYm94LXRhYiB7XHJcbiAgICAgIG1pbi13aWR0aDogMDtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjE0KTtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA2KTtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC43Mik7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDk5OXB4O1xyXG4gICAgICBwYWRkaW5nOiA2cHggNHB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgICBjdXJzb3I6IHBvaW50ZXI7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgdHJhbnNpdGlvbjogYmFja2dyb3VuZCAwLjE1cywgYm9yZGVyLWNvbG9yIDAuMTVzLCBjb2xvciAwLjE1cztcclxuICAgIH1cclxuXHJcbiAgICAuaW5ib3gtdGFiIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiBjbGFtcCgxN3B4LCA2Y3F3LCAyMXB4KTtcclxuICAgICAgd2lkdGg6IGNsYW1wKDE3cHgsIDZjcXcsIDIxcHgpO1xyXG4gICAgICBoZWlnaHQ6IGNsYW1wKDE3cHgsIDZjcXcsIDIxcHgpO1xyXG4gICAgICBsaW5lLWhlaWdodDogY2xhbXAoMTdweCwgNmNxdywgMjFweCk7XHJcbiAgICB9XHJcblxyXG4gICAgLmluYm94LXRhYjpob3ZlciB7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xMik7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgfVxyXG5cclxuICAgIC5pbmJveC10YWIuYWN0aXZlIHtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNiwgOTUsIDE2OCwgMC4zNSk7XHJcbiAgICAgIGJvcmRlci1jb2xvcjogcmdiYSgxMjcsIDE4MCwgMjU1LCAwLjQ1KTtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICB9XHJcblxyXG4gICAgQGNvbnRhaW5lciAobWF4LXdpZHRoOiAzMzBweCkge1xyXG4gICAgICAuaW5ib3gtdGFicyB7XHJcbiAgICAgICAgZ2FwOiAzcHg7XHJcbiAgICAgICAgcGFkZGluZzogOHB4IDhweCAxMHB4O1xyXG4gICAgICB9XHJcblxyXG4gICAgICAuaW5ib3gtdGFiIHtcclxuICAgICAgICBwYWRkaW5nOiA2cHggMnB4O1xyXG4gICAgICAgIGxldHRlci1zcGFjaW5nOiAtMC4ycHg7XHJcbiAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBAY29udGFpbmVyIChtYXgtd2lkdGg6IDI4MHB4KSB7XHJcbiAgICAgIC5pbmJveC10YWJzIHtcclxuICAgICAgICBnYXA6IDJweDtcclxuICAgICAgICBwYWRkaW5nLWxlZnQ6IDZweDtcclxuICAgICAgICBwYWRkaW5nLXJpZ2h0OiA2cHg7XHJcbiAgICAgIH1cclxuXHJcbiAgICAgIC5pbmJveC10YWIge1xyXG4gICAgICAgIGZvbnQtc2l6ZTogOC41cHg7XHJcbiAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAuY29udmVyc2F0aW9uLWxpc3Qge1xyXG4gICAgICBmbGV4OiAxO1xyXG4gICAgICBvdmVyZmxvdy15OiBhdXRvO1xyXG4gICAgICBzY3JvbGxiYXItd2lkdGg6IG5vbmU7XHJcbiAgICAgIC1tcy1vdmVyZmxvdy1zdHlsZTogbm9uZTtcclxuICAgIH1cclxuXHJcbiAgICAuY29udmVyc2F0aW9uLWxpc3Q6Oi13ZWJraXQtc2Nyb2xsYmFyIHtcclxuICAgICAgZGlzcGxheTogbm9uZTtcclxuICAgIH1cclxuXHJcbiAgICAuY29udmVyc2F0aW9uLWl0ZW0ge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBwYWRkaW5nOiAxMnB4IDE2cHg7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgICAgdHJhbnNpdGlvbjogYmFja2dyb3VuZCAwLjE1cztcclxuICAgICAgZ2FwOiAxMnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5jb252ZXJzYXRpb24taXRlbTpob3ZlciB7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xKTtcclxuICAgIH1cclxuXHJcbiAgICAuY29udmVyc2F0aW9uLWl0ZW0uaGFzLXVucmVhZCB7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMjgpO1xyXG4gICAgICBib3gtc2hhZG93OiBpbnNldCAzcHggMCAwICM2MGE1ZmE7XHJcbiAgICB9XHJcblxyXG4gICAgLmF2YXRhciB7XHJcbiAgICAgIHdpZHRoOiA0OHB4O1xyXG4gICAgICBoZWlnaHQ6IDQ4cHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDUwJTtcclxuICAgICAgYmFja2dyb3VuZDogIzBkMjU0MDtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGZsZXgtc2hyaW5rOiAwO1xyXG4gICAgfVxyXG5cclxuICAgIC5hdmF0YXIgbWF0LWljb24ge1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjcpO1xyXG4gICAgICBmb250LXNpemU6IDI0cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLmdyb3VwLWF2YXRhciB7XHJcbiAgICAgIGJhY2tncm91bmQ6ICMwYTFmMzg7XHJcbiAgICB9XHJcblxyXG4gICAgLmdyb3VwLWF2YXRhciBtYXQtaWNvbiB7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNyk7XHJcbiAgICB9XHJcblxyXG4gICAgLnByb2plY3QtYXZhdGFyIHtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgzNywgOTksIDIzNSwgMC4yKTtcclxuICAgIH1cclxuXHJcbiAgICAucHJvamVjdC1hdmF0YXIgbWF0LWljb24ge1xyXG4gICAgICBjb2xvcjogI2JmZGJmZTtcclxuICAgIH1cclxuXHJcbiAgICAucHJvamVjdC1jb250YWluZXIge1xyXG4gICAgICBib3JkZXItYm90dG9tOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA2KTtcclxuICAgIH1cclxuXHJcbiAgICAucHJvamVjdC1oZWFkZXIge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBwYWRkaW5nOiAxMnB4IDE2cHg7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgICAgZ2FwOiAxMnB4O1xyXG4gICAgICB0cmFuc2l0aW9uOiBiYWNrZ3JvdW5kIDAuMTVzO1xyXG4gICAgfVxyXG5cclxuICAgIC5wcm9qZWN0LWhlYWRlcjpob3ZlciB7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wOCk7XHJcbiAgICB9XHJcblxyXG4gICAgLnN1Ymdyb3VwLWNyZWF0ZSB7XHJcbiAgICAgIHdpZHRoOiAyOHB4O1xyXG4gICAgICBoZWlnaHQ6IDI4cHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMTkxLCAyMTksIDI1NCwgMC4zNSk7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDk5OXB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDM3LCA5OSwgMjM1LCAwLjE4KTtcclxuICAgICAgY29sb3I6ICNiZmRiZmU7XHJcbiAgICAgIGRpc3BsYXk6IGlubGluZS1mbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgICBmbGV4LXNocmluazogMDtcclxuICAgIH1cclxuXHJcbiAgICAuc3ViZ3JvdXAtY3JlYXRlIG1hdC1pY29uIHtcclxuICAgICAgZm9udC1zaXplOiAxOHB4O1xyXG4gICAgICB3aWR0aDogMThweDtcclxuICAgICAgaGVpZ2h0OiAxOHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5leHBhbmQtaWNvbiB7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNik7XHJcbiAgICAgIGZvbnQtc2l6ZTogMjBweDtcclxuICAgICAgd2lkdGg6IDIwcHg7XHJcbiAgICAgIGhlaWdodDogMjBweDtcclxuICAgICAgZmxleC1zaHJpbms6IDA7XHJcbiAgICB9XHJcblxyXG4gICAgLnN1Ymdyb3VwLWxpc3Qge1xyXG4gICAgICBwYWRkaW5nLWJvdHRvbTogNnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5zdWJncm91cC1pdGVtIHtcclxuICAgICAgcGFkZGluZy1sZWZ0OiAzMnB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDI1KTtcclxuICAgIH1cclxuXHJcbiAgICAuc3ViZ3JvdXAtYXZhdGFyIHtcclxuICAgICAgd2lkdGg6IDM4cHg7XHJcbiAgICAgIGhlaWdodDogMzhweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSg1OSwgMTMwLCAyNDYsIDAuMTQpO1xyXG4gICAgfVxyXG5cclxuICAgIC5zdWJncm91cC1hdmF0YXIgbWF0LWljb24ge1xyXG4gICAgICBjb2xvcjogI2RiZWFmZTtcclxuICAgICAgZm9udC1zaXplOiAyMXB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5lbXB0eS1zdWJncm91cHMge1xyXG4gICAgICBwYWRkaW5nOiA4cHggMTZweCAxMnB4IDkycHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNTUpO1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICB9XHJcblxyXG4gICAgLmNvbnZlcnNhdGlvbi1pbmZvIHtcclxuICAgICAgZmxleDogMTtcclxuICAgICAgbWluLXdpZHRoOiAwO1xyXG4gICAgfVxyXG5cclxuICAgIC5pbmZvLXRvcCB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjtcclxuICAgICAgYWxpZ24taXRlbXM6IGJhc2VsaW5lO1xyXG4gICAgICBtYXJnaW4tYm90dG9tOiAycHg7XHJcbiAgICB9XHJcblxyXG4gICAgLmNvbnYtbmFtZSB7XHJcbiAgICAgIGZvbnQtd2VpZ2h0OiA2MDA7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTRweDtcclxuICAgICAgY29sb3I6ICNmZmY7XHJcbiAgICAgIHdoaXRlLXNwYWNlOiBub3dyYXA7XHJcbiAgICAgIG92ZXJmbG93OiBoaWRkZW47XHJcbiAgICAgIHRleHQtb3ZlcmZsb3c6IGVsbGlwc2lzO1xyXG4gICAgICBtYXgtd2lkdGg6IDIwMHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5jb252LXRpbWUge1xyXG4gICAgICBmb250LXNpemU6IDExcHg7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNyk7XHJcbiAgICAgIGZsZXgtc2hyaW5rOiAwO1xyXG4gICAgICBtYXJnaW4tbGVmdDogOHB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5pbmZvLWJvdHRvbSB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAgZ2FwOiA2cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLmNvbnYtcHJldmlldyB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTNweDtcclxuICAgICAgY29sb3I6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC43KTtcclxuICAgICAgd2hpdGUtc3BhY2U6IG5vd3JhcDtcclxuICAgICAgb3ZlcmZsb3c6IGhpZGRlbjtcclxuICAgICAgdGV4dC1vdmVyZmxvdzogZWxsaXBzaXM7XHJcbiAgICAgIG1heC13aWR0aDogMjIwcHg7XHJcbiAgICB9XHJcblxyXG4gICAgLmhhcy11bnJlYWQgLmNvbnYtbmFtZSB7XHJcbiAgICAgIGNvbG9yOiAjZmZmO1xyXG4gICAgfVxyXG5cclxuICAgIC5oYXMtdW5yZWFkIC5jb252LXByZXZpZXcge1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjkpO1xyXG4gICAgICBmb250LXdlaWdodDogNTAwO1xyXG4gICAgfVxyXG5cclxuICAgIC51bnJlYWQtYmFkZ2Uge1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjZWY0NDQ0O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgbWluLXdpZHRoOiAyMHB4O1xyXG4gICAgICBoZWlnaHQ6IDIwcHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTFweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDYwMDtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIHBhZGRpbmc6IDAgNnB4O1xyXG4gICAgICBmbGV4LXNocmluazogMDtcclxuICAgIH1cclxuXHJcbiAgICAubWVudGlvbi1iYWRnZSB7XHJcbiAgICAgIHdpZHRoOiAyMHB4O1xyXG4gICAgICBoZWlnaHQ6IDIwcHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDk5OXB4O1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDEyNywgMTgwLCAyNTUsIDAuMik7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMTI3LCAxODAsIDI1NSwgMC41NSk7XHJcbiAgICAgIGNvbG9yOiAjYmZkYmZlO1xyXG4gICAgICBkaXNwbGF5OiBpbmxpbmUtZmxleDtcclxuICAgICAgYWxpZ24taXRlbXM6IGNlbnRlcjtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTJweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDgwMDtcclxuICAgICAgZmxleC1zaHJpbms6IDA7XHJcbiAgICAgIG1hcmdpbi1sZWZ0OiA2cHg7XHJcbiAgICAgIGJveC1zaGFkb3c6IDAgMCAwIDJweCByZ2JhKDEyNywgMTgwLCAyNTUsIDAuMDYpO1xyXG4gICAgfVxyXG5cclxuICAgIC5lbXB0eS1zdGF0ZSB7XHJcbiAgICAgIGRpc3BsYXk6IGZsZXg7XHJcbiAgICAgIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47XHJcbiAgICAgIGFsaWduLWl0ZW1zOiBjZW50ZXI7XHJcbiAgICAgIGp1c3RpZnktY29udGVudDogY2VudGVyO1xyXG4gICAgICBwYWRkaW5nOiA0OHB4IDI0cHg7XHJcbiAgICAgIGNvbG9yOiAjOWNhM2FmO1xyXG4gICAgfVxyXG5cclxuICAgIC5lbXB0eS1zdGF0ZSBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogNDhweDtcclxuICAgICAgd2lkdGg6IDQ4cHg7XHJcbiAgICAgIGhlaWdodDogNDhweDtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogMTJweDtcclxuICAgIH1cclxuXHJcbiAgICAuZW1wdHktc3RhdGUgcCB7XHJcbiAgICAgIG1hcmdpbjogMCAwIDE2cHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTRweDtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtcGFuZWwge1xyXG4gICAgICBwYWRkaW5nOiAxNnB4O1xyXG4gICAgICBjb2xvcjogI2ZmZjtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZmxleC1kaXJlY3Rpb246IGNvbHVtbjtcclxuICAgICAgZ2FwOiAxMnB4O1xyXG4gICAgfVxyXG5cclxuICAgIC5zZXR0aW5ncy1jYXJkIHtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTRweDtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjA3KTtcclxuICAgICAgYm9yZGVyOiAxcHggc29saWQgcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjEyKTtcclxuICAgICAgcGFkZGluZzogMTZweDtcclxuICAgICAgYm94LXNoYWRvdzogMCAxMHB4IDI4cHggcmdiYSgwLCAwLCAwLCAwLjE4KTtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtaGVhZGVyIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAgZ2FwOiAxMnB4O1xyXG4gICAgICBhbGlnbi1pdGVtczogZmxleC1zdGFydDtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogMTZweDtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtaWNvbiB7XHJcbiAgICAgIHdpZHRoOiAzNnB4O1xyXG4gICAgICBoZWlnaHQ6IDM2cHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjYsIDk1LCAxNjgsIDAuMzUpO1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgZmxleC1zaHJpbms6IDA7XHJcbiAgICB9XHJcblxyXG4gICAgLnNldHRpbmdzLWljb24gbWF0LWljb24ge1xyXG4gICAgICBjb2xvcjogI2JmZGJmZTtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtaWNvbi5kaXNwbGF5LWljb24ge1xyXG4gICAgICBiYWNrZ3JvdW5kOiByZ2JhKDEzNCwgMjM5LCAxNzIsIDAuMTQpO1xyXG4gICAgfVxyXG5cclxuICAgIC5zZXR0aW5ncy1pY29uLmRpc3BsYXktaWNvbiBtYXQtaWNvbiB7XHJcbiAgICAgIGNvbG9yOiAjYmJmN2QwO1xyXG4gICAgfVxyXG5cclxuICAgIC5zZXR0aW5ncy1oZWFkZXIgaDQge1xyXG4gICAgICBtYXJnaW46IDAgMCA0cHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMTVweDtcclxuICAgICAgZm9udC13ZWlnaHQ6IDcwMDtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtaGVhZGVyIHAge1xyXG4gICAgICBtYXJnaW46IDA7XHJcbiAgICAgIGNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuNjUpO1xyXG4gICAgICBmb250LXNpemU6IDEycHg7XHJcbiAgICAgIGxpbmUtaGVpZ2h0OiAxLjQ7XHJcbiAgICB9XHJcblxyXG4gICAgLnNldHRpbmdzLXRvZ2dsZSB7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBqdXN0aWZ5LWNvbnRlbnQ6IGNlbnRlcjtcclxuICAgICAgYm9yZGVyLXJhZGl1czogMTBweDtcclxuICAgICAgY29sb3I6ICNmZmYgIWltcG9ydGFudDtcclxuICAgICAgYm9yZGVyLWNvbG9yOiByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMikgIWltcG9ydGFudDtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogMTZweDtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtdG9nZ2xlIG1hdC1pY29uIHtcclxuICAgICAgbWFyZ2luLXJpZ2h0OiA4cHg7XHJcbiAgICAgIGZvbnQtc2l6ZTogMThweDtcclxuICAgICAgd2lkdGg6IDE4cHg7XHJcbiAgICAgIGhlaWdodDogMThweDtcclxuICAgIH1cclxuXHJcbiAgICAudm9sdW1lLWxhYmVsIHtcclxuICAgICAgZGlzcGxheTogZmxleDtcclxuICAgICAganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuO1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjc4KTtcclxuICAgICAgZm9udC1zaXplOiAxMnB4O1xyXG4gICAgICBmb250LXdlaWdodDogNjAwO1xyXG4gICAgICBtYXJnaW4tYm90dG9tOiA4cHg7XHJcbiAgICB9XHJcblxyXG4gICAgLnNldHRpbmdzLXZvbHVtZSB7XHJcbiAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICBhY2NlbnQtY29sb3I6ICM3ZmI0ZmY7XHJcbiAgICAgIGN1cnNvcjogcG9pbnRlcjtcclxuICAgICAgbWFyZ2luLWJvdHRvbTogMTJweDtcclxuICAgIH1cclxuXHJcbiAgICAuc2V0dGluZ3MtcHJldmlldyB7XHJcbiAgICAgIG1hcmdpbjogMCAwIDE2cHg7XHJcbiAgICAgIGJvcmRlci1yYWRpdXM6IDEwcHg7XHJcbiAgICAgIGJvcmRlcjogMXB4IHNvbGlkIHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4xMik7XHJcbiAgICAgIGJhY2tncm91bmQ6IHJnYmEoMjU1LCAyNTUsIDI1NSwgMC4wNik7XHJcbiAgICAgIGNvbG9yOiAjZjVmN2ZmO1xyXG4gICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgfVxyXG5cclxuICAgIC5tZXNzYWdlLXByZXZpZXcge1xyXG4gICAgICBwYWRkaW5nOiA5cHggMTFweDtcclxuICAgICAgbGluZS1oZWlnaHQ6IDEuMzU7XHJcbiAgICB9XHJcblxyXG4gICAgLmNvZGUtcHJldmlldyB7XHJcbiAgICAgIHBhZGRpbmc6IDEwcHggMTFweDtcclxuICAgICAgb3ZlcmZsb3c6IGhpZGRlbjtcclxuICAgICAgZm9udC1mYW1pbHk6IHVpLW1vbm9zcGFjZSwgU0ZNb25vLVJlZ3VsYXIsIE1lbmxvLCBNb25hY28sIENvbnNvbGFzLCBcIkxpYmVyYXRpb24gTW9ub1wiLCBtb25vc3BhY2U7XHJcbiAgICAgIGxpbmUtaGVpZ2h0OiAxLjQ1O1xyXG4gICAgICB3aGl0ZS1zcGFjZTogcHJlLXdyYXA7XHJcbiAgICAgIGNvbG9yOiAjZGJlYWZlO1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjMDYxODI3O1xyXG4gICAgICBtYXJnaW4tYm90dG9tOiAwO1xyXG4gICAgfVxyXG5cclxuICAgIC5jb250ZXh0LW1lbnUge1xyXG4gICAgICBwb3NpdGlvbjogZml4ZWQ7XHJcbiAgICAgIHotaW5kZXg6IDEwMDAxO1xyXG4gICAgICBiYWNrZ3JvdW5kOiAjMDcxZDMwO1xyXG4gICAgICBib3JkZXItcmFkaXVzOiA4cHg7XHJcbiAgICAgIHBhZGRpbmc6IDRweCAwO1xyXG4gICAgICBib3gtc2hhZG93OiAwIDhweCAyNHB4IHJnYmEoMCwgMCwgMCwgMC4zKTtcclxuICAgICAgbWluLXdpZHRoOiAyMDBweDtcclxuICAgIH1cclxuXHJcbiAgICAuY3R4LWl0ZW0ge1xyXG4gICAgICBkaXNwbGF5OiBmbGV4O1xyXG4gICAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgICBnYXA6IDEwcHg7XHJcbiAgICAgIHBhZGRpbmc6IDEwcHggMTZweDtcclxuICAgICAgY3Vyc29yOiBwb2ludGVyO1xyXG4gICAgICBjb2xvcjogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjkpO1xyXG4gICAgICBmb250LXNpemU6IDEzcHg7XHJcbiAgICAgIHRyYW5zaXRpb246IGJhY2tncm91bmQgMC4xNXM7XHJcbiAgICB9XHJcblxyXG4gICAgLmN0eC1pdGVtOmhvdmVyIHtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNTUsIDI1NSwgMjU1LCAwLjEpO1xyXG4gICAgfVxyXG5cclxuICAgIC5jdHgtaXRlbSBtYXQtaWNvbiB7XHJcbiAgICAgIGZvbnQtc2l6ZTogMThweDtcclxuICAgICAgd2lkdGg6IDE4cHg7XHJcbiAgICAgIGhlaWdodDogMThweDtcclxuICAgIH1cclxuXHJcbiAgICAuY3R4LWRhbmdlciB7XHJcbiAgICAgIGNvbG9yOiAjZjg3MTcxO1xyXG4gICAgfVxyXG5cclxuICAgIC5jdHgtZGFuZ2VyOmhvdmVyIHtcclxuICAgICAgYmFja2dyb3VuZDogcmdiYSgyNDgsIDExMywgMTEzLCAwLjE1KTtcclxuICAgIH1cclxuXHJcbiAgICAuY3R4LWJhY2tkcm9wIHtcclxuICAgICAgcG9zaXRpb246IGZpeGVkO1xyXG4gICAgICBpbnNldDogMDtcclxuICAgICAgei1pbmRleDogMTAwMDA7XHJcbiAgICB9XHJcbiAgYF0sXHJcbn0pXHJcbmV4cG9ydCBjbGFzcyBJbmJveExpc3RDb21wb25lbnQgaW1wbGVtZW50cyBPbkluaXQsIE9uRGVzdHJveSB7XHJcbiAgaW5ib3g6IEluYm94SXRlbVtdID0gW107XHJcbiAgbXlUaWNrZXRzOiBUaWNrZXROb3RpZmljYXRpb25JdGVtW10gPSBbXTtcclxuICB0aWNrZXRVbnNlZW5Db3VudCA9IDA7XHJcbiAgdGlja2V0U2VjdGlvbjogVGlja2V0U2VjdGlvbiA9ICdhdmFpbGFibGUnO1xyXG4gIHNlYXJjaFF1ZXJ5ID0gJyc7XHJcbiAgYWN0aXZlVGFiOiBJbmJveFRhYiA9ICdhbGwnO1xyXG4gIG5vdGlmaWNhdGlvblZvbHVtZSA9IDAuMzU7XHJcbiAgbm90aWZpY2F0aW9uc011dGVkID0gZmFsc2U7XHJcbiAgbWVzc2FnZVRleHRTY2FsZSA9IDE7XHJcbiAgY29kZVRleHRTY2FsZSA9IDE7XHJcbiAgY29udGV4dE1lbnU6IHsgeDogbnVtYmVyOyB5OiBudW1iZXI7IGl0ZW06IEluYm94SXRlbSB9IHwgbnVsbCA9IG51bGw7XHJcbiAgZXhwYW5kZWRQcm9qZWN0SWRzID0gbmV3IFNldDxzdHJpbmc+KCk7XHJcbiAgcHJpdmF0ZSByZWFkb25seSB0YWJTdG9yYWdlS2V5ID0gJ21lc3NhZ2luZ19pbmJveF9hY3RpdmVfdGFiJztcclxuICBwcml2YXRlIHN1YiE6IFN1YnNjcmlwdGlvbjtcclxuXHJcbiAgY29uc3RydWN0b3IoXHJcbiAgICBwcml2YXRlIHN0b3JlOiBNZXNzYWdpbmdTdG9yZVNlcnZpY2UsXHJcbiAgICBwcml2YXRlIHRpY2tldE5vdGlmaWNhdGlvbnM6IFRpY2tldE5vdGlmaWNhdGlvblNlcnZpY2VcclxuICApIHt9XHJcblxyXG4gIGdldCBwcm9qZWN0R3JvdXBzRW5hYmxlZCgpOiBib29sZWFuIHtcclxuICAgIHJldHVybiB0aGlzLnN0b3JlLnByb2plY3RHcm91cHNFbmFibGVkO1xyXG4gIH1cclxuXHJcbiAgZ2V0IHRpY2tldHNUYWJWaXNpYmxlKCk6IGJvb2xlYW4ge1xyXG4gICAgcmV0dXJuIHRoaXMudGlja2V0Tm90aWZpY2F0aW9ucy5lbmFibGVkO1xyXG4gIH1cclxuXHJcbiAgZ2V0IHZpc2libGVUYWJDb3VudCgpOiBudW1iZXIge1xyXG4gICAgbGV0IGNvdW50ID0gNDtcclxuICAgIGlmICh0aGlzLnByb2plY3RHcm91cHNFbmFibGVkKSBjb3VudCsrO1xyXG4gICAgaWYgKHRoaXMudGlja2V0c1RhYlZpc2libGUpIGNvdW50Kys7XHJcbiAgICByZXR1cm4gY291bnQ7XHJcbiAgfVxyXG5cclxuICBuZ09uSW5pdCgpOiB2b2lkIHtcclxuICAgIGNvbnN0IHNhdmVkVGFiID0gdGhpcy5nZXRTYXZlZFRhYigpO1xyXG4gICAgdGhpcy5hY3RpdmVUYWIgPSBzYXZlZFRhYiA9PT0gJ3RpY2tldHMnID8gJ2FsbCcgOiBzYXZlZFRhYjtcclxuICAgIGNvbnN0IHJlc3RvcmVUaWNrZXRzVGFiID0gc2F2ZWRUYWIgPT09ICd0aWNrZXRzJztcclxuICAgIHRoaXMuc3ViID0gbmV3IFN1YnNjcmlwdGlvbigpO1xyXG4gICAgdGhpcy5zdWIuYWRkKHRoaXMuc3RvcmUuaW5ib3guc3Vic2NyaWJlKChpdGVtcykgPT4gKHRoaXMuaW5ib3ggPSBpdGVtcykpKTtcclxuICAgIHRoaXMuc3ViLmFkZCh0aGlzLnN0b3JlLm5vdGlmaWNhdGlvblZvbHVtZS5zdWJzY3JpYmUoKHZvbHVtZSkgPT4gKHRoaXMubm90aWZpY2F0aW9uVm9sdW1lID0gdm9sdW1lKSkpO1xyXG4gICAgdGhpcy5zdWIuYWRkKHRoaXMuc3RvcmUubm90aWZpY2F0aW9uc011dGVkLnN1YnNjcmliZSgobXV0ZWQpID0+ICh0aGlzLm5vdGlmaWNhdGlvbnNNdXRlZCA9IG11dGVkKSkpO1xyXG4gICAgdGhpcy5zdWIuYWRkKHRoaXMuc3RvcmUubWVzc2FnZVRleHRTY2FsZS5zdWJzY3JpYmUoKHNjYWxlKSA9PiAodGhpcy5tZXNzYWdlVGV4dFNjYWxlID0gc2NhbGUpKSk7XHJcbiAgICB0aGlzLnN1Yi5hZGQodGhpcy5zdG9yZS5jb2RlVGV4dFNjYWxlLnN1YnNjcmliZSgoc2NhbGUpID0+ICh0aGlzLmNvZGVUZXh0U2NhbGUgPSBzY2FsZSkpKTtcclxuICAgIGlmICh0aGlzLnRpY2tldE5vdGlmaWNhdGlvbnMuZW5hYmxlZCkge1xyXG4gICAgICBsZXQgcmVzdG9yZWRUaWNrZXRzVGFiID0gZmFsc2U7XHJcbiAgICAgIHRoaXMuc3ViLmFkZCh0aGlzLnRpY2tldE5vdGlmaWNhdGlvbnMudGlja2V0cy5zdWJzY3JpYmUoKHRpY2tldHMpID0+IHtcclxuICAgICAgICB0aGlzLm15VGlja2V0cyA9IHRpY2tldHM7XHJcbiAgICAgICAgaWYgKCFyZXN0b3JlZFRpY2tldHNUYWIgJiYgcmVzdG9yZVRpY2tldHNUYWIpIHtcclxuICAgICAgICAgIHJlc3RvcmVkVGlja2V0c1RhYiA9IHRydWU7XHJcbiAgICAgICAgICB0aGlzLnNldEFjdGl2ZVRhYigndGlja2V0cycpO1xyXG4gICAgICAgIH1cclxuICAgICAgfSkpO1xyXG4gICAgICB0aGlzLnN1Yi5hZGQodGhpcy50aWNrZXROb3RpZmljYXRpb25zLnVuc2VlbkNvdW50LnN1YnNjcmliZSgoY291bnQpID0+ICh0aGlzLnRpY2tldFVuc2VlbkNvdW50ID0gY291bnQpKSk7XHJcbiAgICAgIHRoaXMudGlja2V0Tm90aWZpY2F0aW9ucy5sb2FkVGlja2V0cygpO1xyXG4gICAgfVxyXG4gIH1cclxuXHJcbiAgbmdPbkRlc3Ryb3koKTogdm9pZCB7XHJcbiAgICB0aGlzLnN1Yj8udW5zdWJzY3JpYmUoKTtcclxuICB9XHJcblxyXG4gIGdldCBmaWx0ZXJlZEluYm94KCk6IEluYm94SXRlbVtdIHtcclxuICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ3NldHRpbmdzJykgcmV0dXJuIFtdO1xyXG4gICAgY29uc3QgdGFiYmVkID0gdGhpcy5pbmJveC5maWx0ZXIoKGl0ZW0pID0+IHtcclxuICAgICAgY29uc3QgcHJvamVjdCA9IHRoaXMuaXNQcm9qZWN0KGl0ZW0pO1xyXG4gICAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICdkaXJlY3QnKSByZXR1cm4gIWl0ZW0uaXNfZ3JvdXA7XHJcbiAgICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ2dyb3VwcycpIHJldHVybiBpdGVtLmlzX2dyb3VwICYmICFwcm9qZWN0O1xyXG4gICAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICdwcm9qZWN0cycpIHJldHVybiBbXTtcclxuICAgICAgcmV0dXJuICFpc1Byb2plY3RDb250YWluZXIoaXRlbSk7XHJcbiAgICB9KTtcclxuICAgIGlmICghdGhpcy5zZWFyY2hRdWVyeS50cmltKCkpIHJldHVybiB0aGlzLmJ5RnJlc2huZXNzKHRhYmJlZCk7XHJcbiAgICBjb25zdCBxID0gdGhpcy5zZWFyY2hRdWVyeS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgcmV0dXJuIHRoaXMuYnlGcmVzaG5lc3ModGFiYmVkLmZpbHRlcihcclxuICAgICAgKGl0ZW0pID0+XHJcbiAgICAgICAgKGl0ZW0ubmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhxKSB8fFxyXG4gICAgICAgIChpdGVtLmxhc3RfbWVzc2FnZV9wcmV2aWV3IHx8ICcnKS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHEpXHJcbiAgICApKTtcclxuICB9XHJcblxyXG4gIGdldCBwcm9qZWN0Q29udGFpbmVycygpOiBJbmJveEl0ZW1bXSB7XHJcbiAgICBjb25zdCBjb250YWluZXJzID0gdGhpcy5pbmJveC5maWx0ZXIoKGl0ZW0pID0+IGlzUHJvamVjdENvbnRhaW5lcihpdGVtKSk7XHJcbiAgICBpZiAoIXRoaXMuc2VhcmNoUXVlcnkudHJpbSgpKSByZXR1cm4gY29udGFpbmVycztcclxuICAgIGNvbnN0IHEgPSB0aGlzLnNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCk7XHJcbiAgICByZXR1cm4gY29udGFpbmVycy5maWx0ZXIoKHByb2plY3QpID0+IHtcclxuICAgICAgY29uc3QgcHJvamVjdE1hdGNoID0gKHByb2plY3QubmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhxKTtcclxuICAgICAgY29uc3Qgc3ViZ3JvdXBNYXRjaCA9IHRoaXMucHJvamVjdFN1Ymdyb3Vwcyhwcm9qZWN0LCBmYWxzZSkuc29tZShcclxuICAgICAgICAoaXRlbSkgPT5cclxuICAgICAgICAgIChpdGVtLm5hbWUgfHwgJycpLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMocSkgfHxcclxuICAgICAgICAgIChpdGVtLnN1Ymdyb3VwX3N1YmplY3QgfHwgJycpLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMocSkgfHxcclxuICAgICAgICAgIChpdGVtLmxhc3RfbWVzc2FnZV9wcmV2aWV3IHx8ICcnKS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHEpXHJcbiAgICAgICk7XHJcbiAgICAgIHJldHVybiBwcm9qZWN0TWF0Y2ggfHwgc3ViZ3JvdXBNYXRjaDtcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IG9yZGVyZWRUaWNrZXRzKCk6IFRpY2tldE5vdGlmaWNhdGlvbkl0ZW1bXSB7XHJcbiAgICByZXR1cm4gWy4uLnRoaXMubXlUaWNrZXRzXVxyXG4gICAgICAuZmlsdGVyKCh0aWNrZXQpID0+ICh0aWNrZXQudGlja2V0X3N0YXR1cyB8fCAnJykudHJpbSgpLnRvTG93ZXJDYXNlKCkgIT09ICdjbG9zZWQnKVxyXG4gICAgICAuc29ydCgoYSwgYikgPT4ge1xyXG4gICAgICBjb25zdCB1bnJlYWQgPSBOdW1iZXIoIWIuaXNfc2VlbikgLSBOdW1iZXIoIWEuaXNfc2Vlbik7XHJcbiAgICAgIGlmICh1bnJlYWQpIHJldHVybiB1bnJlYWQ7XHJcbiAgICAgIHJldHVybiBuZXcgRGF0ZShiLmNyZWF0ZWRfYXQgfHwgMCkuZ2V0VGltZSgpIC0gbmV3IERhdGUoYS5jcmVhdGVkX2F0IHx8IDApLmdldFRpbWUoKTtcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IG1lc3NhZ2VVbnJlYWRDb3VudCgpOiBudW1iZXIge1xyXG4gICAgcmV0dXJuIHRoaXMuaW5ib3gucmVkdWNlKCh0b3RhbCwgaXRlbSkgPT4gdG90YWwgKyAoaXRlbS51bnJlYWRfY291bnQgPiAwID8gaXRlbS51bnJlYWRfY291bnQgOiAwKSwgMCk7XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGJ5RnJlc2huZXNzKGl0ZW1zOiBJbmJveEl0ZW1bXSk6IEluYm94SXRlbVtdIHtcclxuICAgIHJldHVybiBbLi4uaXRlbXNdLnNvcnQoKGEsIGIpID0+IHtcclxuICAgICAgY29uc3QgdW5yZWFkID0gTnVtYmVyKGIudW5yZWFkX2NvdW50ID4gMCkgLSBOdW1iZXIoYS51bnJlYWRfY291bnQgPiAwKTtcclxuICAgICAgaWYgKHVucmVhZCkgcmV0dXJuIHVucmVhZDtcclxuICAgICAgcmV0dXJuIG5ldyBEYXRlKGIubGFzdF9tZXNzYWdlX2F0IHx8IDApLmdldFRpbWUoKSAtIG5ldyBEYXRlKGEubGFzdF9tZXNzYWdlX2F0IHx8IDApLmdldFRpbWUoKTtcclxuICAgIH0pO1xyXG4gIH1cclxuXHJcbiAgZ2V0IHNob3dFbXB0eVN0YXRlKCk6IGJvb2xlYW4ge1xyXG4gICAgaWYgKHRoaXMuYWN0aXZlVGFiID09PSAnc2V0dGluZ3MnKSByZXR1cm4gZmFsc2U7XHJcbiAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICd0aWNrZXRzJykge1xyXG4gICAgICByZXR1cm4gdGhpcy50aWNrZXRTZWN0aW9uID09PSAnYXZhaWxhYmxlJyAmJiB0aGlzLm15VGlja2V0cy5sZW5ndGggPT09IDA7XHJcbiAgICB9XHJcbiAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICdwcm9qZWN0cycpIHJldHVybiB0aGlzLnByb2plY3RDb250YWluZXJzLmxlbmd0aCA9PT0gMDtcclxuICAgIHJldHVybiB0aGlzLmZpbHRlcmVkSW5ib3gubGVuZ3RoID09PSAwO1xyXG4gIH1cclxuXHJcbiAgZ2V0IGVtcHR5U3RhdGVJY29uKCk6IHN0cmluZyB7XHJcbiAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICd0aWNrZXRzJykgcmV0dXJuICdjb25maXJtYXRpb25fbnVtYmVyJztcclxuICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ3Byb2plY3RzJykgcmV0dXJuICd3b3Jrc3BhY2VzJztcclxuICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ2dyb3VwcycpIHJldHVybiAnZ3JvdXAnO1xyXG4gICAgcmV0dXJuICdmb3J1bSc7XHJcbiAgfVxyXG5cclxuICBnZXQgZW1wdHlTdGF0ZVRleHQoKTogc3RyaW5nIHtcclxuICAgIGlmICh0aGlzLnNlYXJjaFF1ZXJ5LnRyaW0oKSkgcmV0dXJuICdObyBtYXRjaGluZyBjb252ZXJzYXRpb25zJztcclxuICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ2RpcmVjdCcpIHJldHVybiAnTm8gY2hhdHMgeWV0JztcclxuICAgIGlmICh0aGlzLmFjdGl2ZVRhYiA9PT0gJ2dyb3VwcycpIHJldHVybiAnTm8gZ3JvdXBzIHlldCc7XHJcbiAgICBpZiAodGhpcy5hY3RpdmVUYWIgPT09ICdwcm9qZWN0cycpIHJldHVybiAnTm8gcHJvamVjdCBjaGF0cyB5ZXQnO1xyXG4gICAgaWYgKHRoaXMuYWN0aXZlVGFiID09PSAndGlja2V0cycpIHJldHVybiAnTm8gdGlja2V0cyBhc3NpZ25lZCB0byB5b3UnO1xyXG4gICAgcmV0dXJuICdObyBjb252ZXJzYXRpb25zIHlldCc7XHJcbiAgfVxyXG5cclxuICBpc1Byb2plY3QoaXRlbTogSW5ib3hJdGVtKTogYm9vbGVhbiB7XHJcbiAgICByZXR1cm4gaXNQcm9qZWN0Q29udmVyc2F0aW9uKGl0ZW0pO1xyXG4gIH1cclxuXHJcbiAgcHJvamVjdFN1Ymdyb3Vwcyhwcm9qZWN0OiBJbmJveEl0ZW0sIGFwcGx5U2VhcmNoID0gdHJ1ZSk6IEluYm94SXRlbVtdIHtcclxuICAgIGNvbnN0IHBhcmVudElkID0gU3RyaW5nKHByb2plY3QuY29udmVyc2F0aW9uX2lkKTtcclxuICAgIGxldCBzdWJncm91cHMgPSB0aGlzLmluYm94LmZpbHRlcihcclxuICAgICAgKGl0ZW0pID0+IGlzUHJvamVjdFN1Ymdyb3VwKGl0ZW0pICYmIFN0cmluZyhpdGVtLnBhcmVudF9jb252ZXJzYXRpb25faWQgfHwgJycpID09PSBwYXJlbnRJZFxyXG4gICAgKTtcclxuICAgIGlmIChhcHBseVNlYXJjaCAmJiB0aGlzLnNlYXJjaFF1ZXJ5LnRyaW0oKSkge1xyXG4gICAgICBjb25zdCBxID0gdGhpcy5zZWFyY2hRdWVyeS50b0xvd2VyQ2FzZSgpO1xyXG4gICAgICBzdWJncm91cHMgPSBzdWJncm91cHMuZmlsdGVyKFxyXG4gICAgICAgIChpdGVtKSA9PlxyXG4gICAgICAgICAgKGl0ZW0ubmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhxKSB8fFxyXG4gICAgICAgICAgKGl0ZW0uc3ViZ3JvdXBfc3ViamVjdCB8fCAnJykudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhxKSB8fFxyXG4gICAgICAgICAgKGl0ZW0ubGFzdF9tZXNzYWdlX3ByZXZpZXcgfHwgJycpLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMocSlcclxuICAgICAgKTtcclxuICAgIH1cclxuICAgIHJldHVybiBzdWJncm91cHM7XHJcbiAgfVxyXG5cclxuICBpc1Byb2plY3RFeHBhbmRlZChwcm9qZWN0OiBJbmJveEl0ZW0pOiBib29sZWFuIHtcclxuICAgIHJldHVybiB0aGlzLmV4cGFuZGVkUHJvamVjdElkcy5oYXMoU3RyaW5nKHByb2plY3QuY29udmVyc2F0aW9uX2lkKSk7XHJcbiAgfVxyXG5cclxuICB0b2dnbGVQcm9qZWN0KHByb2plY3Q6IEluYm94SXRlbSk6IHZvaWQge1xyXG4gICAgY29uc3QgaWQgPSBTdHJpbmcocHJvamVjdC5jb252ZXJzYXRpb25faWQpO1xyXG4gICAgY29uc3QgbmV4dCA9IG5ldyBTZXQodGhpcy5leHBhbmRlZFByb2plY3RJZHMpO1xyXG4gICAgaWYgKG5leHQuaGFzKGlkKSkge1xyXG4gICAgICBuZXh0LmRlbGV0ZShpZCk7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICBuZXh0LmFkZChpZCk7XHJcbiAgICB9XHJcbiAgICB0aGlzLmV4cGFuZGVkUHJvamVjdElkcyA9IG5leHQ7XHJcbiAgfVxyXG5cclxuICBjcmVhdGVTdWJncm91cChwcm9qZWN0OiBJbmJveEl0ZW0sIGV2ZW50OiBFdmVudCk6IHZvaWQge1xyXG4gICAgZXZlbnQuc3RvcFByb3BhZ2F0aW9uKCk7XHJcbiAgICB0aGlzLmV4cGFuZGVkUHJvamVjdElkcy5hZGQoU3RyaW5nKHByb2plY3QuY29udmVyc2F0aW9uX2lkKSk7XHJcbiAgICB0aGlzLnN0b3JlLm9wZW5Qcm9qZWN0U3ViZ3JvdXBDcmVhdG9yKHByb2plY3QpO1xyXG4gIH1cclxuXHJcbiAgc2V0QWN0aXZlVGFiKHRhYjogSW5ib3hUYWIpOiB2b2lkIHtcclxuICAgIGlmICh0YWIgPT09ICdwcm9qZWN0cycgJiYgIXRoaXMucHJvamVjdEdyb3Vwc0VuYWJsZWQpIHRhYiA9ICdhbGwnO1xyXG4gICAgaWYgKHRhYiA9PT0gJ3RpY2tldHMnICYmICF0aGlzLnRpY2tldHNUYWJWaXNpYmxlKSB0YWIgPSAnYWxsJztcclxuICAgIHRoaXMuYWN0aXZlVGFiID0gdGFiO1xyXG4gICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0odGhpcy50YWJTdG9yYWdlS2V5LCB0YWIpO1xyXG4gICAgdGhpcy5jb250ZXh0TWVudSA9IG51bGw7XHJcbiAgICBpZiAodGFiID09PSAndGlja2V0cycpIHtcclxuICAgICAgdGhpcy50aWNrZXROb3RpZmljYXRpb25zLmxvYWRUaWNrZXRzKCk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBwcml2YXRlIGdldFNhdmVkVGFiKCk6IEluYm94VGFiIHtcclxuICAgIGNvbnN0IHNhdmVkID0gbG9jYWxTdG9yYWdlLmdldEl0ZW0odGhpcy50YWJTdG9yYWdlS2V5KTtcclxuICAgIGlmIChzYXZlZCA9PT0gJ3Byb2plY3RzJyAmJiAhdGhpcy5wcm9qZWN0R3JvdXBzRW5hYmxlZCkgcmV0dXJuICdhbGwnO1xyXG4gICAgaWYgKHNhdmVkID09PSAndGlja2V0cycpIHJldHVybiAndGlja2V0cyc7XHJcbiAgICByZXR1cm4gc2F2ZWQgPT09ICdkaXJlY3QnIHx8IHNhdmVkID09PSAnZ3JvdXBzJyB8fCBzYXZlZCA9PT0gJ3Byb2plY3RzJyB8fCBzYXZlZCA9PT0gJ3NldHRpbmdzJyB8fCBzYXZlZCA9PT0gJ2FsbCdcclxuICAgICAgPyBzYXZlZFxyXG4gICAgICA6ICdhbGwnO1xyXG4gIH1cclxuXHJcbiAgc2hvd0F2YWlsYWJsZVRpY2tldHMoKTogdm9pZCB7XHJcbiAgICB0aGlzLnRpY2tldFNlY3Rpb24gPSAnYXZhaWxhYmxlJztcclxuICAgIHRoaXMudGlja2V0Tm90aWZpY2F0aW9ucy5sb2FkVGlja2V0cygpO1xyXG4gIH1cclxuXHJcbiAgb25UaWNrZXRMb2dnZWQoKTogdm9pZCB7XHJcbiAgICB0aGlzLnRpY2tldE5vdGlmaWNhdGlvbnMubG9hZFRpY2tldHMoKTtcclxuICB9XHJcblxyXG4gIG1hcmtUaWNrZXRSZWFkKHRpY2tldDogVGlja2V0Tm90aWZpY2F0aW9uSXRlbSk6IHZvaWQge1xyXG4gICAgdGhpcy50aWNrZXROb3RpZmljYXRpb25zLm1hcmtTZWVuKHRpY2tldCk7XHJcbiAgfVxyXG5cclxuICAvKiogT3BlbiB0aGlzIHRpY2tldCBpbiB0aGUgY2hhdCBzbyBpdCBjYW4gYmUgY29tbWVudGVkIG9uIGFuZCBnaXZlbiBmaWxlcy4gKi9cclxuICBvcGVuVGlja2V0KHRpY2tldDogVGlja2V0Tm90aWZpY2F0aW9uSXRlbSwgZXZlbnQ6IEV2ZW50KTogdm9pZCB7XHJcbiAgICBldmVudC5zdG9wUHJvcGFnYXRpb24oKTtcclxuICAgIHRoaXMubWFya1RpY2tldFJlYWQodGlja2V0KTtcclxuICAgIHRoaXMuc3RvcmUub3BlblRpY2tldCh0aWNrZXQudGlja2V0X3JlZik7XHJcbiAgfVxyXG5cclxuICBnb1RvVGlja2V0aW5nRGFzaGJvYXJkKCk6IHZvaWQge1xyXG4gICAgdGhpcy50aWNrZXROb3RpZmljYXRpb25zLm5hdmlnYXRlVG9EYXNoYm9hcmQoKTtcclxuICB9XHJcblxyXG4gIGZvcm1hdFRpY2tldERhdGUodmFsdWU6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICBjb25zdCBkYXRlID0gbmV3IERhdGUodmFsdWUpO1xyXG4gICAgaWYgKE51bWJlci5pc05hTihkYXRlLmdldFRpbWUoKSkpIHJldHVybiB2YWx1ZTtcclxuICAgIHJldHVybiBkYXRlLnRvTG9jYWxlU3RyaW5nKHVuZGVmaW5lZCwgeyBkYXRlU3R5bGU6ICdzaG9ydCcsIHRpbWVTdHlsZTogJ3Nob3J0JyB9KTtcclxuICB9XHJcblxyXG4gIHRvZ2dsZU5vdGlmaWNhdGlvbnNNdXRlZCgpOiB2b2lkIHtcclxuICAgIGNvbnN0IG5leHRNdXRlZCA9ICF0aGlzLm5vdGlmaWNhdGlvbnNNdXRlZDtcclxuICAgIHRoaXMuc3RvcmUuc2V0Tm90aWZpY2F0aW9uc011dGVkKG5leHRNdXRlZCk7XHJcbiAgICBpZiAoIW5leHRNdXRlZCAmJiB0aGlzLm5vdGlmaWNhdGlvblZvbHVtZSA+IDApIHtcclxuICAgICAgdGhpcy5zdG9yZS50ZXN0Tm90aWZpY2F0aW9uU291bmQoKTtcclxuICAgIH1cclxuICB9XHJcblxyXG4gIG9uTm90aWZpY2F0aW9uVm9sdW1lQ2hhbmdlKHZhbHVlOiBudW1iZXIgfCBzdHJpbmcpOiB2b2lkIHtcclxuICAgIHRoaXMuc3RvcmUuc2V0Tm90aWZpY2F0aW9uVm9sdW1lKE51bWJlcih2YWx1ZSkpO1xyXG4gIH1cclxuXHJcbiAgcHJldmlld05vdGlmaWNhdGlvblNvdW5kKCk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLm5vdGlmaWNhdGlvbnNNdXRlZCAmJiB0aGlzLm5vdGlmaWNhdGlvblZvbHVtZSA+IDApIHtcclxuICAgICAgdGhpcy5zdG9yZS50ZXN0Tm90aWZpY2F0aW9uU291bmQoKTtcclxuICAgIH1cclxuICB9XHJcblxyXG4gIG9uTWVzc2FnZVRleHRTY2FsZUNoYW5nZSh2YWx1ZTogbnVtYmVyIHwgc3RyaW5nKTogdm9pZCB7XHJcbiAgICB0aGlzLnN0b3JlLnNldE1lc3NhZ2VUZXh0U2NhbGUoTnVtYmVyKHZhbHVlKSk7XHJcbiAgfVxyXG5cclxuICBvbkNvZGVUZXh0U2NhbGVDaGFuZ2UodmFsdWU6IG51bWJlciB8IHN0cmluZyk6IHZvaWQge1xyXG4gICAgdGhpcy5zdG9yZS5zZXRDb2RlVGV4dFNjYWxlKE51bWJlcih2YWx1ZSkpO1xyXG4gIH1cclxuXHJcbiAgb3BlbkNvbnZlcnNhdGlvbihpdGVtOiBJbmJveEl0ZW0pOiB2b2lkIHtcclxuICAgIGlmIChpc1Byb2plY3RDb250YWluZXIoaXRlbSkpIHtcclxuICAgICAgdGhpcy50b2dnbGVQcm9qZWN0KGl0ZW0pO1xyXG4gICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICB0aGlzLnN0b3JlLm9wZW5Db252ZXJzYXRpb24oXHJcbiAgICAgIGl0ZW0uY29udmVyc2F0aW9uX2lkLFxyXG4gICAgICBpdGVtLm5hbWUgfHwgJ0NoYXQnLFxyXG4gICAgICBpdGVtLmlzX2dyb3VwLFxyXG4gICAgICB0aGlzLmlzUHJvamVjdChpdGVtKSxcclxuICAgICAgaXNQcm9qZWN0U3ViZ3JvdXAoaXRlbSksXHJcbiAgICAgIGl0ZW0uZGJfZ2lkLFxyXG4gICAgICBpdGVtLnByb2plY3RfZ2lkLFxyXG4gICAgICBpdGVtLnBhcmVudF9jb252ZXJzYXRpb25faWQsXHJcbiAgICAgIGl0ZW0uc3ViZ3JvdXBfc3ViamVjdCxcclxuICAgICk7XHJcbiAgfVxyXG5cclxuICBvbk5ld0NvbnZlcnNhdGlvbigpOiB2b2lkIHtcclxuICAgIHRoaXMuc3RvcmUuc2V0VmlldygnbmV3LWNvbnZlcnNhdGlvbicpO1xyXG4gIH1cclxuXHJcbiAgb25DcmVhdGVHcm91cCgpOiB2b2lkIHtcclxuICAgIHRoaXMuc3RvcmUuc2V0VmlldygnZ3JvdXAtbWFuYWdlcicpO1xyXG4gIH1cclxuXHJcbiAgb25Db250ZXh0TWVudShldmVudDogTW91c2VFdmVudCwgaXRlbTogSW5ib3hJdGVtKTogdm9pZCB7XHJcbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gICAgZXZlbnQuc3RvcFByb3BhZ2F0aW9uKCk7XHJcbiAgICB0aGlzLmNvbnRleHRNZW51ID0geyB4OiBldmVudC5jbGllbnRYLCB5OiBldmVudC5jbGllbnRZLCBpdGVtIH07XHJcbiAgfVxyXG5cclxuICBjbG9zZUNvbnRleHRNZW51KCk6IHZvaWQge1xyXG4gICAgdGhpcy5jb250ZXh0TWVudSA9IG51bGw7XHJcbiAgfVxyXG5cclxuICBjbGVhckNoYXQoKTogdm9pZCB7XHJcbiAgICBpZiAoIXRoaXMuY29udGV4dE1lbnUpIHJldHVybjtcclxuICAgIGNvbnN0IGlkID0gdGhpcy5jb250ZXh0TWVudS5pdGVtLmNvbnZlcnNhdGlvbl9pZDtcclxuICAgIHRoaXMuc3RvcmUuY2xlYXJDb252ZXJzYXRpb24oaWQpO1xyXG4gICAgdGhpcy5jb250ZXh0TWVudSA9IG51bGw7XHJcbiAgfVxyXG5cclxuICBkZWxldGVDaGF0KCk6IHZvaWQge1xyXG4gICAgaWYgKCF0aGlzLmNvbnRleHRNZW51KSByZXR1cm47XHJcbiAgICBjb25zdCBpdGVtID0gdGhpcy5jb250ZXh0TWVudS5pdGVtO1xyXG4gICAgaWYgKGl0ZW0uaXNfZ3JvdXApIHtcclxuICAgICAgdGhpcy5zdG9yZS5kZWxldGVHcm91cChpdGVtLmNvbnZlcnNhdGlvbl9pZCk7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICB0aGlzLnN0b3JlLmRlbGV0ZUNvbnZlcnNhdGlvbihpdGVtLmNvbnZlcnNhdGlvbl9pZCk7XHJcbiAgICB9XHJcbiAgICB0aGlzLmNvbnRleHRNZW51ID0gbnVsbDtcclxuICB9XHJcblxyXG4gIGZvcm1hdFRpbWUoZGF0ZVN0cjogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIGlmICghZGF0ZVN0cikgcmV0dXJuICcnO1xyXG4gICAgY29uc3QgZGF0ZSA9IG5ldyBEYXRlKGRhdGVTdHIpO1xyXG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcclxuICAgIGNvbnN0IGRpZmZNcyA9IG5vdy5nZXRUaW1lKCkgLSBkYXRlLmdldFRpbWUoKTtcclxuICAgIGNvbnN0IGRpZmZNaW5zID0gTWF0aC5mbG9vcihkaWZmTXMgLyA2MDAwMCk7XHJcbiAgICBjb25zdCBkaWZmSG91cnMgPSBNYXRoLmZsb29yKGRpZmZNcyAvIDM2MDAwMDApO1xyXG4gICAgY29uc3QgZGlmZkRheXMgPSBNYXRoLmZsb29yKGRpZmZNcyAvIDg2NDAwMDAwKTtcclxuXHJcbiAgICBpZiAoZGlmZk1pbnMgPCAxKSByZXR1cm4gJ25vdyc7XHJcbiAgICBpZiAoZGlmZk1pbnMgPCA2MCkgcmV0dXJuIGAke2RpZmZNaW5zfW1gO1xyXG4gICAgaWYgKGRpZmZIb3VycyA8IDI0KSByZXR1cm4gYCR7ZGlmZkhvdXJzfWhgO1xyXG4gICAgaWYgKGRpZmZEYXlzIDwgNykgcmV0dXJuIGAke2RpZmZEYXlzfWRgO1xyXG5cclxuICAgIHJldHVybiBkYXRlLnRvTG9jYWxlRGF0ZVN0cmluZygnZW4tR0InLCB7IGRheTogJ251bWVyaWMnLCBtb250aDogJ3Nob3J0JyB9KTtcclxuICB9XHJcbn1cclxuIl19