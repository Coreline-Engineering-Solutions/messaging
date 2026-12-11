import * as i0 from '@angular/core';
import { InjectionToken, Inject, Injectable, Component, EventEmitter, Output, ViewChild, Input, ViewChildren, ViewEncapsulation } from '@angular/core';
import { BehaviorSubject, of, Subject, from, throwError, Observable, forkJoin, combineLatest, Subscription, switchMap, debounceTime } from 'rxjs';
import { tap, map, catchError, concatMap, toArray, filter } from 'rxjs/operators';
import * as i1 from '@angular/common/http';
import { HttpParams, HttpErrorResponse } from '@angular/common/http';
import * as i3 from '@angular/common';
import { CommonModule } from '@angular/common';
import * as i4 from '@angular/forms';
import { FormsModule } from '@angular/forms';
import * as i5 from '@angular/material/icon';
import { MatIconModule } from '@angular/material/icon';
import * as i6 from '@angular/material/button';
import { MatButtonModule } from '@angular/material/button';
import * as i8 from '@angular/material/tooltip';
import { MatTooltipModule } from '@angular/material/tooltip';
import * as i7 from '@angular/material/core';
import { MatRippleModule, MatNativeDateModule } from '@angular/material/core';
import * as i9 from '@angular/material/progress-spinner';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import * as i5$1 from '@angular/platform-browser';
import * as i4$1 from '@angular/material/menu';
import { MatMenuModule } from '@angular/material/menu';
import * as i7$1 from '@angular/material/input';
import { MatInputModule } from '@angular/material/input';
import * as i8$1 from '@angular/material/form-field';
import { MatFormFieldModule } from '@angular/material/form-field';
import * as i10 from '@angular/material/datepicker';
import { MatDatepickerModule } from '@angular/material/datepicker';

const MESSAGING_CONFIG = new InjectionToken('MESSAGING_CONFIG');

/** Get display name: username > first_name > email */
function getContactDisplayName(contact) {
    if (contact.username)
        return contact.username;
    if (contact.first_name) {
        return contact.last_name
            ? `${contact.first_name} ${contact.last_name}`
            : contact.first_name;
    }
    return contact.email;
}
function isProjectConversation(item) {
    const isProject = item.is_project === true || item.is_project === 'true' || item.is_project === 'True';
    const type = item.conversation_type?.toLowerCase();
    return isProject || type === 'project' || type === 'project_container' || type === 'project_subgroup' || !!item.project_gid;
}
function isProjectSubgroup(item) {
    return item.is_project_subgroup === true ||
        item.is_project_subgroup === 'true' ||
        item.is_project_subgroup === 'True' ||
        item.conversation_type?.toLowerCase() === 'project_subgroup';
}
function isProjectContainer(item) {
    return isProjectConversation(item) && !isProjectSubgroup(item);
}
const PLAIN_TEXT_MESSAGE_PREFIX = '[messaging:plain-text]\n';
/** Get display name from message sender fields */
function getMessageSenderName(msg) {
    if (msg.sender_name)
        return msg.sender_name;
    if (msg.sender_first_name) {
        return msg.sender_last_name
            ? `${msg.sender_first_name} ${msg.sender_last_name}`
            : msg.sender_first_name;
    }
    return msg.sender_username || 'Unknown';
}
/**
 * Helper function to create a Contact object from common user data shapes.
 * Reduces boilerplate when integrating with existing auth systems.
 *
 * **`contact_id` must match your backend**
 * The current CES messaging API resolves the canonical contact through
 * `/messaging/auth/me` using `X-Messaging-Session`. Prefer that session refresh path
 * over building contacts from email in host apps.
 *
 * @param user - User object with email and optional fields
 * @param sessionGid - Session GUID from authentication
 * @param contactIdHint - Optional field name for `contact_id` (see `MessagingConfig.contactIdHint`)
 * @returns Contact object ready for `setSession()`
 *
 * @example
 * // Backend expects numeric id — use AuthService.refreshMessagingSession() first,
 * // then set contact_id from the returned contact.
 * // const numericId = refreshedContact.contact_id;
 * // createContactFromUser({ ...user, id: numericId }, sessionGid, 'id');
 *
 * @example
 * // Using email as contact_id (only if your backend truly accepts email in paths)
 * const contact = createContactFromUser({
 *   email: 'user@example.com',
 *   firstName: 'John',
 *   lastName: 'Doe',
 *   company: 'Acme Corp'
 * }, sessionGid);
 *
 * @example
 * const contact = createContactFromUser({
 *   email: 'user@example.com',
 *   id: '12345',
 *   firstName: 'John'
 * }, sessionGid, 'id');
 *
 * messagingAuth.setSession(sessionGid, contact);
 */
function createContactFromUser(user, sessionGid, contactIdHint) {
    // Determine contact_id based on hint or default to email
    let contactId = user.email;
    if (contactIdHint && user[contactIdHint]) {
        contactId = String(user[contactIdHint]);
    }
    return {
        contact_id: contactId,
        user_gid: sessionGid,
        email: user.email,
        first_name: user.firstName || '',
        last_name: user.lastName || '',
        company_name: user.company || '',
        is_active: true
    };
}

/**
 * One-shot dev warnings for common misconfiguration. Safe to call from services;
 * each logical warning fires at most once per process for a given contact id / prefix check.
 */
const warnedEmailLikeContactIds = new Set();
let warnedWsApiPrefixMismatch = false;
function warnEmailLikeContactId(contactId) {
    if (!contactId?.includes('@'))
        return;
    if (warnedEmailLikeContactIds.has(contactId))
        return;
    warnedEmailLikeContactIds.add(contactId);
}
function warnIfWsBaseUrlMissingApiPrefixWhenApiHasIt(apiBaseUrl, wsBaseUrl) {
    if (warnedWsApiPrefixMismatch)
        return;
    const api = apiBaseUrl ?? '';
    const ws = wsBaseUrl ?? '';
    if (!api.includes('/api') || ws.includes('/api'))
        return;
    warnedWsApiPrefixMismatch = true;
}

class AuthService {
    http;
    config;
    sessionGid$ = new BehaviorSubject(null);
    currentContact$ = new BehaviorSubject(null);
    session$ = this.sessionGid$.asObservable();
    contact$ = this.currentContact$.asObservable();
    constructor(http, config) {
        this.http = http;
        this.config = config;
        const saved = localStorage.getItem('messaging_session');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                this.sessionGid$.next(parsed.session_gid);
                if (parsed.contact) {
                    this.currentContact$.next(parsed.contact);
                }
            }
            catch { /* ignore */ }
        }
    }
    get sessionGid() {
        return this.sessionGid$.value;
    }
    get currentContact() {
        return this.currentContact$.value;
    }
    get contactId() {
        return this.currentContact$.value?.contact_id ?? null;
    }
    login(email, password, apiBaseUrlOverride) {
        const base = (apiBaseUrlOverride ?? this.config.apiBaseUrl).replace(/\/$/, '');
        return this.http.post(`${base}/auth`, {
            function: '_login',
            email,
            password,
        }).pipe(tap((res) => {
            this.sessionGid$.next(res.session_gid);
            this.persistSession();
        }));
    }
    setSession(sessionGid, contact) {
        warnEmailLikeContactId(contact.contact_id);
        this.sessionGid$.next(sessionGid);
        this.currentContact$.next(contact);
        this.persistSession();
    }
    setDemoSession(sessionGid, contact) {
        this.setSession(sessionGid, contact);
    }
    logout() {
        this.sessionGid$.next(null);
        this.currentContact$.next(null);
        localStorage.removeItem('messaging_session');
    }
    isAuthenticated() {
        return !!this.sessionGid$.value && !!this.currentContact$.value;
    }
    refreshMessagingSession() {
        const token = this.sessionGid$.value;
        if (!token)
            return of(null);
        return this.http.get(`${this.config.apiBaseUrl}/messaging/auth/me`, {
            headers: {
                'X-Messaging-Session': token,
            },
        }).pipe(map((res) => {
            const existing = this.currentContact$.value;
            const contact = {
                contact_id: String(res.contact_id),
                user_gid: String(res.user_gid || existing?.user_gid || ''),
                email: String(res.email || existing?.email || ''),
                username: existing?.username,
                first_name: existing?.first_name,
                last_name: existing?.last_name,
                company_name: existing?.company_name || '',
                profile_image_url: existing?.profile_image_url,
                phone: existing?.phone,
                is_active: true,
            };
            this.currentContact$.next(contact);
            this.persistSession();
            return contact;
        }), catchError(() => {
            this.logout();
            return of(null);
        }));
    }
    persistSession() {
        const data = {
            session_gid: this.sessionGid$.value,
            contact: this.currentContact$.value,
        };
        localStorage.setItem('messaging_session', JSON.stringify(data));
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: AuthService, deps: [{ token: i1.HttpClient }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: AuthService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: AuthService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class MessagingApiService {
    http;
    auth;
    config;
    base;
    activeDbGid = null;
    constructor(http, auth, config) {
        this.http = http;
        this.auth = auth;
        this.config = config;
        this.base = `${this.config.apiBaseUrl}/messaging`;
    }
    authOptions(options = {}) {
        const sessionGid = this.auth.sessionGid;
        if (!sessionGid)
            return options;
        return {
            ...options,
            headers: {
                ...(options.headers || {}),
                'X-Messaging-Session': sessionGid,
            },
        };
    }
    sessionBody(body = {}) {
        return body;
    }
    setActiveDbGid(dbGid) {
        const normalized = String(dbGid || '').trim();
        this.activeDbGid = normalized || null;
    }
    // ── Inbox ──
    getInbox(contactId) {
        warnEmailLikeContactId(contactId);
        let params = new HttpParams();
        if (this.activeDbGid)
            params = params.set('db_gid', this.activeDbGid);
        return this.http.get(`${this.base}/my-inbox`, this.authOptions({ params }));
    }
    // ── Messages ──
    getMessages(conversationId, contactId, beforeMessageId, limit = 50) {
        let params = new HttpParams().set('limit', limit.toString());
        if (beforeMessageId) {
            params = params.set('before', beforeMessageId);
        }
        return this.http.get(`${this.base}/conversations/${conversationId}/messages`, this.authOptions({ params }));
    }
    sendMessage(conversationId, senderContactId, content, messageType = 'TEXT', mediaUrl) {
        const body = this.sessionBody({
            content,
        });
        return this.http.post(`${this.base}/conversations/${conversationId}/messages`, body, this.authOptions());
    }
    sendDirectMessage(senderContactId, recipientContactId, content, messageType = 'TEXT') {
        return this.http.post(`${this.base}/direct-messages`, this.sessionBody({
            recipient_id: parseInt(recipientContactId),
            content,
        }), this.authOptions());
    }
    markConversationRead(conversationId, contactId) {
        return this.http.post(`${this.base}/conversations/${conversationId}/read`, this.sessionBody(), this.authOptions());
    }
    // ── Conversations ──
    createConversation(creatorContactId, participantContactIds, name) {
        return this.http.post(`${this.base}/conversations`, this.sessionBody({
            participants: participantContactIds.map(id => parseInt(id)),
            name: name || null,
        }), this.authOptions());
    }
    getDirectConversation(contactA, contactB) {
        const params = new HttpParams().set('contactB', contactB);
        return this.http.get(`${this.base}/conversations/direct`, this.authOptions({ params }));
    }
    getConversationParticipants(conversationId) {
        return this.http.get(`${this.base}/conversations/${conversationId}/participants`, this.authOptions());
    }
    // ── Contacts ──
    getVisibleContacts(contactId) {
        warnEmailLikeContactId(contactId);
        return this.http.get(`${this.base}/my-visible-contacts`, this.authOptions());
    }
    getEligibleProjectUsers(dbGid, projectGid) {
        return this.http.get(`${this.base}/project-groups/${encodeURIComponent(dbGid)}/${encodeURIComponent(projectGid)}/eligible-users`, this.authOptions());
    }
    checkContactProfile(contactId, updates) {
        return this.http.post(`${this.base}/contacts/check`, this.sessionBody(), this.authOptions());
    }
    // ── Groups ──
    manageGroup(contactId, action, conversationId, groupName, participantContactIds) {
        const payload = {};
        if (conversationId)
            payload.conversation_id = parseInt(conversationId);
        if (groupName)
            payload.name = groupName;
        if (participantContactIds)
            payload.participant_ids = participantContactIds.map(id => parseInt(id));
        if (action === 'remove')
            payload.contact_id = parseInt(contactId);
        return this.http.post(`${this.base}/groups`, {
            ...this.sessionBody(),
            action,
            payload,
        }, this.authOptions());
    }
    // ── Delete / Clear ──
    deleteConversation(conversationId, contactId) {
        return this.http.post(`${this.base}/conversations/${conversationId}/delete`, {
            contactId,
        }, this.authOptions());
    }
    clearConversation(conversationId, contactId) {
        return this.http.post(`${this.base}/conversations/${conversationId}/clear`, {
            contactId,
        }, this.authOptions());
    }
    deleteGroup(conversationId, contactId) {
        return this.manageGroup(contactId, 'remove', conversationId);
    }
    setGroupAdmin(conversationId, contactId, isAdmin) {
        return this.http.post(`${this.base}/groups/${encodeURIComponent(conversationId)}/admins/${encodeURIComponent(contactId)}`, this.sessionBody({ is_admin: isAdmin }), this.authOptions());
    }
    createProjectSubgroup(parentConversationId, payload) {
        return this.http.post(`${this.base}/project-groups/${encodeURIComponent(parentConversationId)}/subgroups`, this.sessionBody(payload), this.authOptions());
    }
    updateProjectSubgroup(conversationId, payload) {
        return this.http.patch(`${this.base}/project-subgroups/${encodeURIComponent(conversationId)}`, this.sessionBody(payload), this.authOptions());
    }
    // ── Attachments ──
    uploadAttachment(file) {
        const formData = new FormData();
        formData.append('file', file, file.name);
        return this.http.post(`${this.base}/attachments/upload`, formData, this.authOptions());
    }
    // ── Reactions ──
    addReaction(messageId, contactId, emoji) {
        return this.http.post(`${this.base}/messages/${messageId}/reactions`, this.sessionBody({
            emoji,
        }), this.authOptions());
    }
    removeReaction(messageId, contactId, emoji) {
        return this.http.delete(`${this.base}/messages/${messageId}/reactions`, this.authOptions({
            body: this.sessionBody({
                emoji,
            }),
        }));
    }
    getReactions(messageId) {
        return this.http.get(`${this.base}/messages/${messageId}/reactions`, this.authOptions());
    }
    // ── Threads ──
    getThreadMessages(parentMessageId, contactId) {
        return this.http.get(`${this.base}/messages/${parentMessageId}/thread`, this.authOptions());
    }
    sendThreadReply(parentMessageId, senderContactId, content) {
        return this.http.post(`${this.base}/messages/${parentMessageId}/replies`, this.sessionBody({
            content,
        }), this.authOptions());
    }
    // ── Message Actions ──
    editMessage(messageId, contactId, newContent) {
        return this.http.put(`${this.base}/messages/${messageId}`, this.sessionBody({
            content: newContent,
        }), this.authOptions());
    }
    deleteMessage(messageId, contactId) {
        return this.http.delete(`${this.base}/messages/${messageId}`, this.authOptions({
            body: this.sessionBody(),
        }));
    }
    pinMessage(messageId, conversationId, contactId) {
        return this.http.post(`${this.base}/messages/${messageId}/pin`, {
            conversationId,
            contactId,
        }, this.authOptions());
    }
    unpinMessage(messageId, contactId) {
        return this.http.delete(`${this.base}/messages/${messageId}/pin`, this.authOptions({
            body: {
                contactId,
            },
        }));
    }
    // ── Presence ──
    updatePresence(contactId, status, customStatus) {
        warnEmailLikeContactId(contactId);
        return this.http.put(`${this.base}/contacts/${contactId}/presence`, this.sessionBody({ status, custom_status: customStatus }), this.authOptions());
    }
    getPresence(contactId) {
        warnEmailLikeContactId(contactId);
        return this.http.get(`${this.base}/contacts/${contactId}/presence`, this.authOptions());
    }
    // ── Search ──
    searchMessages(contactId, query, conversationId) {
        return this.http.post(`${this.base}/search`, this.sessionBody({
            query,
            conversation_id: conversationId ? parseInt(conversationId) : null,
        }), this.authOptions());
    }
    // ── Notifications ──
    updateNotificationSettings(conversationId, contactId, settings) {
        return this.http.put(`${this.base}/conversations/${conversationId}/notifications`, {
            contactId,
            ...settings,
        }, this.authOptions());
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingApiService, deps: [{ token: i1.HttpClient }, { token: AuthService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingApiService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingApiService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: AuthService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class MessagingWebSocketService {
    config;
    ws = null;
    reconnectAttempts = 0;
    maxReconnectAttempts = 10;
    reconnectTimer = null;
    pingInterval = null;
    subscribedConversations = new Set();
    contactId = null;
    sessionGid = null;
    messages$ = new Subject();
    connectionStatus$ = new BehaviorSubject('disconnected');
    onMessage$ = this.messages$.asObservable();
    status$ = this.connectionStatus$.asObservable();
    constructor(config) {
        this.config = config;
    }
    get isConnected() {
        return this.ws?.readyState === WebSocket.OPEN;
    }
    connect(contactId, sessionGid) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.contactId === contactId) {
            return;
        }
        this.contactId = contactId;
        this.sessionGid = sessionGid;
        this.reconnectAttempts = 0;
        this.doConnect();
    }
    /** Drop any in-flight or previous socket so a new WebSocket() never overlaps CONNECTING + OPEN. */
    abandonCurrentSocket() {
        if (!this.ws)
            return;
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        try {
            this.ws.close();
        }
        catch {
            /* ignore */
        }
        this.ws = null;
    }
    disconnect() {
        this.stopPing();
        clearTimeout(this.reconnectTimer);
        this.abandonCurrentSocket();
        this.connectionStatus$.next('disconnected');
    }
    subscribe(conversationId) {
        this.subscribedConversations.add(conversationId);
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.send({ type: 'subscribe', conversation_id: conversationId });
        }
    }
    unsubscribe(conversationId) {
        this.subscribedConversations.delete(conversationId);
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.send({ type: 'unsubscribe', conversation_id: conversationId });
        }
    }
    subscribeAll(conversationIds) {
        conversationIds.forEach((id) => this.subscribe(id));
    }
    ngOnDestroy() {
        this.disconnect();
        this.messages$.complete();
    }
    doConnect() {
        if (!this.contactId || !this.sessionGid)
            return;
        this.connectionStatus$.next('connecting');
        warnIfWsBaseUrlMissingApiPrefixWhenApiHasIt(this.config.apiBaseUrl, this.config.wsBaseUrl);
        warnEmailLikeContactId(this.contactId);
        this.abandonCurrentSocket();
        try {
            this.ws = new WebSocket(`${this.config.wsBaseUrl}/messaging/ws/${this.contactId}`);
        }
        catch {
            this.attemptReconnect();
            return;
        }
        this.ws.onopen = () => {
            this.connectionStatus$.next('connected');
            this.reconnectAttempts = 0;
            this.authenticate();
            this.resubscribe();
            this.startPing();
        };
        this.ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.type === 'auth_success') {
                    this.connectionStatus$.next('authenticated');
                }
                this.messages$.next(msg);
            }
            catch {
            }
        };
        this.ws.onerror = () => {
            // onerror is followed by onclose
        };
        this.ws.onclose = (event) => {
            this.connectionStatus$.next('disconnected');
            this.stopPing();
            this.attemptReconnect();
        };
    }
    authenticate() {
        this.send({ type: 'auth', session_gid: this.sessionGid });
    }
    resubscribe() {
        this.subscribedConversations.forEach((id) => {
            this.send({ type: 'subscribe', conversation_id: id });
        });
    }
    attemptReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts)
            return;
        const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
        this.reconnectTimer = setTimeout(() => this.doConnect(), delay);
        this.reconnectAttempts++;
    }
    startPing() {
        this.stopPing();
        this.pingInterval = setInterval(() => {
            this.send({ type: 'ping' });
        }, 25000);
    }
    stopPing() {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
    }
    send(data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
        }
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingWebSocketService, deps: [{ token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingWebSocketService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingWebSocketService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

/** Sentinel prefix — never send these IDs to any API. */
const TEMP_PREFIX = 'temp-';
function isTempId(id) {
    return !id || id.startsWith(TEMP_PREFIX);
}
function isStructuredId(id) {
    const value = String(id || '').trim();
    return value.startsWith('{') || value.startsWith('[');
}
class MessagingFileService {
    http;
    auth;
    config;
    /** Base URL, e.g. https://api.example.com/api */
    base;
    /** Ordered fallback lists — tried top-to-bottom on 404 / network error. */
    uploadEndpoints;
    retrieveEndpoints;
    deleteEndpoints;
    /** In-session cache: file_id → data URL. Cleared on page reload. */
    mediaCache = new Map();
    mediaFailures = new Set();
    constructor(http, auth, config) {
        this.http = http;
        this.auth = auth;
        this.config = config;
        this.base = this.config.apiBaseUrl.replace(/\/+$/, '');
        this.uploadEndpoints = [`${this.base}/storage/upload`, `${this.base}/files/upload`, `${this.base}/messaging/storage/upload`, `${this.base}/messaging/files/upload`];
        this.retrieveEndpoints = [`${this.base}/storage/retrieve`, `${this.base}/files/retrieve`, `${this.base}/messaging/storage/retrieve`, `${this.base}/messaging/files/retrieve`];
        this.deleteEndpoints = [`${this.base}/storage/delete`, `${this.base}/files/delete`, `${this.base}/messaging/storage/delete`, `${this.base}/messaging/files/delete`];
    }
    authOptions(options = {}) {
        const token = this.auth.sessionGid;
        if (!token)
            return options;
        return {
            ...options,
            headers: {
                ...(options.headers || {}),
                'X-Messaging-Session': token,
            },
        };
    }
    // ── Upload ───────────────────────────────────────────────────────────────
    uploadFile(file, category = 'messaging_attachments') {
        const makeBody = () => {
            const fd = new FormData();
            fd.append('file', file, file.name);
            fd.append('category', category);
            return fd;
        };
        return this.tryEndpoints(this.uploadEndpoints, makeBody);
    }
    uploadFiles(files) {
        if (files.length === 0)
            return of([]);
        return from(files).pipe(concatMap((file) => this.uploadFile(file)), toArray());
    }
    // ── Retrieve ─────────────────────────────────────────────────────────────
    retrieveFile(fileId) {
        if (isTempId(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: upload not complete yet.'));
        }
        if (isStructuredId(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: invalid structured attachment id.'));
        }
        if (this.mediaFailures.has(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: previous retrieve failed.'));
        }
        const makeBody = () => {
            const fd = new FormData();
            fd.append('file_id', fileId);
            return fd;
        };
        return this.tryEndpoints(this.retrieveEndpoints, makeBody, false).pipe(catchError((err) => {
            this.mediaFailures.add(fileId);
            return throwError(() => err);
        }));
    }
    /**
     * Returns a data URL for the given file_id.
     * Cached in memory for the session lifetime — never re-fetched if already loaded.
     */
    getFileDataUrl(fileId) {
        if (isTempId(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: upload not complete yet.'));
        }
        if (isStructuredId(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: invalid structured attachment id.'));
        }
        if (this.mediaFailures.has(fileId)) {
            return throwError(() => new Error('Cannot retrieve file: previous retrieve failed.'));
        }
        const cached = this.mediaCache.get(fileId);
        if (cached)
            return of(cached);
        return this.retrieveFile(fileId).pipe(map((r) => `data:${r.mime_type};base64,${r.base64_data}`), tap((dataUrl) => this.mediaCache.set(fileId, dataUrl)));
    }
    /** Synchronous cache lookup — null if not loaded yet. */
    getCachedDataUrl(fileId) {
        if (isTempId(fileId) || isStructuredId(fileId) || this.mediaFailures.has(fileId))
            return null;
        return this.mediaCache.get(fileId) ?? null;
    }
    /** Pre-warm cache for a list of file IDs (fire-and-forget, skips temp/cached). */
    prewarmCache(fileIds) {
        for (const id of fileIds) {
            if (!isTempId(id) && !isStructuredId(id) && !this.mediaFailures.has(id) && !this.mediaCache.has(id)) {
                this.getFileDataUrl(id).subscribe({ error: () => { } });
            }
        }
    }
    // ── Delete ────────────────────────────────────────────────────────────────
    deleteFile(fileId) {
        if (isTempId(fileId) || isStructuredId(fileId)) {
            return of(null);
        }
        this.mediaCache.delete(fileId);
        const makeBody = () => {
            const fd = new FormData();
            fd.append('file_id', fileId);
            return fd;
        };
        return this.tryEndpoints(this.deleteEndpoints, makeBody, false);
    }
    // ── Send message with attachments ────────────────────────────────────────
    sendMessageWithAttachments(conversationId, senderContactId, content, fileIds, filenames, mimeTypes = []) {
        // Guard: never send temp file IDs to the backend
        const realIds = fileIds.filter(id => !isTempId(id));
        if (realIds.length !== fileIds.length) {
            return throwError(() => new Error('Upload not finished — cannot attach temp file.'));
        }
        const messagingBase = `${this.base}/messaging`;
        return this.http.post(`${messagingBase}/conversations/${conversationId}/messages`, {
            content: content || '',
            attachment_ids: realIds,
            filenames,
            mime_types: mimeTypes,
        }, this.authOptions());
    }
    // ── Fallback engine ───────────────────────────────────────────────────────
    /**
     * POST each URL in `urls` sequentially (using the body from `bodyFn()`).
     * Falls back to the next URL only on 404 or network error (status 0).
     * Logs every attempt with its result.
     */
    tryEndpoints(urls, bodyFn, fallbackOnNetwork = true) {
        if (urls.length === 0) {
            return throwError(() => new Error('All storage endpoints exhausted.'));
        }
        const [url, ...rest] = urls;
        return this.http.post(url, bodyFn(), this.authOptions()).pipe(catchError((err) => {
            // Only fall through on not-found or network issues
            if ((err.status === 404 || (fallbackOnNetwork && err.status === 0)) && rest.length > 0) {
                return this.tryEndpoints(rest, bodyFn, fallbackOnNetwork);
            }
            // Translate to a friendly error
            return throwError(() => this.toFriendlyError(err, url));
        }));
    }
    toFriendlyError(err, url) {
        const detail = err.error?.detail || err.error?.message || '';
        if (err.status === 404 && detail.toLowerCase().includes('not found')) {
            return new Error('Attachment not available or not uploaded yet.');
        }
        if (err.status === 401)
            return new Error('Unauthorized — check storage API key configuration.');
        if (err.status === 0)
            return new Error('Network error — storage service unreachable.');
        return new Error(detail || `Storage request failed (${err.status}) — ${url}`);
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingFileService, deps: [{ token: i1.HttpClient }, { token: AuthService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingFileService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingFileService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: AuthService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class MessagingAuthBridgeService {
    http;
    config;
    constructor(http, config) {
        this.http = http;
        this.config = config;
    }
    /**
     * Authenticate with auth-api using email and password.
     * Returns session_gid and contact information.
     */
    authenticateForMessaging(email, password) {
        return this.http.post(`${this.config.apiBaseUrl}/auth`, {
            function: '_login',
            email,
            password
        }).pipe(map(response => {
            const session = {
                session_gid: response.session_gid,
                session_expires: response.session_expires
            };
            const contact = {
                contact_id: response.contact_id || response.user_id,
                user_gid: response.user_gid || response.session_gid,
                first_name: response.first_name || email.split('@')[0],
                last_name: response.last_name || '',
                email: email,
                company_name: response.company_name || 'Coreline Engineering Solutions',
                is_active: true
            };
            return { session, contact };
        }), catchError(error => {
            return throwError(() => error);
        }));
    }
    /**
     * Check if a messaging session exists in localStorage.
     */
    hasStoredSession() {
        const stored = localStorage.getItem('messaging_session');
        if (!stored)
            return false;
        try {
            const parsed = JSON.parse(stored);
            return !!parsed.session_gid && !!parsed.contact;
        }
        catch {
            return false;
        }
    }
    /**
     * Attempt to use existing session to get messaging session.
     */
    initializeFromExistingSession(email) {
        if (this.hasStoredSession()) {
            return of(null); // Already authenticated
        }
        return of(null);
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingAuthBridgeService, deps: [{ token: i1.HttpClient }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingAuthBridgeService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingAuthBridgeService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class MessagingStoreService {
    auth;
    api;
    wsService;
    config;
    // ── State subjects ──
    inbox$ = new BehaviorSubject([]);
    messagesMap$ = new BehaviorSubject(new Map());
    openChats$ = new BehaviorSubject([]);
    visibleContacts$ = new BehaviorSubject([]);
    panelOpen$ = new BehaviorSubject(false);
    activeView$ = new BehaviorSubject('inbox');
    activeTicketRef$ = new BehaviorSubject(null);
    ticketReturnView = 'inbox';
    sidebarSide$ = new BehaviorSubject(localStorage.getItem('messaging_sidebar_side') || 'right');
    activeConversationId$ = new BehaviorSubject(null);
    pendingDmRecipient$ = new BehaviorSubject(null);
    totalUnread$ = new BehaviorSubject(0);
    loadingMessages$ = new BehaviorSubject(false);
    panelPosition$ = new BehaviorSubject(null);
    panelSize$ = new BehaviorSubject({ width: 380, height: 560 });
    wasOpenBeforeDrag$ = new BehaviorSubject(false);
    panelFloating$ = new BehaviorSubject(false);
    notificationVolume$ = new BehaviorSubject(Number(localStorage.getItem('messaging_notification_volume') ?? '0.35'));
    notificationsMuted$ = new BehaviorSubject(localStorage.getItem('messaging_notifications_muted') === 'true');
    messageTextScale$ = new BehaviorSubject(Number(localStorage.getItem('messaging_message_text_scale') ?? '1'));
    codeTextScale$ = new BehaviorSubject(Number(localStorage.getItem('messaging_code_text_scale') ?? '1'));
    toast$ = new BehaviorSubject(null);
    removedGroupIds$ = new BehaviorSubject(new Set());
    mentionConversationIds$ = new BehaviorSubject(new Set());
    groupMembershipVersion$ = new BehaviorSubject(0);
    activeDbGid$ = new BehaviorSubject(null);
    // ── Public observables ──
    inbox = this.inbox$.asObservable();
    messagesMap = this.messagesMap$.asObservable();
    openChats = this.openChats$.asObservable();
    visibleContacts = this.visibleContacts$.asObservable();
    panelOpen = this.panelOpen$.asObservable();
    activeView = this.activeView$.asObservable();
    activeTicketRef = this.activeTicketRef$.asObservable();
    activeConversationId = this.activeConversationId$.asObservable();
    totalUnread = this.totalUnread$.asObservable();
    loadingMessages = this.loadingMessages$.asObservable();
    wsStatus = new Observable();
    panelPosition = this.panelPosition$.asObservable();
    panelSize = this.panelSize$.asObservable();
    wasOpenBeforeDrag = this.wasOpenBeforeDrag$.asObservable();
    sidebarSide = this.sidebarSide$.asObservable();
    panelFloating = this.panelFloating$.asObservable();
    notificationVolume = this.notificationVolume$.asObservable();
    notificationsMuted = this.notificationsMuted$.asObservable();
    messageTextScale = this.messageTextScale$.asObservable();
    codeTextScale = this.codeTextScale$.asObservable();
    toast = this.toast$.asObservable();
    removedGroupIds = this.removedGroupIds$.asObservable();
    mentionConversationIds = this.mentionConversationIds$.asObservable();
    groupMembershipVersion = this.groupMembershipVersion$.asObservable();
    activeDbGid = this.activeDbGid$.asObservable();
    wsSub = null;
    destroy$ = new Subject();
    pollTimer = null;
    groupSettings$ = new BehaviorSubject(null);
    deletingConversationIds = new Set();
    removalToastShown = new Set();
    toastTimer = null;
    groupSettings = this.groupSettings$.asObservable();
    constructor(auth, api, wsService, config) {
        this.auth = auth;
        this.api = api;
        this.wsService = wsService;
        this.config = config;
        this.wsStatus = this.wsService.status$;
    }
    get projectGroupsEnabled() {
        return this.config.enableProjectGroups === true;
    }
    // ── Initialization ──
    initialize() {
        if (!this.auth.isAuthenticated())
            return;
        this.auth.refreshMessagingSession().subscribe({
            next: (contact) => {
                if (!contact) {
                    this.teardown();
                    return;
                }
                this.initializeWithVerifiedSession();
            },
            error: () => this.teardown(),
        });
    }
    initializeWithVerifiedSession() {
        const contactId = this.auth.contactId;
        const sessionGid = this.auth.sessionGid;
        this.loadInbox();
        this.loadVisibleContacts();
        this.wsService.connect(contactId, sessionGid);
        this.listenWebSocket();
        this.startPolling();
    }
    teardown() {
        this.stopPolling();
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        this.wsService.disconnect();
        this.wsSub?.unsubscribe();
        this.inbox$.next([]);
        this.messagesMap$.next(new Map());
        this.openChats$.next([]);
        this.panelOpen$.next(false);
        this.activeView$.next('inbox');
        this.activeConversationId$.next(null);
        this.totalUnread$.next(0);
        this.deletingConversationIds.clear();
        this.removalToastShown.clear();
        this.removedGroupIds$.next(new Set());
        this.mentionConversationIds$.next(new Set());
        this.groupMembershipVersion$.next(0);
        this.toast$.next(null);
    }
    // ── Polling fallback (inbox only - messages rely on WebSocket) ──
    startPolling() {
        this.stopPolling();
        this.pollTimer = setInterval(() => {
            this.loadInbox();
        }, 30000);
    }
    stopPolling() {
        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
    }
    ngOnDestroy() {
        this.teardown();
        this.destroy$.next();
        this.destroy$.complete();
    }
    // ── Panel controls ──
    togglePanel(buttonX, buttonY) {
        if (buttonX !== undefined && buttonY !== undefined) {
            this.panelPosition$.next({ x: buttonX, y: buttonY });
        }
        this.panelOpen$.next(!this.panelOpen$.value);
    }
    openPanel(buttonX, buttonY) {
        if (buttonX !== undefined && buttonY !== undefined) {
            this.panelPosition$.next({ x: buttonX, y: buttonY });
        }
        this.panelOpen$.next(true);
    }
    closePanel() {
        this.panelOpen$.next(false);
    }
    setPanelSize(width, height) {
        this.panelSize$.next({ width, height });
        localStorage.setItem('messaging_panel_size', JSON.stringify({ width, height }));
    }
    getPanelSize() {
        const saved = localStorage.getItem('messaging_panel_size');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (parsed.width && parsed.height) {
                    this.panelSize$.next(parsed);
                    return parsed;
                }
            }
            catch { }
        }
        return this.panelSize$.value;
    }
    onButtonDragStart() {
        this.wasOpenBeforeDrag$.next(this.panelOpen$.value);
        if (this.panelOpen$.value) {
            this.panelOpen$.next(false);
        }
    }
    onButtonDragEnd(buttonX, buttonY) {
        if (this.wasOpenBeforeDrag$.value) {
            this.openPanel(buttonX, buttonY);
        }
    }
    setView(view) {
        this.activeView$.next(view);
    }
    /** Open a ticket inside the chat so the conversation can reference and update it. */
    openTicket(ticketRef) {
        const ref = (ticketRef || '').trim();
        if (!ref)
            return;
        if (this.activeView$.value !== 'ticket') {
            this.ticketReturnView = this.activeView$.value;
        }
        this.activeTicketRef$.next(ref);
        if (!this.panelOpen$.value)
            this.openPanel();
        this.activeView$.next('ticket');
    }
    closeTicket() {
        const back = this.ticketReturnView === 'ticket' ? 'inbox' : this.ticketReturnView;
        this.activeView$.next(back);
    }
    toggleSidebarSide() {
        const next = this.sidebarSide$.value === 'right' ? 'left' : 'right';
        this.sidebarSide$.next(next);
        localStorage.setItem('messaging_sidebar_side', next);
    }
    setPanelFloating(isFloating) {
        this.panelFloating$.next(isFloating);
    }
    setNotificationVolume(volume) {
        const normalized = Math.max(0, Math.min(1, Number(volume)));
        this.notificationVolume$.next(normalized);
        localStorage.setItem('messaging_notification_volume', String(normalized));
        if (normalized > 0 && this.notificationsMuted$.value) {
            this.setNotificationsMuted(false);
        }
    }
    setNotificationsMuted(muted) {
        this.notificationsMuted$.next(muted);
        localStorage.setItem('messaging_notifications_muted', String(muted));
    }
    setMessageTextScale(scale) {
        const normalized = Math.max(0.8, Math.min(1.5, Number(scale)));
        this.messageTextScale$.next(normalized);
        localStorage.setItem('messaging_message_text_scale', String(normalized));
    }
    setCodeTextScale(scale) {
        const normalized = Math.max(0.8, Math.min(1.5, Number(scale)));
        this.codeTextScale$.next(normalized);
        localStorage.setItem('messaging_code_text_scale', String(normalized));
    }
    testNotificationSound() {
        this.playSoftNotificationSound(true);
    }
    prepareOutgoingMessageContent(content, replyTo, forcePlainText) {
        const body = String(content || '').trim();
        const withReply = !replyTo ? body : (() => {
            const reply = this.createReplyPreview(replyTo);
            const sender = (reply.sender_name || 'message').replace(/\]/g, '').trim();
            const excerpt = this.replyExcerpt(reply.content || '');
            return `[Reply to ${sender}]\n> ${excerpt}\n\n${body}`;
        })();
        return forcePlainText ? `${PLAIN_TEXT_MESSAGE_PREFIX}${withReply}` : withReply;
    }
    createReplyPreview(message) {
        return {
            message_id: String(message.message_id || ''),
            sender_name: getMessageSenderName(message) !== 'Unknown'
                ? getMessageSenderName(message)
                : this.getContactNameById(message.sender_id),
            content: this.replyExcerpt(String(message.content || '')),
        };
    }
    showToast(message, type = 'info', durationMs = 3000) {
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        this.toast$.next({ message, type });
        this.toastTimer = setTimeout(() => {
            this.toast$.next(null);
            this.toastTimer = null;
        }, durationMs);
    }
    getSidebarSide() {
        return this.sidebarSide$.value;
    }
    setActiveDbGid(dbGid) {
        const normalized = String(dbGid || '').trim() || null;
        if (normalized === this.activeDbGid$.value)
            return;
        this.activeDbGid$.next(normalized);
        this.api.setActiveDbGid(normalized);
        this.removeProjectConversationsFromUi();
        if (this.auth.isAuthenticated()) {
            this.loadInbox();
        }
    }
    // ── Inbox ──
    loadInbox() {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.getInbox(contactId).subscribe({
            next: (items) => {
                const mapped = items.map(item => {
                    const isGroup = item.is_group === true || item.is_group === 'True';
                    const isProject = this.projectGroupsEnabled && isProjectConversation(item);
                    const isSubgroup = this.projectGroupsEnabled && isProjectSubgroup(item);
                    const conversationId = String(item.conversation_id);
                    const preview = this.replyBodyText(item.last_message_preview || '');
                    const hasMention = this.mentionConversationIds$.value.has(conversationId) ||
                        (Number(item.unread_count || 0) > 0 && this.messageTextMentionsCurrentUser(preview));
                    if (!isGroup && !item.name && item.other_participant_name) {
                        return { ...item, name: item.other_participant_name, last_message_preview: preview, is_group: false, is_project: isProject, is_project_subgroup: isSubgroup, has_mention: hasMention };
                    }
                    return { ...item, last_message_preview: preview, is_group: isGroup, is_project: isProject, is_project_subgroup: isSubgroup, has_mention: hasMention };
                }).filter(item => (!isProjectConversation(item) || this.projectGroupsEnabled) &&
                    !this.deletingConversationIds.has(String(item.conversation_id)) &&
                    !this.removedGroupIds$.value.has(String(item.conversation_id)));
                this.inbox$.next(mapped);
                this.recalcUnread(mapped);
                const ids = mapped.map((i) => i.conversation_id);
                this.wsService.subscribeAll(ids);
            },
            error: () => { },
        });
    }
    // ── Contacts ──
    loadVisibleContacts() {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.getVisibleContacts(contactId).subscribe({
            next: (contacts) => {
                this.visibleContacts$.next(contacts);
                const currentContact = this.auth.currentContact;
                if (currentContact && currentContact.email) {
                    const match = contacts.find(c => c.email === currentContact.email);
                    if (match &&
                        String(match.contact_id) !== String(currentContact.contact_id)) {
                        this.auth.setSession(this.auth.sessionGid, { ...currentContact, contact_id: match.contact_id });
                        this.wsService.disconnect();
                        this.wsService.connect(match.contact_id, this.auth.sessionGid);
                    }
                }
            },
            error: () => { },
        });
    }
    // ── Conversations ──
    openConversation(conversationId, name, isGroup = false, isProject = false, isProjectSubgroup = false, dbGid, projectGid, parentConversationId, subgroupSubject) {
        if (!conversationId || conversationId === 'undefined') {
            return;
        }
        this.activeConversationId$.next(conversationId);
        this.activeView$.next('chat');
        this.openPanel();
        const chats = this.openChats$.value;
        if (!chats.find((c) => c.conversationId === conversationId)) {
            this.openChats$.next([
                ...chats,
                {
                    conversationId,
                    name,
                    isGroup,
                    isProject,
                    isProjectSubgroup,
                    dbGid,
                    projectGid,
                    parentConversationId,
                    subgroupSubject,
                    isMinimized: false,
                    unreadCount: 0,
                },
            ]);
        }
        const existing = this.messagesMap$.value.get(conversationId);
        if (!existing || existing.length === 0) {
            this.loadMessages(conversationId);
        }
        this.markAsRead(conversationId);
        this.wsService.subscribe(conversationId);
    }
    closeChat(conversationId) {
        const chats = this.openChats$.value.filter((c) => c.conversationId !== conversationId);
        this.openChats$.next(chats);
        if (String(this.activeConversationId$.value) === String(conversationId)) {
            this.activeConversationId$.next(null);
            this.activeView$.next('inbox');
        }
    }
    markGroupRemoved(conversationId) {
        const id = String(conversationId);
        if (!id || id === 'undefined')
            return;
        const next = new Set(this.removedGroupIds$.value);
        next.add(id);
        this.removedGroupIds$.next(next);
        const items = this.inbox$.value.filter(i => String(i.conversation_id) !== id);
        this.inbox$.next(items);
        this.recalcUnread(items);
        if (!this.removalToastShown.has(id)) {
            this.removalToastShown.add(id);
            this.showToast('You were removed from this group', 'info', 5000);
        }
    }
    exitRemovedGroup(conversationId) {
        const id = String(conversationId);
        const next = new Set(this.removedGroupIds$.value);
        next.delete(id);
        this.removedGroupIds$.next(next);
        this.removalToastShown.delete(id);
        this.removeConversationFromUi(id);
    }
    // ── Messages ──
    loadMessages(conversationId, beforeMessageId, skipReactionHydration = false) {
        if (!conversationId || conversationId === 'undefined') {
            return;
        }
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.loadingMessages$.next(true);
        this.api.getMessages(conversationId, contactId, beforeMessageId, 50).subscribe({
            next: (messages) => {
                const map = new Map(this.messagesMap$.value);
                const existing = map.get(conversationId) || [];
                const normalized = messages.map((m) => this.normalizeMessageShape(m));
                const sorted = [...normalized].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                sorted.forEach((m) => this.detectGroupRemovalForCurrentUser(m));
                const existingById = new Map(existing.map(m => [String(m.message_id), m]));
                if (beforeMessageId) {
                    // Prepend older messages, preserving existing reactions
                    const merged = [...sorted, ...existing];
                    map.set(conversationId, merged);
                }
                else {
                    // Replace with server data but keep the richer of existing vs server attachments
                    // (the optimistic path may have more attachment metadata than the server echoes back).
                    const merged = sorted.map(m => {
                        const cached = existingById.get(String(m.message_id));
                        if (!cached)
                            return m;
                        return this.mergeMessageAttachments(cached, m);
                    });
                    map.set(conversationId, merged);
                }
                this.messagesMap$.next(map);
                this.hydrateReactionsForConversation(conversationId, map.get(conversationId) || [], skipReactionHydration);
                this.loadingMessages$.next(false);
            },
            error: () => {
                this.loadingMessages$.next(false);
            },
        });
    }
    sendMessage(conversationId, content, messageType = 'TEXT', options) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        const pending = this.pendingDmRecipient$.value;
        if (!conversationId && pending) {
            this.sendDirectMessage(pending.contactId, content);
            this.pendingDmRecipient$.next(null);
            const chats = this.openChats$.value.filter(c => c.conversationId !== 'pending');
            this.openChats$.next(chats);
            return;
        }
        if (!conversationId)
            return;
        const outgoingContent = this.prepareOutgoingMessageContent(content, options?.replyTo || null, options?.forcePlainText);
        const replyTo = options?.replyTo ? this.createReplyPreview(options.replyTo) : undefined;
        const tempMessageId = 'temp-' + Date.now();
        const optimistic = {
            message_id: tempMessageId,
            conversation_id: conversationId,
            sender_id: contactId,
            sender_name: 'You',
            message_type: messageType,
            content,
            reply_to: replyTo,
            mentions: options?.mentions,
            render_as_plain_text: options?.forcePlainText,
            created_at: new Date().toISOString(),
            is_read: false,
        };
        this.appendMessage(optimistic);
        this.api.sendMessage(conversationId, contactId, outgoingContent, messageType).subscribe({
            next: (res) => {
                const realId = res?.message_id ?? res?.id ?? res?.messageId;
                if (realId == null || String(realId).startsWith('temp-')) {
                    return;
                }
                const pickedContent = this.coalesceMessageText(res, outgoingContent || optimistic.content);
                const merged = this.normalizeMessageShape({
                    ...optimistic,
                    ...res,
                    message_id: String(realId),
                    conversation_id: conversationId,
                    message_type: messageType === 'SYSTEM' ? 'SYSTEM' : res?.message_type ?? optimistic.message_type,
                    content: pickedContent,
                    reply_to: replyTo ?? res?.reply_to,
                    mentions: options?.mentions ?? res?.mentions,
                    render_as_plain_text: options?.forcePlainText,
                });
                const map = new Map(this.messagesMap$.value);
                const msgs = [...(map.get(conversationId) || [])];
                const idx = msgs.findIndex((m) => m.message_id === tempMessageId);
                if (idx >= 0) {
                    msgs[idx] = merged;
                    map.set(conversationId, this.dedupeMessagesByIdKeepFirst(msgs));
                    this.messagesMap$.next(map);
                    this.refreshMessageReactions(merged.message_id);
                }
            },
            error: () => { },
        });
    }
    openDirectConversation(recipientContactId, displayName) {
        const existing = this.inbox$.value.find(item => !item.is_group && item.name === displayName);
        if (existing) {
            this.pendingDmRecipient$.next(null);
            this.openConversation(existing.conversation_id, displayName, false);
        }
        else {
            this.pendingDmRecipient$.next({ contactId: recipientContactId, name: displayName });
            this.activeConversationId$.next(null);
            this.activeView$.next('chat');
            this.openPanel();
            const chats = this.openChats$.value;
            if (!chats.find(c => c.conversationId === 'pending')) {
                this.openChats$.next([...chats, {
                        conversationId: 'pending',
                        name: displayName,
                        isGroup: false,
                        isMinimized: false,
                        unreadCount: 0
                    }]);
            }
        }
    }
    sendDirectMessage(recipientContactId, content) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.sendDirectMessage(contactId, recipientContactId, content).subscribe({
            next: (res) => {
                this.loadInbox();
                // Backend may return conversation_id, id, or conversationId
                const convId = String(res?.conversation_id || res?.id || res?.conversationId || '');
                if (convId) {
                    const recipient = this.visibleContacts$.value.find((c) => c.contact_id === recipientContactId);
                    const name = recipient ? getContactDisplayName(recipient) : 'Direct Message';
                    this.openConversation(convId, name, false);
                }
            },
            error: () => { },
        });
    }
    createGroupConversation(participantIds, name, callbacks) {
        const contactId = this.auth.contactId;
        if (!contactId) {
            callbacks?.error?.();
            return;
        }
        const allParticipants = participantIds.includes(contactId)
            ? participantIds
            : [contactId, ...participantIds];
        this.api.createConversation(contactId, allParticipants, name).subscribe({
            next: (conv) => {
                // Backend may return conversation_id, id, or conversationId
                const convId = String(typeof conv === 'string' || typeof conv === 'number'
                    ? conv
                    : conv?.conversation_id || conv?.id || conv?.conversationId || '');
                if (!convId) {
                    this.loadInbox();
                    callbacks?.error?.();
                    return;
                }
                this.loadInbox();
                this.clearGroupSettings();
                this.openConversation(convId, name, true);
                callbacks?.success?.();
            },
            error: () => {
                callbacks?.error?.();
            },
        });
    }
    openGroupSettings(conversationId, name, isProject = false, isProjectSubgroup = false, dbGid, projectGid, parentConversationId, subject) {
        this.groupSettings$.next({
            conversationId,
            name,
            isProject,
            isProjectSubgroup,
            dbGid,
            projectGid,
            parentConversationId,
            subject,
        });
        this.setView('group-manager');
    }
    openProjectSubgroupCreator(parent) {
        if (!this.projectGroupsEnabled || !isProjectContainer(parent))
            return;
        this.groupSettings$.next({
            conversationId: String(parent.conversation_id),
            name: '',
            isProject: true,
            isProjectSubgroup: true,
            isProjectSubgroupCreate: true,
            dbGid: parent.db_gid,
            projectGid: parent.project_gid,
            parentConversationId: String(parent.conversation_id),
        });
        this.setView('group-manager');
        this.openPanel();
    }
    clearGroupSettings() {
        this.groupSettings$.next(null);
    }
    markAsRead(conversationId) {
        if (!conversationId || conversationId === 'undefined')
            return;
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.markConversationRead(conversationId, contactId).subscribe({
            next: () => {
                const items = this.inbox$.value.map((item) => item.conversation_id === conversationId ? { ...item, unread_count: 0, has_mention: false } : item);
                this.inbox$.next(items);
                this.recalcUnread(items);
                this.setConversationMention(conversationId, false);
            },
            error: () => { },
        });
    }
    // ── Group management ──
    manageGroup(action, conversationId, groupName, participantContactIds, callbacks) {
        const contactId = this.auth.contactId;
        if (!contactId) {
            callbacks?.error?.();
            return;
        }
        if (action === 'remove' && conversationId && participantContactIds?.length) {
            const actorName = this.getContactNameById(contactId);
            const noticeJobs = participantContactIds.map((id) => this.api.sendMessage(conversationId, contactId, `${actorName} removed ${this.getContactNameById(id)} from the group`, 'SYSTEM').pipe(catchError(() => of(null))));
            const removeJobs = participantContactIds.map((id) => this.api.manageGroup(id, action, conversationId, groupName));
            forkJoin(noticeJobs).subscribe({
                next: () => {
                    forkJoin(removeJobs).subscribe({
                        next: () => {
                            this.loadInbox();
                            this.notifyGroupMembershipChanged();
                            callbacks?.success?.();
                        },
                        error: () => {
                            callbacks?.error?.();
                        },
                    });
                },
                error: () => {
                    callbacks?.error?.();
                },
            });
            return;
        }
        this.api.manageGroup(contactId, action, conversationId, groupName, participantContactIds).subscribe({
            next: () => {
                this.loadInbox();
                if (action === 'add' && conversationId && participantContactIds?.length) {
                    this.notifyGroupMembershipChanged();
                    const addedNames = participantContactIds.map((id) => this.getContactNameById(id));
                    const text = `${this.getContactNameById(contactId)} added ${addedNames.join(', ')} to the group`;
                    this.sendMessage(conversationId, text, 'SYSTEM');
                }
                callbacks?.success?.();
            },
            error: () => {
                callbacks?.error?.();
            },
        });
    }
    setGroupAdmin(conversationId, targetContactId, isAdmin, callbacks) {
        if (!this.auth.contactId) {
            callbacks?.error?.();
            return;
        }
        this.api.setGroupAdmin(conversationId, targetContactId, isAdmin).subscribe({
            next: () => {
                this.loadInbox();
                this.notifyGroupMembershipChanged();
                callbacks?.success?.();
            },
            error: () => callbacks?.error?.(),
        });
    }
    createProjectSubgroup(parentConversationId, name, subject, participantIds, callbacks) {
        this.api.createProjectSubgroup(parentConversationId, {
            name,
            subject: subject || null,
            participant_ids: participantIds,
        }).subscribe({
            next: (subgroup) => {
                const convId = String(subgroup?.conversation_id || subgroup?.id || '');
                this.loadInbox();
                this.clearGroupSettings();
                if (convId) {
                    this.openConversation(convId, subgroup?.name || name, true, true, true, subgroup?.db_gid, subgroup?.project_gid, subgroup?.parent_conversation_id || parentConversationId, subgroup?.subject || subject || undefined);
                }
                callbacks?.success?.();
            },
            error: () => callbacks?.error?.(),
        });
    }
    updateProjectSubgroup(conversationId, name, subject, callbacks) {
        this.api.updateProjectSubgroup(conversationId, { name, subject: subject || null }).subscribe({
            next: (subgroup) => {
                const updatedName = subgroup?.name || name;
                this.openChats$.next(this.openChats$.value.map((chat) => String(chat.conversationId) === String(conversationId)
                    ? { ...chat, name: updatedName, subgroupSubject: subgroup?.subject || subject || undefined }
                    : chat));
                this.loadInbox();
                this.notifyGroupMembershipChanged();
                callbacks?.success?.();
            },
            error: () => callbacks?.error?.(),
        });
    }
    // ── Delete / Clear ──
    deleteConversation(conversationId) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.deleteConversation(conversationId, contactId).subscribe({
            next: () => {
                const items = this.inbox$.value.filter(i => i.conversation_id !== conversationId);
                this.inbox$.next(items);
                this.recalcUnread(items);
                const map = new Map(this.messagesMap$.value);
                map.delete(conversationId);
                this.messagesMap$.next(map);
                if (this.activeConversationId$.value === conversationId) {
                    this.activeConversationId$.next(null);
                    this.activeView$.next('inbox');
                }
                this.closeChat(conversationId);
            },
            error: () => { },
        });
    }
    clearConversation(conversationId) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        this.api.clearConversation(conversationId, contactId).subscribe({
            next: () => {
                const map = new Map(this.messagesMap$.value);
                map.set(conversationId, []);
                this.messagesMap$.next(map);
                const items = this.inbox$.value.map(i => i.conversation_id === conversationId
                    ? { ...i, last_message_preview: '', last_message_at: i.last_message_at }
                    : i);
                this.inbox$.next(items);
            },
            error: () => { },
        });
    }
    deleteGroup(conversationId, callbacks) {
        const contactId = this.auth.contactId;
        if (!contactId || this.deletingConversationIds.has(conversationId)) {
            callbacks?.error?.();
            return;
        }
        const previousInbox = this.inbox$.value;
        const previousMessagesMap = new Map(this.messagesMap$.value);
        const previousOpenChats = this.openChats$.value;
        const previousActiveConversationId = this.activeConversationId$.value;
        const previousActiveView = this.activeView$.value;
        const previousGroupSettings = this.groupSettings$.value;
        this.deletingConversationIds.add(conversationId);
        this.showToast('Exiting group...', 'info', 1500);
        this.removeConversationFromUi(conversationId);
        this.api.deleteGroup(conversationId, contactId).subscribe({
            next: () => {
                this.deletingConversationIds.delete(conversationId);
                this.showToast('Exited group', 'success');
                callbacks?.success?.();
            },
            error: () => {
                this.deletingConversationIds.delete(conversationId);
                this.inbox$.next(previousInbox);
                this.recalcUnread(previousInbox);
                this.messagesMap$.next(previousMessagesMap);
                this.openChats$.next(previousOpenChats);
                this.groupSettings$.next(previousGroupSettings);
                this.activeConversationId$.next(previousActiveConversationId);
                this.activeView$.next(previousActiveView);
                this.showToast('Could not exit group', 'error');
                callbacks?.error?.();
            },
        });
    }
    removeConversationFromUi(conversationId) {
        const items = this.inbox$.value.filter(i => String(i.conversation_id) !== String(conversationId));
        this.inbox$.next(items);
        this.recalcUnread(items);
        const map = new Map(this.messagesMap$.value);
        map.delete(conversationId);
        this.messagesMap$.next(map);
        this.openChats$.next(this.openChats$.value.filter(c => String(c.conversationId) !== String(conversationId)));
        if (String(this.activeConversationId$.value) === String(conversationId)) {
            this.activeConversationId$.next(null);
            this.activeView$.next('inbox');
        }
        const settings = this.groupSettings$.value;
        if (settings?.conversationId === conversationId) {
            this.clearGroupSettings();
        }
    }
    removeProjectConversationsFromUi() {
        const projectIds = new Set(this.inbox$.value
            .filter((item) => isProjectConversation(item))
            .map((item) => String(item.conversation_id)));
        this.openChats$.value
            .filter((chat) => chat.isProject)
            .forEach((chat) => projectIds.add(String(chat.conversationId)));
        if (projectIds.size === 0)
            return;
        const items = this.inbox$.value.filter((item) => !projectIds.has(String(item.conversation_id)));
        this.inbox$.next(items);
        this.recalcUnread(items);
        const map = new Map(this.messagesMap$.value);
        projectIds.forEach((id) => map.delete(id));
        this.messagesMap$.next(map);
        this.openChats$.next(this.openChats$.value.filter((chat) => !projectIds.has(String(chat.conversationId))));
        if (this.activeConversationId$.value && projectIds.has(String(this.activeConversationId$.value))) {
            this.activeConversationId$.next(null);
            this.activeView$.next('inbox');
        }
        const settings = this.groupSettings$.value;
        if (settings && projectIds.has(String(settings.conversationId))) {
            this.clearGroupSettings();
        }
    }
    // ── Reactions ──
    addReaction(messageId, emoji) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        // Enforce one reaction per user — remove any existing reaction with a different emoji
        for (const msgs of this.messagesMap$.value.values()) {
            const msg = msgs.find(m => String(m.message_id) === String(messageId));
            if (msg?.reactions) {
                for (const r of msg.reactions) {
                    if (r.hasReacted && r.emoji !== emoji) {
                        this.applyReactionOptimistically(messageId, r.emoji, false);
                        this.api.removeReaction(messageId, contactId, r.emoji).subscribe({ error: () => { } });
                    }
                }
            }
            break;
        }
        // Optimistic UI so user sees reaction immediately.
        this.applyReactionOptimistically(messageId, emoji, true);
        this.api.addReaction(messageId, contactId, emoji).subscribe({
            next: () => {
                this.refreshMessageReactions(messageId);
            },
            error: () => {
                // Revert optimistic update when request fails.
                this.applyReactionOptimistically(messageId, emoji, false);
            },
        });
    }
    removeReaction(messageId, emoji) {
        const contactId = this.auth.contactId;
        if (!contactId)
            return;
        // Optimistic UI so user sees reaction removal immediately.
        this.applyReactionOptimistically(messageId, emoji, false);
        this.api.removeReaction(messageId, contactId, emoji).subscribe({
            next: () => {
                this.refreshMessageReactions(messageId);
            },
            error: () => {
                // Revert optimistic update when request fails.
                this.applyReactionOptimistically(messageId, emoji, true);
            },
        });
    }
    editMessage(messageId, content) {
        const contactId = this.auth.contactId;
        const conversationId = this.activeConversationId$.value;
        const nextContent = content.trim();
        if (!contactId || !conversationId || !messageId || !nextContent)
            return;
        this.api.editMessage(messageId, contactId, nextContent).subscribe({
            next: (res) => {
                const serverMessage = res?.message ? this.normalizeMessageShape(res.message) : null;
                this.updateMessageInConversation(conversationId, messageId, serverMessage || {
                    content: nextContent,
                    edited_at: res?.edited_at || new Date().toISOString(),
                });
                this.loadInbox();
            },
            error: () => { },
        });
    }
    deleteMessage(messageId) {
        const contactId = this.auth.contactId;
        const conversationId = this.activeConversationId$.value;
        if (!contactId || !conversationId || !messageId)
            return;
        if (String(messageId).startsWith('temp-')) {
            this.removeMessageFromConversation(conversationId, messageId);
            return;
        }
        this.api.deleteMessage(messageId, contactId).subscribe({
            next: () => {
                this.updateMessageInConversation(conversationId, messageId, {
                    content: '[deleted]',
                    is_deleted: true,
                });
                this.loadInbox();
            },
            error: () => { },
        });
    }
    getActiveConversationId() {
        return this.activeConversationId$.value;
    }
    // ── Getters ──
    getMessagesForConversation(conversationId) {
        return this.messagesMap$.value.get(conversationId) || [];
    }
    getCurrentInbox() {
        return this.inbox$.value;
    }
    // ── Private helpers ──
    /**
     * Prefer `{ type, data }`; support flat `{ type, ...fields }` envelopes from older backends.
     */
    wsEventPayload(msg) {
        if (msg.data !== undefined && msg.data !== null) {
            return msg.data;
        }
        const raw = msg;
        const { type: _t, data: _d, timestamp: _ts, message: _msg, ...rest } = raw;
        return Object.keys(rest).length ? rest : null;
    }
    listenWebSocket() {
        this.wsSub?.unsubscribe();
        this.wsSub = this.wsService.onMessage$.subscribe((msg) => this.handleWsMessage(msg));
    }
    handleWsMessage(msg) {
        switch (msg.type) {
            case 'new_message':
                this.handleNewMessage(this.wsEventPayload(msg));
                break;
            case 'conversation_updated':
                this.handleConversationUpdated(this.wsEventPayload(msg));
                break;
            case 'group_updated':
                this.handleGroupUpdated(this.wsEventPayload(msg));
                break;
            case 'error':
                this.handleWebSocketError(msg.message);
                break;
        }
    }
    handleConversationUpdated(data) {
        this.loadInbox();
        const activeId = this.activeConversationId$.value;
        const eventConversationId = data?.conversation_id ?? data?.conversationId;
        if (activeId && (!eventConversationId || String(eventConversationId) === String(activeId))) {
            this.loadMessages(activeId, undefined, true);
        }
    }
    handleGroupUpdated(data) {
        this.handleConversationUpdated(data);
    }
    handleWebSocketError(errorMessage) {
        void errorMessage;
    }
    handleNewMessage(data) {
        if (!data)
            return;
        let message = this.normalizeMessageShape(data);
        this.detectGroupRemovalForCurrentUser(message);
        const myContactId = String(this.auth.contactId ?? '');
        const convId = String(message.conversation_id ?? '');
        const existing = this.messagesMap$.value.get(convId) || [];
        const ownEcho = myContactId &&
            String(message.sender_id) === myContactId &&
            !!message.message_id &&
            !String(message.message_id).startsWith('temp-');
        // WS often arrives before HTTP finishes replacing temp-; merge into temp instead of appending a duplicate row.
        if (ownEcho) {
            const tempIdx = existing.findIndex((m) => {
                if (!String(m.message_id).startsWith('temp-'))
                    return false;
                if (String(m.conversation_id) !== convId)
                    return false;
                if (String(m.sender_id) !== myContactId)
                    return false;
                const dt = Math.abs(new Date(m.created_at).getTime() - new Date(message.created_at).getTime());
                if (dt >= 120_000)
                    return false;
                const a = String(m.content ?? '').trim();
                const b = String(message.content ?? '').trim();
                return a === b || !b;
            });
            if (tempIdx >= 0) {
                const merged = this.mergeMessageAttachments(existing[tempIdx], this.normalizeMessageShape({
                    ...existing[tempIdx],
                    ...data,
                    message_id: message.message_id,
                    conversation_id: convId,
                    content: this.coalesceMessageText(data, existing[tempIdx].content),
                }));
                const map = new Map(this.messagesMap$.value);
                const msgs = this.dedupeMessagesByIdKeepFirst([...existing]);
                msgs[tempIdx] = merged;
                map.set(convId, this.dedupeMessagesByIdKeepFirst(msgs));
                this.messagesMap$.next(map);
                this.refreshMessageReactions(merged.message_id);
                message = merged;
                this.updateInboxPreview(message);
                if (this.activeConversationId$.value === message.conversation_id) {
                    this.markAsRead(message.conversation_id);
                }
                return;
            }
        }
        const isFromOther = String(message.sender_id) !== myContactId;
        const mentionsMe = isFromOther && this.messageMentionsCurrentUser(message);
        const duplicateIdx = existing.findIndex((m) => String(m.message_id) === String(message.message_id) ||
            (String(m.sender_id) === String(message.sender_id) &&
                String(m.content ?? '') === String(message.content ?? '') &&
                Math.abs(new Date(m.created_at).getTime() - new Date(message.created_at).getTime()) < 2000));
        const isDuplicate = duplicateIdx >= 0;
        if (!isDuplicate) {
            this.appendMessage(message);
            if (isFromOther) {
                this.playSoftNotificationSound();
            }
            this.updateInboxPreview(message);
        }
        else {
            const map = new Map(this.messagesMap$.value);
            const msgs = [...existing];
            msgs[duplicateIdx] = this.mergeMessageAttachments(existing[duplicateIdx], message);
            map.set(convId, msgs);
            this.messagesMap$.next(map);
        }
        if (this.activeConversationId$.value !== message.conversation_id) {
            if (isFromOther && !isDuplicate) {
                this.incrementUnread(message.conversation_id);
                if (mentionsMe) {
                    this.setConversationMention(message.conversation_id, true);
                }
            }
        }
        else {
            this.markAsRead(message.conversation_id);
        }
    }
    /** Public — lets components add an optimistic message without a round-trip. */
    appendOptimisticMessage(message) {
        this.appendMessage(message);
    }
    appendMessage(message) {
        const map = new Map(this.messagesMap$.value);
        const current = map.get(message.conversation_id) || [];
        const sameIdIdx = current.findIndex((m) => String(m.message_id) === String(message.message_id));
        if (sameIdIdx >= 0) {
            const msgs = [...current];
            msgs[sameIdIdx] = this.mergeMessageAttachments(current[sameIdIdx], message);
            map.set(message.conversation_id, msgs);
            this.messagesMap$.next(map);
            this.refreshMessageReactions(message.message_id);
            return;
        }
        const msgs = [...current, message];
        map.set(message.conversation_id, msgs);
        this.messagesMap$.next(map);
        this.refreshMessageReactions(message.message_id);
    }
    updateMessageInConversation(conversationId, messageId, patch) {
        const map = new Map(this.messagesMap$.value);
        const current = map.get(conversationId) || [];
        const next = current.map((message) => String(message.message_id) === String(messageId)
            ? this.normalizeMessageShape({ ...message, ...patch })
            : message);
        map.set(conversationId, next);
        this.messagesMap$.next(map);
    }
    removeMessageFromConversation(conversationId, messageId) {
        const map = new Map(this.messagesMap$.value);
        const current = map.get(conversationId) || [];
        map.set(conversationId, current.filter((message) => String(message.message_id) !== String(messageId)));
        this.messagesMap$.next(map);
    }
    mergeMessageAttachments(existing, incoming) {
        const existingAttachments = this.normalizeAttachmentList(existing.attachments || []);
        const incomingAttachments = this.normalizeAttachmentList(incoming.attachments || []);
        const attachments = incomingAttachments.length >= existingAttachments.length ? incomingAttachments : existingAttachments;
        return {
            ...existing,
            ...incoming,
            reactions: incoming.reactions || existing.reactions,
            attachments: attachments.length > 0 ? attachments : incoming.attachments || existing.attachments,
        };
    }
    normalizeAttachmentList(attachments) {
        const byId = new Map();
        for (const attachment of attachments) {
            const fileId = String(attachment?.file_id || '').trim();
            if (!fileId || fileId.startsWith('temp-'))
                continue;
            byId.set(fileId, {
                ...attachment,
                file_id: fileId,
                filename: attachment.filename || 'File',
            });
        }
        return Array.from(byId.values());
    }
    updateInboxPreview(message) {
        const text = String(message.content ?? '').trim();
        const media = this.messageLooksLikeMedia(message);
        if (!text && !media) {
            return;
        }
        const preview = text || '[Image]';
        const items = this.inbox$.value.map((item) => {
            if (item.conversation_id === message.conversation_id) {
                const mentioned = item.has_mention || this.mentionConversationIds$.value.has(String(item.conversation_id));
                return {
                    ...item,
                    last_message_preview: preview,
                    last_message_at: message.created_at,
                    has_mention: mentioned,
                };
            }
            return item;
        });
        items.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());
        this.inbox$.next(items);
    }
    /** First non-empty text field from API / WS objects (POST bodies often omit `content`). */
    coalesceMessageText(raw, fallback = '') {
        const cands = [raw?.content, raw?.body, raw?.text, fallback];
        for (const c of cands) {
            if (typeof c === 'string' && c.trim())
                return c;
            if (c != null && typeof c !== 'object' && String(c).trim())
                return String(c).trim();
        }
        return typeof fallback === 'string' ? fallback : String(fallback ?? '');
    }
    parseReplyContent(content) {
        const value = String(content || '');
        const match = value.match(/^\[Reply to ([^\]]+)\]\n> ([^\n]*)\n\n([\s\S]*)$/);
        if (!match)
            return null;
        return {
            reply: {
                sender_name: match[1].trim(),
                content: match[2].trim(),
            },
            body: match[3],
        };
    }
    replyBodyText(content) {
        return this.parseReplyContent(content)?.body ?? String(content || '');
    }
    notifyGroupMembershipChanged() {
        this.groupMembershipVersion$.next(this.groupMembershipVersion$.value + 1);
    }
    replyExcerpt(content) {
        const parsed = this.parseReplyContent(content);
        const base = (parsed?.body ?? content).replace(/\s+/g, ' ').trim();
        return base.length > 120 ? `${base.slice(0, 117)}...` : base || 'Attachment';
    }
    currentMentionTokens() {
        const current = this.auth.currentContact;
        const values = [
            current?.username,
            current?.email?.split('@')[0],
            current?.first_name,
            current?.last_name,
            current?.email,
        ];
        return values
            .map((value) => String(value || '').trim().toLowerCase())
            .filter(Boolean)
            .map((value) => value.replace(/^@/, ''));
    }
    messageTextMentionsCurrentUser(content) {
        const tokens = this.currentMentionTokens();
        if (!tokens.length)
            return false;
        const mentions = Array.from(String(content || '').matchAll(/(^|[^a-zA-Z0-9._-])@([a-zA-Z0-9._-]+)/g))
            .map((match) => match[2].toLowerCase());
        return mentions.some((mention) => tokens.includes(mention));
    }
    messageMentionsCurrentUser(message) {
        const myId = String(this.auth.contactId || '');
        const explicitMentions = Array.isArray(message.mentions)
            ? message.mentions.map((id) => String(id))
            : [];
        return (!!myId && explicitMentions.includes(myId)) ||
            this.messageTextMentionsCurrentUser(String(message.content || ''));
    }
    setConversationMention(conversationId, hasMention) {
        const id = String(conversationId || '');
        if (!id)
            return;
        const next = new Set(this.mentionConversationIds$.value);
        if (hasMention) {
            next.add(id);
        }
        else {
            next.delete(id);
        }
        this.mentionConversationIds$.next(next);
        const items = this.inbox$.value.map((item) => String(item.conversation_id) === id ? { ...item, has_mention: hasMention } : item);
        this.inbox$.next(items);
    }
    messageLooksLikeMedia(m) {
        const t = m.message_type;
        if (t && t !== 'TEXT')
            return true;
        const u = String(m.media_url ?? '').trim();
        if (u && (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:'))) {
            return true;
        }
        return Array.isArray(m.attachments) && m.attachments.length > 0;
    }
    /** Same logical message_id can appear twice when WS beats HTTP temp replacement — keep first row. */
    dedupeMessagesByIdKeepFirst(msgs) {
        const seen = new Set();
        return msgs.filter((m) => {
            const id = String(m.message_id ?? '');
            if (!id)
                return true;
            if (seen.has(id))
                return false;
            seen.add(id);
            return true;
        });
    }
    incrementUnread(conversationId) {
        const items = this.inbox$.value.map((item) => item.conversation_id === conversationId
            ? { ...item, unread_count: Number(item.unread_count) + 1 }
            : item);
        this.inbox$.next(items);
        this.recalcUnread(items);
    }
    /**
     * Normalize backend message shapes so UI can reliably render attachments/media.
     * Supports legacy and current field names returned by API/WS payloads.
     */
    normalizeMessageShape(raw) {
        const base = {
            message_id: String(raw?.message_id ?? raw?.id ?? ''),
            conversation_id: String(raw?.conversation_id ?? raw?.conversationId ?? ''),
            sender_id: String(raw?.sender_id ?? raw?.senderId ?? ''),
            sender_name: raw?.sender_name,
            sender_username: raw?.sender_username,
            sender_first_name: raw?.sender_first_name,
            sender_last_name: raw?.sender_last_name,
            message_type: (raw?.message_type ?? raw?.messageType ?? 'TEXT'),
            content: raw?.content ?? raw?.body ?? raw?.text ?? '',
            media_url: raw?.media_url ?? raw?.mediaUrl ?? raw?.url ?? raw?.file_url,
            created_at: raw?.created_at ?? raw?.createdAt ?? new Date().toISOString(),
            is_read: raw?.is_read,
            edited_at: raw?.edited_at ?? raw?.editedAt,
            is_deleted: Boolean(raw?.is_deleted ?? raw?.isDeleted ?? false),
            deleted_at: raw?.deleted_at ?? raw?.deletedAt,
            reactions: raw?.reactions,
            mentions: raw?.mentions,
            attachments: raw?.attachments,
            is_pinned: raw?.is_pinned,
            pinned_at: raw?.pinned_at,
            pinned_by: raw?.pinned_by,
        };
        const rawContent = String(base.content || '');
        if (rawContent.startsWith(PLAIN_TEXT_MESSAGE_PREFIX)) {
            base.content = rawContent.slice(PLAIN_TEXT_MESSAGE_PREFIX.length);
            base.render_as_plain_text = true;
        }
        else {
            base.render_as_plain_text = raw?.render_as_plain_text ?? raw?.renderAsPlainText;
        }
        const parsedReply = this.parseReplyContent(String(base.content || ''));
        if (parsedReply) {
            base.content = parsedReply.body;
            base.reply_to = raw?.reply_to ?? raw?.replyTo ?? parsedReply.reply;
        }
        else {
            base.reply_to = raw?.reply_to ?? raw?.replyTo;
        }
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const toStringArray = (value) => {
            if (Array.isArray(value)) {
                return value
                    .map((x) => (typeof x === 'string' ? x : x?.file_id ?? x?.id ?? ''))
                    .map((x) => String(x).trim())
                    .filter(Boolean);
            }
            if (typeof value === 'string' && value.trim()) {
                const trimmed = value.trim();
                if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                    try {
                        const parsed = JSON.parse(trimmed);
                        if (Array.isArray(parsed))
                            return toStringArray(parsed);
                        return toStringArray(parsed?.ids ?? parsed?.file_ids ?? parsed?.attachment_ids ?? parsed?.attachments);
                    }
                    catch {
                        return [];
                    }
                }
                return trimmed.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
            }
            return [];
        };
        const normalizeAttachment = (a) => {
            const fileId = String(typeof a === 'string' ? a :
                a?.file_id ?? a?.fileId ?? a?.id ?? a?.attachment_id ?? a?.storage_file_id ?? '').trim();
            if (!fileId || fileId.startsWith('temp-'))
                return null;
            return {
                file_id: fileId,
                filename: String(a?.filename ?? a?.file_name ?? a?.name ?? a?.original_filename ?? 'File'),
                mime_type: a?.mime_type ?? a?.mimeType,
                size_bytes: a?.size_bytes ?? a?.sizeBytes,
                url: a?.url ?? a?.file_url ?? a?.download_url,
            };
        };
        let normalizedAttachments = [];
        const addAttachment = (attachment) => {
            if (!attachment)
                return;
            const fileId = String(attachment.file_id || '').trim();
            const url = String(attachment.url || '').trim();
            if (fileId.startsWith('{') || fileId.startsWith('[')) {
                const ids = toStringArray(fileId);
                ids.forEach((id, idx) => {
                    addAttachment({
                        ...attachment,
                        file_id: id,
                        filename: attachment.filename || `Attachment ${idx + 1}`,
                    });
                });
                return;
            }
            if (fileId && normalizedAttachments.some((a) => a.file_id === fileId))
                return;
            if (!fileId && url && normalizedAttachments.some((a) => a.url === url))
                return;
            normalizedAttachments.push(attachment);
        };
        // Normalize attachment objects (API may use fileId / id instead of file_id).
        if (Array.isArray(base.attachments) && base.attachments.length > 0) {
            base.attachments.forEach((a) => addAttachment(normalizeAttachment(a)));
        }
        const mediaValue = String(base.media_url || '').trim();
        if (mediaValue.startsWith('{') || mediaValue.startsWith('[')) {
            try {
                const parsed = JSON.parse(mediaValue);
                const rawAttachments = Array.isArray(parsed) ? parsed : parsed?.attachments;
                if (Array.isArray(rawAttachments)) {
                    rawAttachments.forEach((a) => addAttachment(normalizeAttachment(a)));
                }
                if (!Array.isArray(parsed)) {
                    const mediaIds = toStringArray(parsed?.ids ?? parsed?.file_ids ?? parsed?.attachment_ids);
                    const mediaFilenames = toStringArray(parsed?.filenames);
                    const mediaMimeTypes = toStringArray(parsed?.mime_types ?? parsed?.mimeTypes);
                    mediaIds.forEach((id, idx) => {
                        addAttachment({
                            file_id: id,
                            filename: mediaFilenames[idx] || mediaFilenames[0] || `Attachment ${idx + 1}`,
                            mime_type: mediaMimeTypes[idx],
                        });
                    });
                }
            }
            catch {
                // Fall through to legacy attachment reconstruction below.
            }
        }
        // Reconstruct attachments from alternate API fields.
        let attachmentIds = [];
        attachmentIds = toStringArray(raw?.attachment_ids);
        if (attachmentIds.length === 0) {
            attachmentIds = toStringArray(raw?.file_ids);
        }
        const pushId = (v) => {
            const s = v != null && v !== '' ? String(v).trim() : '';
            if (s && !attachmentIds.includes(s))
                attachmentIds.push(s);
        };
        pushId(raw?.file_id);
        pushId(raw?.attachment_id);
        pushId(raw?.storage_file_id);
        pushId(raw?.blob_id);
        // Backend stores first attachment id in messaging.message.media_url (UUID), not a public URL.
        const mediaAsId = String(base.media_url || '').trim();
        if (mediaAsId &&
            !mediaAsId.startsWith('{') &&
            !mediaAsId.startsWith('[') &&
            !mediaAsId.startsWith('http://') &&
            !mediaAsId.startsWith('https://') &&
            !mediaAsId.startsWith('data:')) {
            pushId(mediaAsId);
        }
        const contentTrim = String(base.content || '').trim();
        if (attachmentIds.length === 0 && uuidRe.test(contentTrim)) {
            attachmentIds.push(contentTrim);
        }
        // Some APIs store storage / attachment id as numeric string in content for FILE messages.
        if (attachmentIds.length === 0 &&
            /^\d+$/.test(contentTrim) &&
            (base.message_type === 'FILE' || base.message_type === 'IMAGE')) {
            attachmentIds.push(contentTrim);
        }
        const filenames = toStringArray(raw?.filenames).length
            ? toStringArray(raw?.filenames)
            : raw?.filename
                ? [String(raw.filename)]
                : raw?.file_name
                    ? [String(raw.file_name)]
                    : [];
        const mimeTypes = toStringArray(raw?.mime_types).length
            ? toStringArray(raw?.mime_types)
            : toStringArray(raw?.mimeTypes);
        if (attachmentIds.length > 0 || filenames.length > 0) {
            const fallbackMime = raw?.mime_type ?? raw?.attachment_mime_type ?? (base.message_type === 'IMAGE' ? 'image/*' : undefined);
            const urlFallback = raw?.file_url ?? raw?.url ?? raw?.media_url ?? raw?.mediaUrl;
            const ids = attachmentIds.length > 0 ? attachmentIds : [];
            const built = ids.map((id, idx) => ({
                file_id: id,
                filename: filenames[idx] || filenames[0] || (base.message_type === 'IMAGE' ? `Image ${idx + 1}` : `Attachment ${idx + 1}`),
                mime_type: mimeTypes[idx] || fallbackMime,
                url: urlFallback,
            }));
            // Filename only + direct URL (no storage id): still renderable as <img src>.
            if (built.length === 0 &&
                filenames.length > 0 &&
                urlFallback &&
                String(urlFallback).match(/^https?:\/\//i)) {
                built.push({
                    file_id: '',
                    filename: filenames[0],
                    mime_type: fallbackMime,
                    url: String(urlFallback),
                });
            }
            built.forEach((attachment) => addAttachment(attachment));
        }
        if (normalizedAttachments.length > 0) {
            return { ...base, attachments: normalizedAttachments };
        }
        return base;
    }
    playSoftNotificationSound(force = false) {
        if (!force && this.notificationsMuted$.value)
            return;
        const volume = Math.max(0, Math.min(1, this.notificationVolume$.value));
        if (volume <= 0 && !force)
            return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx)
                return;
            const ctx = new AudioCtx();
            const master = ctx.createGain();
            const outputGain = Math.max(volume, 0.001);
            master.gain.setValueAtTime(0.0001, ctx.currentTime);
            master.gain.exponentialRampToValueAtTime(outputGain, ctx.currentTime + 0.015);
            master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.42);
            master.connect(ctx.destination);
            const playTone = (frequency, start, duration) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(frequency, ctx.currentTime + start);
                gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
                gain.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + start + 0.025);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
                osc.connect(gain);
                gain.connect(master);
                osc.start(ctx.currentTime + start);
                osc.stop(ctx.currentTime + start + duration + 0.02);
            };
            playTone(740, 0, 0.18);
            playTone(988, 0.12, 0.22);
            window.setTimeout(() => ctx.close().catch(() => { }), 600);
        }
        catch {
        }
    }
    playNotificationSound() {
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIGGS57OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBQLSKDf8sFuIwUug8/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy2os7ChRgs+jsq1gVC0ig3/LBbiMFLoLP8tuJNwgYZLvs6KFQEQtMpeHxuWUcBTaN1fPOfS8FKH7M8tqLOwoUYLPo7KtYFQtIoN/ywW4jBS6Cz/LbiTcIGGS77OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBULSKDf8sFuIwUugs/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy2os7ChRgs+jsq1gVC0ig3/LBbiMFLoLP8tuJNwgYZLvs6KFQEQtMpeHxuWUcBTaN1fPOfS8FKH7M8tqLOwoUYLPo7KtYFQtIoN/ywW4jBS6Cz/LbiTcIGGS77OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBULSKDf8sFuIwUugs/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy2os7ChRgs+jsq1gVC0ig3/LBbiMFLoLP8tuJNwgYZLvs6KFQEQtMpeHxuWUcBTaN1fPOfS8FKH7M8tqLOwoUYLPo7KtYFQtIoN/ywW4jBS6Cz/LbiTcIGGS77OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBULSKDf8sFuIwUugs/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy2os7ChRgs+jsq1gVC0ig3/LBbiMFLoLP8tuJNwgYZLvs6KFQEQtMpeHxuWUcBTaN1fPOfS8FKH7M8tqLOwoUYLPo7KtYFQtIoN/ywW4jBS6Cz/LbiTcIGGS77OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBULSKDf8sFuIwUugs/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy2os7ChRgs+jsq1gVC0ig3/LBbiMFLoLP8tuJNwgYZLvs6KFQEQtMpeHxuWUcBTaN1fPOfS8FKH7M8tqLOwoUYLPo7KtYFQtIoN/ywW4jBS6Cz/LbiTcIGGS77OihUBELTKXh8bllHAU2jdXzzn0vBSh+zPLaizsKFGCz6OyrWBULSKDf8sFuIwUugs/y24k3CBhku+zooVARC0yl4fG5ZRwFNo3V8859LwUofszy');
            audio.volume = 0.3;
            audio.play().catch(() => { });
        }
        catch {
        }
    }
    recalcUnread(items) {
        const total = items.reduce((sum, i) => sum + Number(i.unread_count || 0), 0);
        this.totalUnread$.next(total);
    }
    getContactNameById(contactId) {
        const id = String(contactId);
        if (id === String(this.auth.contactId || '') && this.auth.currentContact) {
            return getContactDisplayName(this.auth.currentContact);
        }
        const contact = this.visibleContacts$.value.find((c) => String(c.contact_id) === id);
        return contact ? getContactDisplayName(contact) : `User ${id}`;
    }
    detectGroupRemovalForCurrentUser(message) {
        const content = String(message.content || '').trim();
        const match = content.match(/^(.+) removed (.+) from the group$/);
        if (!match)
            return;
        const myContact = this.auth.currentContact;
        const myName = myContact ? getContactDisplayName(myContact).trim().toLowerCase() : '';
        const removedName = match[2]?.trim().toLowerCase();
        if (!myName || removedName !== myName)
            return;
        const convId = String(message.conversation_id || '');
        if (convId) {
            this.markGroupRemoved(convId);
        }
    }
    hydrateReactionsForConversation(conversationId, messages, onlyMissing = false) {
        const fetchable = messages.filter((m) => {
            if (!m.message_id || String(m.message_id).startsWith('temp-'))
                return false;
            if (!onlyMissing)
                return true;
            return !Array.isArray(m.reactions) || m.reactions.length === 0;
        });
        if (!fetchable.length)
            return;
        const jobs = fetchable.map((m) => this.api.getReactions(m.message_id).pipe(map((rows) => ({ messageId: m.message_id, reactions: this.normalizeReactionRows(rows) })), catchError(() => of({ messageId: m.message_id, reactions: [] }))));
        forkJoin(jobs).subscribe((results) => {
            const map = new Map(this.messagesMap$.value);
            const current = [...(map.get(conversationId) || [])];
            if (!current.length)
                return;
            let changed = false;
            for (const result of results) {
                const idx = current.findIndex((m) => String(m.message_id) === String(result.messageId));
                if (idx === -1)
                    continue;
                current[idx] = { ...current[idx], reactions: result.reactions };
                changed = true;
            }
            if (changed) {
                map.set(conversationId, current);
                this.messagesMap$.next(map);
            }
        });
    }
    refreshMessageReactions(messageId) {
        if (!messageId || String(messageId).startsWith('temp-'))
            return;
        this.api.getReactions(messageId).subscribe({
            next: (rows) => {
                const normalized = this.normalizeReactionRows(rows);
                const map = new Map(this.messagesMap$.value);
                let changed = false;
                for (const [conversationId, msgs] of map.entries()) {
                    const idx = msgs.findIndex((m) => String(m.message_id) === String(messageId));
                    if (idx === -1)
                        continue;
                    const nextMsgs = [...msgs];
                    nextMsgs[idx] = { ...nextMsgs[idx], reactions: normalized };
                    map.set(conversationId, nextMsgs);
                    changed = true;
                    break;
                }
                if (changed) {
                    this.messagesMap$.next(map);
                }
            },
            error: () => { },
        });
    }
    normalizeReactionRows(rows) {
        const byEmoji = new Map();
        const myContactId = String(this.auth.contactId || '');
        const contacts = this.visibleContacts$.value;
        const parseReactors = (value) => {
            if (Array.isArray(value))
                return value;
            if (value && typeof value === 'object')
                return [value];
            if (typeof value !== 'string' || !value.trim())
                return [];
            const trimmed = value.trim();
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    return Array.isArray(parsed) ? parsed : [parsed];
                }
                catch {
                    return [trimmed];
                }
            }
            return trimmed.split(',').map((x) => x.trim()).filter(Boolean);
        };
        const displayNameForReactor = (reactor) => {
            if (reactor == null)
                return '';
            if (typeof reactor === 'string') {
                const trimmed = reactor.trim();
                if (!trimmed)
                    return '';
                if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                    const parsed = parseReactors(trimmed);
                    return parsed.map(displayNameForReactor).filter(Boolean).join(', ');
                }
                return trimmed;
            }
            const reactorId = String(reactor?.contact_id ?? reactor?.contactId ?? reactor?.id ?? '').trim();
            if (reactorId && reactorId === myContactId)
                return 'You';
            const explicitName = String(reactor?.username ??
                reactor?.name ??
                reactor?.display_name ??
                reactor?.displayName ??
                reactor?.email ??
                '').trim();
            if (explicitName)
                return explicitName;
            if (reactorId) {
                const contact = contacts.find(c => String(c.contact_id) === reactorId);
                return contact ? getContactDisplayName(contact) : `User ${reactorId}`;
            }
            return '';
        };
        for (const row of rows || []) {
            const emoji = String(row?.emoji || '').trim();
            if (!emoji)
                continue;
            const contactId = String(row?.contact_id ?? row?.contactId ?? '');
            const explicitHasReacted = row?.hasReacted ?? row?.has_reacted;
            const hasReacted = explicitHasReacted === true || (contactId && contactId === myContactId);
            const rawReactors = row?.reactors ??
                row?.reactor_names ??
                row?.reactorNames ??
                row?.reacted_by ??
                row?.reactedBy ??
                row?.users ??
                [];
            const reactorRows = parseReactors(rawReactors);
            const countFromRow = Number(row?.count ?? row?.reaction_count ?? row?.reactionCount ?? reactorRows.length ?? 0);
            const existing = byEmoji.get(emoji) || { emoji, count: 0, hasReacted: false, reactors: [] };
            // Some APIs return one row per reaction; some return pre-aggregated count.
            existing.count += countFromRow > 0 ? countFromRow : 1;
            existing.hasReacted = existing.hasReacted || !!hasReacted;
            // Track reactor display names when individual contactId is available
            if (contactId && countFromRow <= 1) {
                let name;
                if (contactId === myContactId) {
                    name = 'You';
                }
                else {
                    const contact = contacts.find(c => String(c.contact_id) === contactId);
                    name = contact ? getContactDisplayName(contact) : `User ${contactId}`;
                }
                if (!existing.reactors.includes(name)) {
                    existing.reactors.push(name);
                }
            }
            for (const reactor of reactorRows) {
                const reactorId = String(typeof reactor === 'object'
                    ? reactor?.contact_id ?? reactor?.contactId ?? reactor?.id ?? ''
                    : '').trim();
                const name = displayNameForReactor(reactor);
                if (reactorId && reactorId === myContactId) {
                    existing.hasReacted = true;
                }
                if (name && !existing.reactors.includes(name)) {
                    existing.reactors.push(name);
                }
            }
            const directName = String(row?.reactor_name ??
                row?.reactorName ??
                row?.contact_name ??
                row?.contactName ??
                row?.username ??
                row?.email ??
                '').trim();
            if (directName && !existing.reactors.includes(directName)) {
                existing.reactors.push(contactId === myContactId ? 'You' : directName);
            }
            byEmoji.set(emoji, existing);
        }
        return Array.from(byEmoji.values()).filter((r) => r.count > 0);
    }
    applyReactionOptimistically(messageId, emoji, add) {
        const map = new Map(this.messagesMap$.value);
        let didUpdate = false;
        for (const [conversationId, msgs] of map.entries()) {
            const idx = msgs.findIndex((m) => String(m.message_id) === String(messageId));
            if (idx === -1)
                continue;
            const target = msgs[idx];
            const nextReactions = [...(target.reactions || [])];
            const rIdx = nextReactions.findIndex((r) => r.emoji === emoji);
            if (add) {
                if (rIdx >= 0) {
                    const current = nextReactions[rIdx];
                    if (!current.hasReacted) {
                        const reactors = Array.isArray(current.reactors) ? [...current.reactors] : [];
                        if (!reactors.includes('You'))
                            reactors.unshift('You');
                        nextReactions[rIdx] = {
                            ...current,
                            hasReacted: true,
                            count: Number(current.count || 0) + 1,
                            reactors,
                        };
                    }
                }
                else {
                    nextReactions.push({ emoji, count: 1, hasReacted: true, reactors: ['You'] });
                }
            }
            else {
                if (rIdx >= 0) {
                    const current = nextReactions[rIdx];
                    const nextCount = Math.max(Number(current.count || 0) - (current.hasReacted ? 1 : 0), 0);
                    if (nextCount === 0) {
                        nextReactions.splice(rIdx, 1);
                    }
                    else {
                        nextReactions[rIdx] = {
                            ...current,
                            hasReacted: false,
                            count: nextCount,
                            reactors: Array.isArray(current.reactors)
                                ? current.reactors.filter((name) => name !== 'You')
                                : current.reactors,
                        };
                    }
                }
            }
            const updatedMsg = { ...target, reactions: nextReactions };
            const updatedMsgs = [...msgs];
            updatedMsgs[idx] = updatedMsg;
            map.set(conversationId, updatedMsgs);
            didUpdate = true;
            break;
        }
        if (didUpdate) {
            this.messagesMap$.next(map);
        }
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingStoreService, deps: [{ token: AuthService }, { token: MessagingApiService }, { token: MessagingWebSocketService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingStoreService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingStoreService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: AuthService }, { type: MessagingApiService }, { type: MessagingWebSocketService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class TicketLinkService {
    http;
    auth;
    config;
    constructor(http, auth, config) {
        this.http = http;
        this.auth = auth;
        this.config = config;
    }
    get enabled() {
        return !!(this.config.ticketApiUrl || '').trim();
    }
    base() {
        return (this.config.ticketApiUrl || '').replace(/\/$/, '');
    }
    headers() {
        const gid = this.auth.sessionGid || '';
        if (!gid)
            return {};
        return { 'X-Session-GID': gid, 'X-Messaging-Session': gid };
    }
    get actor() {
        return this.auth.currentContact?.email || this.auth.currentContact?.username || '';
    }
    listTickets() {
        return this.http.get(`${this.base()}/tickets`, { headers: this.headers() });
    }
    getTicket(ticketRef) {
        return this.http.get(`${this.base()}/tickets/${encodeURIComponent(ticketRef)}`, { headers: this.headers() });
    }
    addComment(pk, message, files) {
        return this.http.post(`${this.base()}/tickets/${pk}/messages`, {
            message,
            user: this.actor,
            attachment_ids: files.map((file) => file.file_id),
            filenames: files.map((file) => file.filename),
        }, { headers: this.headers() });
    }
    addAttachments(pk, files) {
        return this.http.patch(`${this.base()}/tickets/${pk}`, {
            add_attachment_ids: files.map((file) => file.file_id),
            add_filenames: files.map((file) => file.filename),
        }, { headers: this.headers() });
    }
    fileDataUrl(fileId) {
        const body = new FormData();
        body.append('file_id', fileId);
        return this.http.post(`${this.base()}/storage/retrieve`, body, { headers: this.headers() }).pipe(map((file) => `data:${file.mime_type || 'application/octet-stream'};base64,${file.base64_data || ''}`));
    }
    downloadFile(fileId, filename) {
        const body = new FormData();
        body.append('file_id', fileId);
        this.http.post(`${this.base()}/storage/retrieve`, body, { headers: this.headers() }).subscribe({
            next: (file) => {
                if (!file.base64_data)
                    return;
                const mime = file.mime_type || 'application/octet-stream';
                const binary = atob(file.base64_data);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i += 1)
                    bytes[i] = binary.charCodeAt(i);
                const blob = new Blob([bytes], { type: mime });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = filename || file.filename || 'attachment';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            },
        });
    }
    setStatus(pk, ticketStatus) {
        return this.http.patch(`${this.base()}/tickets/${pk}`, {
            ticket_status: ticketStatus,
        }, { headers: this.headers() });
    }
    setTitle(pk, title) {
        return this.http.patch(`${this.base()}/tickets/${pk}`, {
            title: title.trim(),
        }, { headers: this.headers() });
    }
    addSubtask(pk, title) {
        return this.http.post(`${this.base()}/tickets/${pk}/subtasks`, {
            title,
            priority: 'Med',
        }, { headers: this.headers() });
    }
    setSubtaskDone(pk, subtaskId, done) {
        return this.http.patch(`${this.base()}/tickets/${pk}/subtasks/${encodeURIComponent(subtaskId)}`, {
            done,
        }, { headers: this.headers() });
    }
    removeSubtask(pk, subtaskId) {
        return this.http.delete(`${this.base()}/tickets/${pk}/subtasks/${encodeURIComponent(subtaskId)}`, { headers: this.headers() });
    }
    memberCandidates(pk) {
        return this.http.get(`${this.base()}/tickets/${pk}/member-candidates`, { headers: this.headers() });
    }
    addMember(pk, email) {
        return this.http.post(`${this.base()}/tickets/${pk}/members`, { email }, { headers: this.headers() });
    }
    removeMember(pk, email) {
        return this.http.request('DELETE', `${this.base()}/tickets/${pk}/members`, {
            body: { email },
            headers: this.headers(),
        });
    }
    connectLive(onTicket) {
        const httpBase = this.base();
        const gid = this.auth.sessionGid;
        if (!httpBase || !gid || typeof WebSocket === 'undefined')
            return () => undefined;
        const url = httpBase.replace(/^http/i, 'ws') + '/tickets/ws';
        let socket = null;
        let stopped = false;
        let ping = null;
        const open = () => {
            if (stopped)
                return;
            socket = new WebSocket(url);
            socket.onopen = () => {
                socket?.send(JSON.stringify({ type: 'auth', session_gid: gid }));
                ping = setInterval(() => socket?.send(JSON.stringify({ type: 'ping' })), 25000);
            };
            socket.onmessage = (event) => {
                try {
                    const body = JSON.parse(event.data);
                    const ref = body?.data?.ticket_ref;
                    if (body?.type === 'ticket_updated' || body?.type === 'service_comment') {
                        onTicket({
                            ticket_ref: ref ? String(ref) : '',
                            ticket_status: body?.data?.ticket_status ? String(body.data.ticket_status) : '',
                        });
                    }
                }
                catch { /* ignore */ }
            };
            socket.onclose = () => {
                if (ping)
                    clearInterval(ping);
                if (!stopped)
                    setTimeout(open, 2000);
            };
        };
        open();
        return () => {
            stopped = true;
            if (ping)
                clearInterval(ping);
            socket?.close();
        };
    }
    uploadFiles(files) {
        if (!files.length)
            return of([]);
        const uploads = files.map((file) => {
            const body = new FormData();
            body.append('file', file, file.name);
            body.append('category', 'ticket_attachments');
            return this.http.post(`${this.base()}/storage/upload`, body, {
                headers: this.headers(),
            }).pipe(map((result) => ({
                file_id: (result.file_id || '').trim(),
                filename: file.name,
            })));
        });
        return forkJoin(uploads);
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLinkService, deps: [{ token: i1.HttpClient }, { token: AuthService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLinkService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLinkService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: AuthService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class TicketNotificationService {
    http;
    auth;
    ws;
    ticketLink;
    config;
    tickets$ = new BehaviorSubject([]);
    unseenCount$ = new BehaviorSubject(0);
    wsSub = null;
    wsStatusSub = null;
    listening = false;
    stopLive = null;
    tickets = this.tickets$.asObservable();
    unseenCount = this.unseenCount$.asObservable();
    constructor(http, auth, ws, ticketLink, config) {
        this.http = http;
        this.auth = auth;
        this.ws = ws;
        this.ticketLink = ticketLink;
        this.config = config;
    }
    get enabled() {
        return !!this.config.enableTicketNotifications && !!this.config.ticketApiUrl;
    }
    get hasTickets() {
        return this.tickets$.value.length > 0;
    }
    ngOnDestroy() {
        this.stopListening();
    }
    /** @deprecated Use startListening */
    startPolling() {
        this.startListening();
    }
    /** @deprecated Use stopListening */
    stopPolling() {
        this.stopListening();
    }
    startListening() {
        if (!this.enabled || this.listening)
            return;
        this.listening = true;
        this.refresh();
        this.wsSub = this.ws.onMessage$
            .pipe(filter((msg) => msg.type === 'ticket_assigned' || msg.type === 'ticket_closed'))
            .subscribe((msg) => this.handleTicketEvent(msg.type, msg.data));
        this.wsStatusSub = this.ws.status$
            .pipe(filter((status) => status === 'authenticated'))
            .subscribe(() => this.refresh());
        this.stopLive = this.ticketLink.connectLive((event) => this.applyLiveTicket(event));
    }
    stopListening() {
        this.wsSub?.unsubscribe();
        this.wsSub = null;
        this.wsStatusSub?.unsubscribe();
        this.wsStatusSub = null;
        this.stopLive?.();
        this.stopLive = null;
        this.listening = false;
    }
    refresh() {
        const email = this.getUserEmail();
        if (!email)
            return;
        this.fetchUnseenCount(email).subscribe();
        this.fetchTickets(email).subscribe();
    }
    loadTickets() {
        const email = this.getUserEmail();
        if (!email)
            return;
        this.fetchTickets(email).subscribe();
    }
    markSeen(ticket) {
        const email = this.getUserEmail();
        if (!email || ticket.is_seen)
            return;
        const base = this.apiBase();
        this.http
            .post(`${base}/notifications/mark-seen/${encodeURIComponent(ticket.ticket_ref)}`, null, {
            params: { user_email: email },
            headers: this.sessionHeaders(),
        })
            .pipe(catchError(() => of(null)))
            .subscribe(() => {
            const next = this.tickets$.value.map((t) => t.ticket_ref === ticket.ticket_ref ? { ...t, is_seen: true } : t);
            this.tickets$.next(next);
            this.unseenCount$.next(next.filter((item) => !item.is_seen).length);
        });
    }
    navigateToDashboard() {
        const url = this.config.ticketDashboardUrl;
        if (!url)
            return;
        try {
            const target = new URL(url, window.location.origin);
            if (target.origin === window.location.origin) {
                window.location.assign(target.href);
            }
            else {
                window.open(target.href, '_blank', 'noopener');
            }
        }
        catch {
            window.open(url, '_blank', 'noopener');
        }
    }
    handleTicketEvent(type, data) {
        if (type === 'ticket_assigned' || type === 'ticket_closed') {
            this.loadTickets();
            const email = this.getUserEmail();
            if (email)
                this.fetchUnseenCount(email).subscribe();
        }
    }
    applyLiveTicket(event) {
        const status = (event.ticket_status || '').trim().toLowerCase();
        if (event.ticket_ref && status === 'closed') {
            const next = this.tickets$.value.filter((ticket) => ticket.ticket_ref !== event.ticket_ref);
            this.tickets$.next(next);
            this.unseenCount$.next(next.filter((ticket) => !ticket.is_seen).length);
        }
        else if (event.ticket_ref && status) {
            const rows = this.tickets$.value;
            const known = rows.some((ticket) => ticket.ticket_ref === event.ticket_ref);
            const next = known
                ? rows.map((ticket) => ticket.ticket_ref === event.ticket_ref
                    ? { ...ticket, ticket_status: event.ticket_status, is_seen: false }
                    : ticket)
                : rows;
            this.tickets$.next(next);
            this.unseenCount$.next(next.filter((ticket) => !ticket.is_seen).length);
        }
        this.loadTickets();
    }
    apiBase() {
        return (this.config.ticketApiUrl || '').replace(/\/$/, '');
    }
    /** The ticketing API rejects notification calls (400) that do not name the session. */
    sessionHeaders() {
        const sessionGid = this.auth.sessionGid;
        return sessionGid ? { 'X-Session-GID': sessionGid } : {};
    }
    fetchTickets(email) {
        return this.http
            .get(`${this.apiBase()}/notifications/ticket-work/${encodeURIComponent(email)}`, {
            headers: this.sessionHeaders(),
        })
            .pipe(tap((tickets) => {
            const rows = (tickets || []).filter((ticket) => (ticket.ticket_status || '').trim().toLowerCase() !== 'closed');
            this.tickets$.next(rows);
            this.unseenCount$.next(rows.filter((ticket) => !ticket.is_seen).length);
        }), catchError(() => {
            this.tickets$.next([]);
            return of([]);
        }));
    }
    fetchUnseenCount(email) {
        return this.http
            .get(`${this.apiBase()}/notifications/unseen-count/${encodeURIComponent(email)}`, {
            headers: this.sessionHeaders(),
        })
            .pipe(tap(() => undefined), catchError(() => of({ count: 0 })));
    }
    getUserEmail() {
        const contactEmail = this.auth.currentContact?.email?.trim();
        if (contactEmail)
            return contactEmail;
        const sessionRaw = localStorage.getItem('session');
        if (sessionRaw) {
            try {
                const parsed = JSON.parse(sessionRaw);
                const email = (parsed.email || parsed.user_email || '').trim();
                if (email)
                    return email;
            }
            catch {
                /* ignore */
            }
        }
        const cookieEmail = this.getCookie('user_email')?.trim();
        return cookieEmail || null;
    }
    getCookie(name) {
        const match = document.cookie.match(new RegExp(`(?:^|; )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`));
        return match ? decodeURIComponent(match[1]) : null;
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketNotificationService, deps: [{ token: i1.HttpClient }, { token: AuthService }, { token: MessagingWebSocketService }, { token: TicketLinkService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketNotificationService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketNotificationService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: AuthService }, { type: MessagingWebSocketService }, { type: TicketLinkService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class FloatingButtonComponent {
    store;
    ticketNotifications;
    unreadCount = 0;
    side = 'right';
    isOpen = false;
    isFloating = false;
    sub;
    constructor(store, ticketNotifications) {
        this.store = store;
        this.ticketNotifications = ticketNotifications;
    }
    ngOnInit() {
        this.sub = combineLatest([
            this.store.totalUnread,
            this.ticketNotifications.enabled ? this.ticketNotifications.unseenCount : of(0),
            this.store.sidebarSide,
            this.store.panelOpen,
            this.store.panelFloating,
        ]).subscribe(([messageCount, ticketCount, side, open, floating]) => {
            this.unreadCount = messageCount + ticketCount;
            this.side = side;
            this.isOpen = open;
            this.isFloating = floating;
        });
    }
    ngOnDestroy() {
        this.sub?.unsubscribe();
    }
    toggle() {
        this.store.togglePanel();
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: FloatingButtonComponent, deps: [{ token: MessagingStoreService }, { token: TicketNotificationService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: FloatingButtonComponent, isStandalone: true, selector: "app-floating-button", ngImport: i0, template: `
    <div
      *ngIf="!isOpen || isFloating"
      class="floating-btn"
      [class.side-left]="side === 'left'"
      [class.side-right]="side === 'right'"
      [class.panel-open]="isOpen"
      (click)="toggle()"
    >
      <div class="fab-inner" [class.has-unread]="unreadCount > 0">
        <svg class="ces-logo" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
          <path d="M 15 20 Q 15 15 20 15 L 80 15 Q 85 15 85 20 L 85 60 Q 85 65 80 65 L 35 65 L 20 80 L 20 65 Q 15 65 15 60 Z"
                fill="none" stroke="white" stroke-width="3"/>
          <g transform="translate(50, 40) scale(0.35)">
            <path d="M 0,-30 L 25,-15 L 25,15 L 0,30 L -25,15 L -25,-15 Z" fill="white"/>
          </g>
        </svg>
        <span *ngIf="unreadCount > 0" class="badge">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
      </div>
    </div>
  `, isInline: true, styles: [".floating-btn{position:fixed;bottom:20px;z-index:10000;cursor:pointer;-webkit-user-select:none;user-select:none}.floating-btn.side-right{right:20px}.floating-btn.side-left{left:20px}.fab-inner{width:44px;height:44px;border-radius:50%;background:#041322;border:2px solid rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;box-shadow:0 3px 16px #0009;transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease;position:relative}.fab-inner:hover{transform:scale(1.1);border-color:#fff6;box-shadow:0 4px 20px #000c}.fab-inner.has-unread{animation:pulse 2s infinite}.floating-btn.panel-open .fab-inner{background:#0a3d62;border-color:#ffffff59}.ces-logo{width:24px;height:24px}.badge{position:absolute;top:-8px;right:-6px;background:#ef4444;color:#fff;border-radius:10px;min-width:18px;height:18px;font-size:10px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 4px;border:2px solid #fff}@keyframes pulse{0%,to{box-shadow:0 3px 16px #0009;border-color:#ffffff2e}50%{box-shadow:0 3px 24px #ffffff26;border-color:#fff6}}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: FloatingButtonComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-floating-button', standalone: true, imports: [CommonModule], template: `
    <div
      *ngIf="!isOpen || isFloating"
      class="floating-btn"
      [class.side-left]="side === 'left'"
      [class.side-right]="side === 'right'"
      [class.panel-open]="isOpen"
      (click)="toggle()"
    >
      <div class="fab-inner" [class.has-unread]="unreadCount > 0">
        <svg class="ces-logo" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
          <path d="M 15 20 Q 15 15 20 15 L 80 15 Q 85 15 85 20 L 85 60 Q 85 65 80 65 L 35 65 L 20 80 L 20 65 Q 15 65 15 60 Z"
                fill="none" stroke="white" stroke-width="3"/>
          <g transform="translate(50, 40) scale(0.35)">
            <path d="M 0,-30 L 25,-15 L 25,15 L 0,30 L -25,15 L -25,-15 Z" fill="white"/>
          </g>
        </svg>
        <span *ngIf="unreadCount > 0" class="badge">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
      </div>
    </div>
  `, styles: [".floating-btn{position:fixed;bottom:20px;z-index:10000;cursor:pointer;-webkit-user-select:none;user-select:none}.floating-btn.side-right{right:20px}.floating-btn.side-left{left:20px}.fab-inner{width:44px;height:44px;border-radius:50%;background:#041322;border:2px solid rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;box-shadow:0 3px 16px #0009;transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease;position:relative}.fab-inner:hover{transform:scale(1.1);border-color:#fff6;box-shadow:0 4px 20px #000c}.fab-inner.has-unread{animation:pulse 2s infinite}.floating-btn.panel-open .fab-inner{background:#0a3d62;border-color:#ffffff59}.ces-logo{width:24px;height:24px}.badge{position:absolute;top:-8px;right:-6px;background:#ef4444;color:#fff;border-radius:10px;min-width:18px;height:18px;font-size:10px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 4px;border:2px solid #fff}@keyframes pulse{0%,to{box-shadow:0 3px 16px #0009;border-color:#ffffff2e}50%{box-shadow:0 3px 24px #ffffff26;border-color:#fff6}}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: TicketNotificationService }] });

/** Bug details from domain.ticket_type_detail, used when the row has no category. */
const BUG_DETAILS = new Set([
    'Visual Error',
    'Functionality Error',
    'Performance Issue',
    'Security Concern',
    'Data Integrity Issue',
    'User Experience Issue',
    'Accessibility Issue',
    'Compatibility Issue',
    'Login Issue',
]);
/** Request and Suggestion details from domain.ticket_type_detail. */
const REQUEST_DETAILS = new Set([
    'Visual Feature',
    'Additional Functionality',
    'Additional Data Requirements',
    'New Automation',
]);
/**
 * Type-detail options for one ticket type.
 * Prefers domain.ticket_type_detail.category, then the ticket-system seed names.
 */
function detailsForType(typeName, details) {
    const type = (typeName || '').trim();
    const key = type.toLowerCase();
    if (!type || key === 'other' || key === 'access control' || key === 'change control') {
        return [];
    }
    const active = details.filter((item) => item.is_active !== false);
    const keys = key === 'bug'
        ? ['bug']
        : key === 'request' || key === 'suggestion'
            ? ['request', 'suggestion']
            : [key];
    const byCategory = active.filter((item) => {
        const category = (item.category || '').trim().toLowerCase();
        return keys.includes(category) || category === 'general' || category === key;
    });
    if (byCategory.length)
        return byCategory;
    const names = key === 'bug'
        ? BUG_DETAILS
        : key === 'request' || key === 'suggestion'
            ? REQUEST_DETAILS
            : null;
    if (names) {
        const named = active.filter((item) => names.has(item.name));
        if (named.length)
            return named;
    }
    return active;
}

/** Files copied onto the clipboard, including screenshots and documents. */
function filesFromClipboard(event) {
    const data = event.clipboardData;
    if (!data)
        return [];
    const picked = [];
    if (data.files && data.files.length > 0) {
        picked.push(...Array.from(data.files));
    }
    else if (data.items) {
        for (const item of Array.from(data.items)) {
            if (item.kind !== 'file')
                continue;
            const file = item.getAsFile();
            if (file)
                picked.push(file);
        }
    }
    return picked.map(nameClipboardFile);
}
function dragHasFiles(event) {
    const types = event.dataTransfer?.types;
    if (!types)
        return false;
    return Array.from(types).includes('Files');
}
/** Screenshots arrive as image.png. Give each paste its own name. */
function nameClipboardFile(file) {
    const generic = !file.name || file.name === 'image.png' || file.name === 'blob';
    if (!generic)
        return file;
    const subtype = (file.type.split('/')[1] || 'bin').split('+')[0].replace('jpeg', 'jpg');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    return new File([file], `clipboard-${stamp}.${subtype}`, {
        type: file.type || 'application/octet-stream',
        lastModified: Date.now(),
    });
}

class TicketLoggerService {
    http;
    auth;
    config;
    constructor(http, auth, config) {
        this.http = http;
        this.auth = auth;
        this.config = config;
    }
    get enabled() {
        return !!(this.config.ticketApiUrl || '').trim();
    }
    loadFormOptions() {
        const headers = this.sessionHeaders();
        const base = this.apiBase();
        const active = (rows) => (rows || []).filter((row) => row.is_active !== false);
        const shellTools = new Set([
            'access control',
            'ticketing',
            'colosseum',
            'ops tasks',
            'ops timesheet',
        ]);
        const productTools = (rows) => active(rows).filter((row) => {
            const key = String(row.name || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
            return !!key && !shellTools.has(key);
        });
        return forkJoin({
            types: this.http.get(`${base}/domain/ticket-types`, { headers }),
            details: this.http.get(`${base}/domain/ticket-type-details`, { headers }),
            departments: this.http.get(`${base}/domain/departments`, { headers }),
            tools: this.http.get(`${base}/domain/my-tools`, { headers }),
        }).pipe(map((rows) => ({
            types: active(rows.types),
            details: active(rows.details),
            departments: active(rows.departments),
            tools: productTools(rows.tools),
        })));
    }
    uploadFiles(files) {
        if (!files.length)
            return of([]);
        const headers = this.sessionHeaders();
        return forkJoin(files.map((file) => {
            const body = new FormData();
            body.append('file', file, file.name);
            body.append('category', 'ticket_attachments');
            return this.http.post(`${this.apiBase()}/storage/upload`, body, { headers }).pipe(map((result) => {
                const fileId = (result?.file_id || '').trim();
                if (!fileId) {
                    throw new Error(`Upload did not return a file id for ${file.name}`);
                }
                return { file_id: fileId, filename: file.name };
            }));
        }));
    }
    createTicket(payload) {
        return this.http.post(`${this.apiBase()}/tickets`, payload, {
            headers: this.sessionHeaders(),
        });
    }
    reporterEmail() {
        const contactEmail = this.auth.currentContact?.email?.trim();
        if (contactEmail)
            return contactEmail;
        const match = document.cookie.match(/(?:^|; )user_email=([^;]*)/);
        return match ? decodeURIComponent(match[1]).trim() : '';
    }
    failureMessage(error) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        const detail = error instanceof HttpErrorResponse
            ? (typeof error.error?.detail === 'string' ? error.error.detail : '')
            : '';
        if (detail)
            return detail;
        if (error instanceof Error && error.message && !(error instanceof HttpErrorResponse)) {
            return error.message;
        }
        if (status === 400 || status === 401) {
            return 'Your session is not valid for tickets. Sign out and sign in again, then try again.';
        }
        if (status === 503) {
            return 'Tickets are unavailable for a moment because your sign-in could not be checked. Try again in a minute.';
        }
        if (!status) {
            return 'Could not reach the ticket service. Check your connection and try again.';
        }
        return 'Failed to create ticket. Please try again.';
    }
    apiBase() {
        return (this.config.ticketApiUrl || '').replace(/\/$/, '');
    }
    sessionHeaders() {
        const sessionGid = this.auth.sessionGid;
        return sessionGid ? { 'X-Session-GID': sessionGid } : {};
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, deps: [{ token: i1.HttpClient }, { token: AuthService }, { token: MESSAGING_CONFIG }], target: i0.ɵɵFactoryTarget.Injectable });
    static ɵprov = i0.ɵɵngDeclareInjectable({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, providedIn: 'root' });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerService, decorators: [{
            type: Injectable,
            args: [{ providedIn: 'root' }]
        }], ctorParameters: () => [{ type: i1.HttpClient }, { type: AuthService }, { type: undefined, decorators: [{
                    type: Inject,
                    args: [MESSAGING_CONFIG]
                }] }] });

class TicketLoggerComponent {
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
    title = '';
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
    logAnother() {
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
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketLoggerComponent, deps: [{ token: TicketLoggerService }], target: i0.ɵɵFactoryTarget.Component });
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
  `, isInline: true, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log--drop-hover{outline:2px dashed rgba(127,180,255,.65);outline-offset:4px;border-radius:10px;background:#1a5fa81f}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.ɵNgNoValidate, selector: "form:not([ngNoForm]):not([ngNativeValidate])" }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgControlStatusGroup, selector: "[formGroupName],[formArrayName],[ngModelGroup],[formGroup],form:not([ngNoForm]),[ngForm]" }, { kind: "directive", type: i4.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "directive", type: i4.NgForm, selector: "form:not([ngNoForm]):not([formGroup]),ng-form,[ngForm]", inputs: ["ngFormOptions"], outputs: ["ngSubmit"], exportAs: ["ngForm"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }] });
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
  `, styles: [".ticket-log,.ticket-log-done{margin:8px 12px 12px;display:flex;flex-direction:column;gap:6px}.ticket-log--drop-hover{outline:2px dashed rgba(127,180,255,.65);outline-offset:4px;border-radius:10px;background:#1a5fa81f}.ticket-log-label{margin-top:6px;font-size:11px;font-weight:600;color:#fffc}.ticket-log-label span{color:#f87171}select,textarea,input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}select option{color:#fff;background-color:#0d2540}select option:checked,select option:hover{color:#fff;background-color:#1a5fa8}textarea{resize:vertical;min-height:72px}input[readonly]{color:#ffffffb3}.ticket-log-hint,.ticket-log-error{margin:0;font-size:11px;color:#ffffffa6}.ticket-log-error{color:#fca5a5}.ticket-log-upload{border:2px dashed rgba(255,255,255,.15);border-radius:10px;padding:16px;text-align:center;cursor:pointer;background:#00000026;transition:border-color .15s ease,background .15s ease}.ticket-log-upload--hover{border-color:#7fb4ffa6;background:#1a5fa838}.ticket-log-upload-icon{font-size:24px;line-height:1;margin-bottom:6px}.ticket-log-upload-text{font-size:12px;color:#ffffff8c}.ticket-log-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}.ticket-log-file{display:flex;align-items:center;gap:6px;background:#2563eb1f;border:1px solid rgba(37,99,235,.25);border-radius:6px;padding:6px 8px 6px 10px;font-size:11px;color:#fffc;text-align:left}.ticket-log-file-name{flex:1;min-width:0;word-break:break-word}.ticket-log-file-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:#ffffffb3;padding:2px;border-radius:4px;cursor:pointer}.ticket-log-file-remove mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-subtasks{display:flex;flex-direction:column;gap:6px}.ticket-log-subtask{display:flex;align-items:center;gap:6px}.ticket-log-subtask-num{flex:0 0 auto;font-size:11px;color:#ffffffa6}.ticket-log-subtask input{flex:1;min-width:0}.ticket-log-subtask-remove,.ticket-log-subtask-add{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(255,255,255,.18);background:#ffffff0f;color:#ffffffe6;border-radius:8px;cursor:pointer}.ticket-log-subtask-remove{padding:6px}.ticket-log-subtask-add{align-self:flex-start;padding:6px 10px;font-size:12px;font-weight:600}.ticket-log-subtask-remove mat-icon,.ticket-log-subtask-add mat-icon{font-size:14px;width:14px;height:14px}.ticket-log-submit{margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid rgba(127,180,255,.5);background:#1a5fa873;color:#fff;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer}.ticket-log-submit:disabled{opacity:.6;cursor:default}.ticket-log-submit mat-icon,.ticket-log-done mat-icon{font-size:16px;width:16px;height:16px}.ticket-log-done{align-items:flex-start;padding:12px;border-radius:10px;border:1px solid rgba(127,180,255,.35);background:#1a5fa82e;color:#fff;font-size:13px}.ticket-log-done p{margin:0}\n"] }]
        }], ctorParameters: () => [{ type: TicketLoggerService }], propDecorators: { logged: [{
                type: Output
            }] } });

class InboxListComponent {
    store;
    ticketNotifications;
    inbox = [];
    myTickets = [];
    ticketUnseenCount = 0;
    ticketSection = 'available';
    ticketSearch = '';
    ticketStatusFilter = '';
    ticketPriorityFilter = '';
    ticketDateSort = 'newest';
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
    get ticketStatusOptions() {
        return [...new Set(this.myTickets
                .map((ticket) => (ticket.ticket_status || '').trim())
                .filter(Boolean))].sort((a, b) => a.localeCompare(b));
    }
    get ticketPriorityOptions() {
        return [...new Set(this.myTickets
                .map((ticket) => (ticket.priority_level || '').trim())
                .filter(Boolean))].sort((a, b) => a.localeCompare(b));
    }
    get orderedTickets() {
        const query = this.ticketSearch.trim().toLowerCase();
        const status = this.ticketStatusFilter.trim().toLowerCase();
        const priority = this.ticketPriorityFilter.trim().toLowerCase();
        const rows = this.myTickets.filter((ticket) => {
            if ((ticket.ticket_status || '').trim().toLowerCase() === 'closed')
                return false;
            if (status && (ticket.ticket_status || '').trim().toLowerCase() !== status)
                return false;
            if (priority && (ticket.priority_level || '').trim().toLowerCase() !== priority)
                return false;
            if (!query)
                return true;
            const ref = (ticket.ticket_ref || '').toLowerCase();
            const title = (ticket.title || '').toLowerCase();
            return ref.includes(query) || title.includes(query) || this.ticketLabel(ticket).toLowerCase().includes(query);
        });
        return rows.sort((a, b) => {
            const unread = Number(!b.is_seen) - Number(!a.is_seen);
            if (unread)
                return unread;
            const aTime = new Date(a.created_at || 0).getTime();
            const bTime = new Date(b.created_at || 0).getTime();
            return this.ticketDateSort === 'oldest' ? aTime - bTime : bTime - aTime;
        });
    }
    ticketLabel(ticket) {
        const ref = (ticket.ticket_ref || '').trim();
        const title = (ticket.title || '').trim();
        return title ? `${ref} ${title}` : ref;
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
            return this.ticketSection === 'available' && this.orderedTickets.length === 0;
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
        if (this.activeTab === 'tickets') {
            if (this.ticketSearch.trim() || this.ticketStatusFilter || this.ticketPriorityFilter) {
                return 'No tickets match these filters';
            }
            return 'No tickets assigned to you or submitted by you';
        }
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
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: InboxListComponent, deps: [{ token: MessagingStoreService }, { token: TicketNotificationService }], target: i0.ɵɵFactoryTarget.Component });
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
  `, isInline: true, styles: [".inbox-container{display:flex;flex-direction:column;height:100%;background:transparent;container-type:inline-size}.search-bar{display:flex;align-items:center;margin:8px 16px;padding:8px 12px;background:transparent;border-radius:10px}.search-icon{color:#ffffffb3;font-size:18px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.inbox-tabs{display:grid;grid-template-columns:repeat(var(--tab-count, 5),minmax(0,1fr));gap:5px;padding:10px 16px 12px;border-top:1px solid rgba(255,255,255,.1);flex-shrink:0}.inbox-tab{position:relative}.tab-badge{position:absolute;top:-6px;right:-2px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#ef4444;color:#fff;font-size:9px;font-weight:700;line-height:14px;text-align:center}.ticket-section-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 12px 4px}.ticket-section-tab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid rgba(255,255,255,.16);background:#ffffff0f;color:#ffffffc7;border-radius:8px;padding:7px 8px;font-size:12px;font-weight:700;cursor:pointer}.ticket-section-tab mat-icon{font-size:15px;width:15px;height:15px}.ticket-section-tab.active{background:#1a5fa866;border-color:#7fb4ff80;color:#fff}.ticket-filters{margin:4px 12px 10px;display:flex;flex-direction:column;gap:8px}.ticket-search{display:flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;border-radius:8px;padding:6px 10px}.ticket-search mat-icon{font-size:16px;width:16px;height:16px;color:#ffffff8c}.ticket-search input{flex:1;border:0;outline:0;background:transparent;color:#fff;font-size:12px}.ticket-filter-row{display:grid;grid-template-columns:1fr 1fr;gap:6px}.ticket-filter-row select{border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffe6;border-radius:8px;padding:6px 8px;font-size:11px}.ticket-filter-row select:last-child{grid-column:1 / -1}.ticket-item{position:relative;margin:8px 12px;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0a}.ticket-role-row{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.ticket-role,.ticket-priority{font-size:10px;font-weight:700;letter-spacing:.02em;border-radius:999px;padding:2px 7px}.ticket-role[data-role=assigned]{background:#38bdf838;color:#bae6fd}.ticket-role[data-role=submitted]{background:#34d39938;color:#bbf7d0}.ticket-priority{background:#fbbf242e;color:#fde68a}.ticket-item.unseen{border-color:#7fb4ff;background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.ticket-new{margin-right:auto;margin-left:8px;background:#ef4444;color:#fff;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px}.ticket-item-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.ticket-ref{font-weight:700;font-size:13px;color:#fff}.ticket-status{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:2px 6px;border-radius:4px;background:#ffffff1f;color:#ffffffd9;white-space:nowrap}.ticket-item-body{margin-bottom:10px}.ticket-type{margin:0 0 4px;font-size:12px;color:#ffffffe6}.ticket-meta{margin:0;font-size:11px;color:#ffffffa6}.ticket-item-actions{display:flex;flex-wrap:wrap;gap:6px}.ticket-action-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.2);background:#ffffff14;color:#ffffffe6;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:600;cursor:pointer}.ticket-action-btn mat-icon{font-size:14px;width:14px;height:14px}.ticket-action-btn--primary{border-color:#7fb4ff80;background:#1a5fa859;color:#fff}.ticket-action-btn:hover{background:#ffffff24}.ticket-unseen-dot{position:absolute;top:10px;left:6px;width:6px;height:6px;border-radius:50%;background:#60a5fa}.inbox-tab{min-width:0;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffb8;border-radius:999px;padding:6px 4px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s,color .15s}.inbox-tab mat-icon{font-size:clamp(17px,6cqw,21px);width:clamp(17px,6cqw,21px);height:clamp(17px,6cqw,21px);line-height:clamp(17px,6cqw,21px)}.inbox-tab:hover{background:#ffffff1f;color:#fff}.inbox-tab.active{background:#1a5fa859;border-color:#7fb4ff73;color:#fff}@container (max-width: 330px){.inbox-tabs{gap:3px;padding:8px 8px 10px}.inbox-tab{padding:6px 2px;letter-spacing:-.2px}}@container (max-width: 280px){.inbox-tabs{gap:2px;padding-left:6px;padding-right:6px}.inbox-tab{font-size:8.5px}}.conversation-list{flex:1;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.conversation-list::-webkit-scrollbar{display:none}.conversation-item{display:flex;align-items:center;padding:12px 16px;cursor:pointer;transition:background .15s;gap:12px}.conversation-item:hover{background:#ffffff1a}.conversation-item.has-unread{background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.avatar{width:48px;height:48px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.avatar mat-icon{color:#ffffffb3;font-size:24px}.group-avatar{background:#0a1f38}.group-avatar mat-icon{color:#ffffffb3}.project-avatar{background:#2563eb33}.project-avatar mat-icon{color:#bfdbfe}.project-container{border-bottom:1px solid rgba(255,255,255,.06)}.project-header{display:flex;align-items:center;padding:12px 16px;cursor:pointer;gap:12px;transition:background .15s}.project-header:hover{background:#ffffff14}.subgroup-create{width:28px;height:28px;border:1px solid rgba(191,219,254,.35);border-radius:999px;background:#2563eb2e;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}.subgroup-create mat-icon{font-size:18px;width:18px;height:18px}.expand-icon{color:#fff9;font-size:20px;width:20px;height:20px;flex-shrink:0}.subgroup-list{padding-bottom:6px}.subgroup-item{padding-left:32px;background:#ffffff06}.subgroup-avatar{width:38px;height:38px;background:#3b82f624}.subgroup-avatar mat-icon{color:#dbeafe;font-size:21px}.empty-subgroups{padding:8px 16px 12px 92px;color:#ffffff8c;font-size:12px}.conversation-info{flex:1;min-width:0}.info-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}.conv-name{font-weight:600;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}.conv-time{font-size:11px;color:#ffffffb3;flex-shrink:0;margin-left:8px}.info-bottom{display:flex;justify-content:space-between;align-items:center;gap:6px}.conv-preview{font-size:13px;color:#ffffffb3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}.has-unread .conv-name{color:#fff}.has-unread .conv-preview{color:#ffffffe6;font-weight:500}.unread-badge{background:#ef4444;color:#fff;border-radius:10px;min-width:20px;height:20px;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 6px;flex-shrink:0}.mention-badge{width:20px;height:20px;border-radius:999px;background:#7fb4ff33;border:1px solid rgba(127,180,255,.55);color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px #7fb4ff0f}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#9ca3af}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{margin:0 0 16px;font-size:14px}.settings-panel{padding:16px;color:#fff;display:flex;flex-direction:column;gap:12px}.settings-card{border-radius:14px;background:#ffffff12;border:1px solid rgba(255,255,255,.12);padding:16px;box-shadow:0 10px 28px #0000002e}.settings-header{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}.settings-icon{width:36px;height:36px;border-radius:10px;background:#1a5fa859;display:flex;align-items:center;justify-content:center;flex-shrink:0}.settings-icon mat-icon{color:#bfdbfe}.settings-icon.display-icon{background:#86efac24}.settings-icon.display-icon mat-icon{color:#bbf7d0}.settings-header h4{margin:0 0 4px;font-size:15px;font-weight:700}.settings-header p{margin:0;color:#ffffffa6;font-size:12px;line-height:1.4}.settings-toggle{width:100%;justify-content:center;border-radius:10px;color:#fff!important;border-color:#fff3!important;margin-bottom:16px}.settings-toggle mat-icon{margin-right:8px;font-size:18px;width:18px;height:18px}.volume-label{display:flex;justify-content:space-between;align-items:center;color:#ffffffc7;font-size:12px;font-weight:600;margin-bottom:8px}.settings-volume{width:100%;accent-color:#7fb4ff;cursor:pointer;margin-bottom:12px}.settings-preview{margin:0 0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0f;color:#f5f7ff;box-sizing:border-box}.message-preview{padding:9px 11px;line-height:1.35}.code-preview{padding:10px 11px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;line-height:1.45;white-space:pre-wrap;color:#dbeafe;background:#061827;margin-bottom:0}.context-menu{position:fixed;z-index:10001;background:#071d30;border-radius:8px;padding:4px 0;box-shadow:0 8px 24px #0000004d;min-width:200px}.ctx-item{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;color:#ffffffe6;font-size:13px;transition:background .15s}.ctx-item:hover{background:#ffffff1a}.ctx-item mat-icon{font-size:18px;width:18px;height:18px}.ctx-danger{color:#f87171}.ctx-danger:hover{background:#f8717126}.ctx-backdrop{position:fixed;inset:0;z-index:10000}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "pipe", type: i3.DecimalPipe, name: "number" }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.RangeValueAccessor, selector: "input[type=range][formControlName],input[type=range][formControl],input[type=range][ngModel]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatButton, selector: "    button[mat-button], button[mat-raised-button], button[mat-flat-button],    button[mat-stroked-button]  ", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatRippleModule }, { kind: "directive", type: i7.MatRipple, selector: "[mat-ripple], [matRipple]", inputs: ["matRippleColor", "matRippleUnbounded", "matRippleCentered", "matRippleRadius", "matRippleAnimation", "matRippleDisabled", "matRippleTrigger"], exportAs: ["matRipple"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }, { kind: "component", type: TicketLoggerComponent, selector: "app-ticket-logger", outputs: ["logged"] }] });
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
  `, styles: [".inbox-container{display:flex;flex-direction:column;height:100%;background:transparent;container-type:inline-size}.search-bar{display:flex;align-items:center;margin:8px 16px;padding:8px 12px;background:transparent;border-radius:10px}.search-icon{color:#ffffffb3;font-size:18px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.inbox-tabs{display:grid;grid-template-columns:repeat(var(--tab-count, 5),minmax(0,1fr));gap:5px;padding:10px 16px 12px;border-top:1px solid rgba(255,255,255,.1);flex-shrink:0}.inbox-tab{position:relative}.tab-badge{position:absolute;top:-6px;right:-2px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#ef4444;color:#fff;font-size:9px;font-weight:700;line-height:14px;text-align:center}.ticket-section-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 12px 4px}.ticket-section-tab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid rgba(255,255,255,.16);background:#ffffff0f;color:#ffffffc7;border-radius:8px;padding:7px 8px;font-size:12px;font-weight:700;cursor:pointer}.ticket-section-tab mat-icon{font-size:15px;width:15px;height:15px}.ticket-section-tab.active{background:#1a5fa866;border-color:#7fb4ff80;color:#fff}.ticket-filters{margin:4px 12px 10px;display:flex;flex-direction:column;gap:8px}.ticket-search{display:flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;border-radius:8px;padding:6px 10px}.ticket-search mat-icon{font-size:16px;width:16px;height:16px;color:#ffffff8c}.ticket-search input{flex:1;border:0;outline:0;background:transparent;color:#fff;font-size:12px}.ticket-filter-row{display:grid;grid-template-columns:1fr 1fr;gap:6px}.ticket-filter-row select{border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffe6;border-radius:8px;padding:6px 8px;font-size:11px}.ticket-filter-row select:last-child{grid-column:1 / -1}.ticket-item{position:relative;margin:8px 12px;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0a}.ticket-role-row{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.ticket-role,.ticket-priority{font-size:10px;font-weight:700;letter-spacing:.02em;border-radius:999px;padding:2px 7px}.ticket-role[data-role=assigned]{background:#38bdf838;color:#bae6fd}.ticket-role[data-role=submitted]{background:#34d39938;color:#bbf7d0}.ticket-priority{background:#fbbf242e;color:#fde68a}.ticket-item.unseen{border-color:#7fb4ff;background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.ticket-new{margin-right:auto;margin-left:8px;background:#ef4444;color:#fff;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px}.ticket-item-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.ticket-ref{font-weight:700;font-size:13px;color:#fff}.ticket-status{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:2px 6px;border-radius:4px;background:#ffffff1f;color:#ffffffd9;white-space:nowrap}.ticket-item-body{margin-bottom:10px}.ticket-type{margin:0 0 4px;font-size:12px;color:#ffffffe6}.ticket-meta{margin:0;font-size:11px;color:#ffffffa6}.ticket-item-actions{display:flex;flex-wrap:wrap;gap:6px}.ticket-action-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.2);background:#ffffff14;color:#ffffffe6;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:600;cursor:pointer}.ticket-action-btn mat-icon{font-size:14px;width:14px;height:14px}.ticket-action-btn--primary{border-color:#7fb4ff80;background:#1a5fa859;color:#fff}.ticket-action-btn:hover{background:#ffffff24}.ticket-unseen-dot{position:absolute;top:10px;left:6px;width:6px;height:6px;border-radius:50%;background:#60a5fa}.inbox-tab{min-width:0;border:1px solid rgba(255,255,255,.14);background:#ffffff0f;color:#ffffffb8;border-radius:999px;padding:6px 4px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s,color .15s}.inbox-tab mat-icon{font-size:clamp(17px,6cqw,21px);width:clamp(17px,6cqw,21px);height:clamp(17px,6cqw,21px);line-height:clamp(17px,6cqw,21px)}.inbox-tab:hover{background:#ffffff1f;color:#fff}.inbox-tab.active{background:#1a5fa859;border-color:#7fb4ff73;color:#fff}@container (max-width: 330px){.inbox-tabs{gap:3px;padding:8px 8px 10px}.inbox-tab{padding:6px 2px;letter-spacing:-.2px}}@container (max-width: 280px){.inbox-tabs{gap:2px;padding-left:6px;padding-right:6px}.inbox-tab{font-size:8.5px}}.conversation-list{flex:1;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.conversation-list::-webkit-scrollbar{display:none}.conversation-item{display:flex;align-items:center;padding:12px 16px;cursor:pointer;transition:background .15s;gap:12px}.conversation-item:hover{background:#ffffff1a}.conversation-item.has-unread{background:#1a5fa847;box-shadow:inset 3px 0 #60a5fa}.avatar{width:48px;height:48px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.avatar mat-icon{color:#ffffffb3;font-size:24px}.group-avatar{background:#0a1f38}.group-avatar mat-icon{color:#ffffffb3}.project-avatar{background:#2563eb33}.project-avatar mat-icon{color:#bfdbfe}.project-container{border-bottom:1px solid rgba(255,255,255,.06)}.project-header{display:flex;align-items:center;padding:12px 16px;cursor:pointer;gap:12px;transition:background .15s}.project-header:hover{background:#ffffff14}.subgroup-create{width:28px;height:28px;border:1px solid rgba(191,219,254,.35);border-radius:999px;background:#2563eb2e;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}.subgroup-create mat-icon{font-size:18px;width:18px;height:18px}.expand-icon{color:#fff9;font-size:20px;width:20px;height:20px;flex-shrink:0}.subgroup-list{padding-bottom:6px}.subgroup-item{padding-left:32px;background:#ffffff06}.subgroup-avatar{width:38px;height:38px;background:#3b82f624}.subgroup-avatar mat-icon{color:#dbeafe;font-size:21px}.empty-subgroups{padding:8px 16px 12px 92px;color:#ffffff8c;font-size:12px}.conversation-info{flex:1;min-width:0}.info-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}.conv-name{font-weight:600;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}.conv-time{font-size:11px;color:#ffffffb3;flex-shrink:0;margin-left:8px}.info-bottom{display:flex;justify-content:space-between;align-items:center;gap:6px}.conv-preview{font-size:13px;color:#ffffffb3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}.has-unread .conv-name{color:#fff}.has-unread .conv-preview{color:#ffffffe6;font-weight:500}.unread-badge{background:#ef4444;color:#fff;border-radius:10px;min-width:20px;height:20px;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 6px;flex-shrink:0}.mention-badge{width:20px;height:20px;border-radius:999px;background:#7fb4ff33;border:1px solid rgba(127,180,255,.55);color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px #7fb4ff0f}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#9ca3af}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{margin:0 0 16px;font-size:14px}.settings-panel{padding:16px;color:#fff;display:flex;flex-direction:column;gap:12px}.settings-card{border-radius:14px;background:#ffffff12;border:1px solid rgba(255,255,255,.12);padding:16px;box-shadow:0 10px 28px #0000002e}.settings-header{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}.settings-icon{width:36px;height:36px;border-radius:10px;background:#1a5fa859;display:flex;align-items:center;justify-content:center;flex-shrink:0}.settings-icon mat-icon{color:#bfdbfe}.settings-icon.display-icon{background:#86efac24}.settings-icon.display-icon mat-icon{color:#bbf7d0}.settings-header h4{margin:0 0 4px;font-size:15px;font-weight:700}.settings-header p{margin:0;color:#ffffffa6;font-size:12px;line-height:1.4}.settings-toggle{width:100%;justify-content:center;border-radius:10px;color:#fff!important;border-color:#fff3!important;margin-bottom:16px}.settings-toggle mat-icon{margin-right:8px;font-size:18px;width:18px;height:18px}.volume-label{display:flex;justify-content:space-between;align-items:center;color:#ffffffc7;font-size:12px;font-weight:600;margin-bottom:8px}.settings-volume{width:100%;accent-color:#7fb4ff;cursor:pointer;margin-bottom:12px}.settings-preview{margin:0 0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0f;color:#f5f7ff;box-sizing:border-box}.message-preview{padding:9px 11px;line-height:1.35}.code-preview{padding:10px 11px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;line-height:1.45;white-space:pre-wrap;color:#dbeafe;background:#061827;margin-bottom:0}.context-menu{position:fixed;z-index:10001;background:#071d30;border-radius:8px;padding:4px 0;box-shadow:0 8px 24px #0000004d;min-width:200px}.ctx-item{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;color:#ffffffe6;font-size:13px;transition:background .15s}.ctx-item:hover{background:#ffffff1a}.ctx-item mat-icon{font-size:18px;width:18px;height:18px}.ctx-danger{color:#f87171}.ctx-danger:hover{background:#f8717126}.ctx-backdrop{position:fixed;inset:0;z-index:10000}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: TicketNotificationService }] });

class MessageInputComponent {
    tickets;
    store;
    conversationId = null;
    replyTo = null;
    enableMentions = false;
    mentionOptions = [];
    showTicketPicker = true;
    messageSent = new EventEmitter();
    messageWithFiles = new EventEmitter();
    replyCancelled = new EventEmitter();
    fileInput;
    messageTextarea;
    constructor(tickets, store) {
        this.tickets = tickets;
        this.store = store;
    }
    messageText = '';
    ticketPickerOpen = false;
    ticketLoading = false;
    ticketFilter = '';
    ticketChoices = [];
    selectedFiles = [];
    textareaHeight = 36;
    mentionSuggestions = [];
    detectedCodeLanguage = null;
    codeDetectionDismissed = false;
    draftPrefix = 'messaging_draft_';
    lastConversationId = null;
    resizing = false;
    resizeStartY = 0;
    resizeStartHeight = 0;
    minTextareaHeight = 36;
    maxTextareaHeight = 180;
    manualTextareaHeight = this.minTextareaHeight;
    activeMentionStart = -1;
    activeMentionEnd = -1;
    boundResizeMove = this.onResizeMove.bind(this);
    boundResizeEnd = this.onResizeEnd.bind(this);
    ngOnChanges(changes) {
        if (!changes['conversationId'])
            return;
        if (this.lastConversationId && this.lastConversationId !== this.conversationId) {
            this.persistDraft(this.lastConversationId, this.messageText);
        }
        this.lastConversationId = this.conversationId;
        this.messageText = this.loadDraft(this.conversationId);
        this.updateCodeDetection(this.messageText);
        this.queueAutoResize();
    }
    ngAfterViewInit() {
        this.queueAutoResize();
    }
    ngOnDestroy() {
        document.removeEventListener('mousemove', this.boundResizeMove);
        document.removeEventListener('mouseup', this.boundResizeEnd);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    }
    get ticketsEnabled() {
        return this.tickets.enabled;
    }
    get filteredTickets() {
        const query = this.ticketFilter.trim().toLowerCase();
        const rows = query
            ? this.ticketChoices.filter((ticket) => `${ticket.ticket_ref} ${ticket.type || ''} ${ticket.comments || ''}`.toLowerCase().includes(query))
            : this.ticketChoices;
        return rows.slice(0, 30);
    }
    toggleTicketPicker() {
        this.ticketPickerOpen = !this.ticketPickerOpen;
        if (!this.ticketPickerOpen || this.ticketChoices.length || this.ticketLoading)
            return;
        this.ticketLoading = true;
        this.tickets.listTickets().subscribe({
            next: (rows) => {
                this.ticketChoices = rows || [];
                this.ticketLoading = false;
            },
            error: () => {
                this.ticketChoices = [];
                this.ticketLoading = false;
            },
        });
    }
    insertTicket(ticketRef) {
        const token = ticketRef.trim();
        if (!token)
            return;
        const spacer = this.messageText && !/\s$/.test(this.messageText) ? ' ' : '';
        this.onTextChange(`${this.messageText}${spacer}${token} `);
        this.ticketPickerOpen = false;
        this.queueAutoResize();
    }
    openTicket(ticketRef) {
        this.ticketPickerOpen = false;
        this.store.openTicket(ticketRef);
    }
    get canSend() {
        return this.messageText.trim().length > 0 || this.selectedFiles.length > 0;
    }
    send() {
        if (!this.canSend)
            return;
        const text = this.messageText.trim();
        const forcePlainText = !!this.detectedCodeLanguage && this.codeDetectionDismissed;
        if (this.selectedFiles.length > 0) {
            this.messageWithFiles.emit({ text, files: [...this.selectedFiles], forcePlainText });
        }
        else {
            this.messageSent.emit({ text, forcePlainText });
        }
        this.resetComposer(true);
    }
    resetComposer(clearDraft) {
        this.messageText = '';
        this.selectedFiles = [];
        this.mentionSuggestions = [];
        this.detectedCodeLanguage = null;
        this.codeDetectionDismissed = false;
        this.manualTextareaHeight = this.minTextareaHeight;
        if (clearDraft)
            this.clearDraft(this.conversationId);
        if (this.fileInput)
            this.fileInput.nativeElement.value = '';
        this.queueAutoResize();
    }
    onTextChange(value) {
        this.messageText = value;
        this.persistDraft(this.conversationId, value);
        this.updateMentionSuggestions();
        this.updateCodeDetection(value);
        this.queueAutoResize();
    }
    onPaste(event) {
        const clipboardItems = Array.from(event.clipboardData?.items || []);
        const imageFiles = clipboardItems
            .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
            .map((item) => item.getAsFile())
            .filter((file) => !!file)
            .map((file) => this.nameClipboardImage(file));
        if (imageFiles.length > 0) {
            this.addFiles(imageFiles);
            const text = event.clipboardData?.getData('text/plain') || '';
            if (!text.trim()) {
                event.preventDefault();
            }
        }
        const html = event.clipboardData?.getData('text/html') || '';
        if (!html || !/<table[\s>]/i.test(html))
            return;
        const tableText = this.htmlTableToText(html);
        if (!tableText)
            return;
        event.preventDefault();
        this.insertTextAtCursor(tableText);
    }
    autoResize() {
        const el = this.messageTextarea?.nativeElement;
        if (!el)
            return;
        el.style.height = 'auto';
        const nextHeight = Math.min(Math.max(el.scrollHeight, this.manualTextareaHeight, this.minTextareaHeight), this.maxTextareaHeight);
        this.textareaHeight = nextHeight;
        el.style.height = `${nextHeight}px`;
        el.style.overflowY = nextHeight >= this.maxTextareaHeight ? 'auto' : 'hidden';
    }
    onResizeStart(event) {
        event.preventDefault();
        this.resizing = true;
        this.resizeStartY = event.clientY;
        this.resizeStartHeight = this.textareaHeight;
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundResizeMove);
        document.addEventListener('mouseup', this.boundResizeEnd);
    }
    onResizeMove(event) {
        if (!this.resizing)
            return;
        const dy = this.resizeStartY - event.clientY;
        const nextHeight = Math.max(this.minTextareaHeight, Math.min(this.maxTextareaHeight, this.resizeStartHeight + dy));
        this.manualTextareaHeight = nextHeight;
        this.textareaHeight = nextHeight;
    }
    onResizeEnd() {
        if (!this.resizing)
            return;
        this.resizing = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundResizeMove);
        document.removeEventListener('mouseup', this.boundResizeEnd);
    }
    queueAutoResize() {
        setTimeout(() => this.autoResize());
    }
    draftKey(conversationId) {
        return `${this.draftPrefix}${conversationId}`;
    }
    loadDraft(conversationId) {
        if (!conversationId)
            return '';
        return localStorage.getItem(this.draftKey(conversationId)) || '';
    }
    persistDraft(conversationId, value) {
        if (!conversationId)
            return;
        const key = this.draftKey(conversationId);
        if (value.trim()) {
            localStorage.setItem(key, value);
        }
        else {
            localStorage.removeItem(key);
        }
    }
    clearDraft(conversationId) {
        if (!conversationId)
            return;
        localStorage.removeItem(this.draftKey(conversationId));
    }
    htmlTableToText(html) {
        try {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const table = doc.querySelector('table');
            if (!table)
                return '';
            const rows = Array.from(table.querySelectorAll('tr'));
            return rows
                .map((row) => Array.from(row.querySelectorAll('th,td'))
                .map((cell) => (cell.textContent || '').replace(/\s+/g, ' ').trim())
                .join('\t'))
                .filter(Boolean)
                .join('\n');
        }
        catch {
            return '';
        }
    }
    insertTextAtCursor(text) {
        const textarea = this.messageTextarea?.nativeElement;
        if (!textarea) {
            this.onTextChange(`${this.messageText}${text}`);
            return;
        }
        const start = textarea.selectionStart ?? this.messageText.length;
        const end = textarea.selectionEnd ?? this.messageText.length;
        const next = `${this.messageText.slice(0, start)}${text}${this.messageText.slice(end)}`;
        this.onTextChange(next);
        setTimeout(() => {
            textarea.selectionStart = textarea.selectionEnd = start + text.length;
        });
    }
    nameClipboardImage(file) {
        const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        const filename = `clipboard-image-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
        return new File([file], filename, { type: file.type || 'image/png', lastModified: Date.now() });
    }
    focus() {
        setTimeout(() => this.messageTextarea?.nativeElement?.focus());
    }
    updateMentionSuggestions() {
        if (!this.enableMentions || !this.mentionOptions.length) {
            this.mentionSuggestions = [];
            return;
        }
        const textarea = this.messageTextarea?.nativeElement;
        const caret = textarea?.selectionStart ?? this.messageText.length;
        const beforeCaret = this.messageText.slice(0, caret);
        const match = beforeCaret.match(/(^|\s)@([a-zA-Z0-9._-]{0,32})$/);
        if (!match) {
            this.mentionSuggestions = [];
            this.activeMentionStart = -1;
            this.activeMentionEnd = -1;
            return;
        }
        const query = (match[2] || '').toLowerCase();
        this.activeMentionEnd = caret;
        this.activeMentionStart = caret - query.length - 1;
        this.mentionSuggestions = this.mentionOptions
            .filter((option) => option.token.toLowerCase().includes(query) ||
            option.label.toLowerCase().includes(query))
            .slice(0, 5);
    }
    insertMention(option) {
        if (this.activeMentionStart < 0)
            return;
        const start = this.activeMentionStart;
        const end = this.activeMentionEnd >= start ? this.activeMentionEnd : this.messageText.length;
        const mentionText = `@${option.token} `;
        const next = `${this.messageText.slice(0, start)}${mentionText}${this.messageText.slice(end)}`;
        this.onTextChange(next);
        this.mentionSuggestions = [];
        setTimeout(() => {
            const textarea = this.messageTextarea?.nativeElement;
            if (!textarea)
                return;
            const caret = start + mentionText.length;
            textarea.focus();
            textarea.selectionStart = textarea.selectionEnd = caret;
            this.queueAutoResize();
        });
    }
    dismissCodeDetection() {
        this.codeDetectionDismissed = true;
    }
    updateCodeDetection(value) {
        const language = this.detectCodeLanguage(value);
        if (!language) {
            this.detectedCodeLanguage = null;
            this.codeDetectionDismissed = false;
            return;
        }
        if (language !== this.detectedCodeLanguage) {
            this.codeDetectionDismissed = false;
        }
        this.detectedCodeLanguage = language;
    }
    detectCodeLanguage(value) {
        const trimmed = value.trim();
        if (!trimmed || this.looksLikeMarkdown(trimmed) || this.isTableContent(trimmed))
            return null;
        const fenced = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*\n?[\s\S]*?```$/);
        if (fenced)
            return (fenced[1] || 'code').toLowerCase();
        if (!trimmed.includes('\n') && trimmed.length < 40)
            return null;
        if (/^\s*(select|with|insert|update|delete|create|alter|drop)\b/i.test(trimmed))
            return 'sql';
        const jsDeclaration = /\b(function|const|let|var)\s+[A-Za-z_$][\w$]*\s*(=|=>|\(|:)/.test(trimmed);
        const jsSyntax = /(=>|console\.log|import\s+.*from|export\s+|[{};])/.test(trimmed);
        if (jsDeclaration || jsSyntax)
            return 'javascript';
        if (/\b(def|import|from|print|class)\b/.test(trimmed) && /:\s*$|^\s{4}/m.test(trimmed))
            return 'python';
        if (/<\/?[a-z][\s\S]*>/i.test(trimmed))
            return 'html';
        if (/[{};]/.test(trimmed) && /[:=]/.test(trimmed))
            return 'code';
        return null;
    }
    looksLikeMarkdown(content) {
        return /(^#{1,6}\s)|(^[-*]\s)|(^\d+\.\s)|(^>\s)|(\*\*[^*]+\*\*)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(^---$)|(^-\s\[[ x]\]\s)|(^```[a-zA-Z0-9_+-]*\s*$)/m.test(content);
    }
    isTableContent(content) {
        if (!content.includes('\t'))
            return false;
        const rows = content
            .split(/\r?\n/)
            .map((row) => row.split('\t').map((cell) => cell.trim()))
            .filter((row) => row.some(Boolean));
        return rows.length >= 2 && rows.some((row) => row.length >= 2);
    }
    onKeydown(event) {
        if (event.key === 'Escape' && this.mentionSuggestions.length > 0) {
            this.mentionSuggestions = [];
            event.preventDefault();
            return;
        }
        if (event.key === 'Enter' && this.mentionSuggestions.length > 0) {
            event.preventDefault();
            this.insertMention(this.mentionSuggestions[0]);
            return;
        }
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.send();
        }
    }
    onEnter(event) {
        const ke = event;
        if (!ke.shiftKey) {
            ke.preventDefault();
            this.send();
        }
    }
    onFilesSelected(event) {
        const input = event.target;
        if (input.files) {
            this.addFiles(Array.from(input.files));
        }
    }
    addFiles(files) {
        if (!files.length)
            return;
        this.selectedFiles = [...this.selectedFiles, ...files];
    }
    removeFile(index) {
        this.selectedFiles.splice(index, 1);
        this.selectedFiles = [...this.selectedFiles];
    }
    getFileIcon(file) {
        const type = file.type;
        if (type.startsWith('image/'))
            return 'image';
        if (type.startsWith('video/'))
            return 'videocam';
        if (type.startsWith('audio/'))
            return 'audiotrack';
        if (type.includes('pdf'))
            return 'picture_as_pdf';
        if (type.includes('spreadsheet') || type.includes('excel'))
            return 'table_chart';
        if (type.includes('document') || type.includes('word'))
            return 'description';
        return 'insert_drive_file';
    }
    formatSize(bytes) {
        if (bytes < 1024)
            return bytes + ' B';
        if (bytes < 1024 * 1024)
            return (bytes / 1024).toFixed(0) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessageInputComponent, deps: [{ token: TicketLinkService }, { token: MessagingStoreService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: MessageInputComponent, isStandalone: true, selector: "app-message-input", inputs: { conversationId: "conversationId", replyTo: "replyTo", enableMentions: "enableMentions", mentionOptions: "mentionOptions", showTicketPicker: "showTicketPicker" }, outputs: { messageSent: "messageSent", messageWithFiles: "messageWithFiles", replyCancelled: "replyCancelled" }, viewQueries: [{ propertyName: "fileInput", first: true, predicate: ["fileInput"], descendants: true }, { propertyName: "messageTextarea", first: true, predicate: ["messageTextarea"], descendants: true }], usesOnChanges: true, ngImport: i0, template: `
    <div
      class="message-input-container"
    >
      <div
        class="input-resize-handle"
        title="Drag up to expand message box"
        (mousedown)="onResizeStart($event)"
      >
        <span></span>
      </div>

      <div *ngIf="replyTo" class="reply-compose-preview">
        <mat-icon>reply</mat-icon>
        <div class="compose-preview-text">
          <span>Replying to {{ replyTo.senderName }}</span>
          <p>{{ replyTo.content }}</p>
        </div>
        <button type="button" class="compose-cancel-btn" (click)="replyCancelled.emit()" title="Cancel reply">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- File previews -->
      <div *ngIf="selectedFiles.length > 0" class="file-previews">
        <div *ngFor="let file of selectedFiles; let i = index" class="file-chip">
          <mat-icon class="file-icon">{{ getFileIcon(file) }}</mat-icon>
          <span class="file-name">{{ file.name }}</span>
          <span class="file-size">{{ formatSize(file.size) }}</span>
          <button mat-icon-button class="file-remove" (click)="removeFile(i)">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <div *ngIf="ticketPickerOpen" class="ticket-picker">
        <input
          type="text"
          class="ticket-picker-search"
          [(ngModel)]="ticketFilter"
          placeholder="Find a ticket..."
        />
        <p *ngIf="ticketLoading" class="ticket-picker-empty">Loading tickets...</p>
        <p *ngIf="!ticketLoading && filteredTickets.length === 0" class="ticket-picker-empty">No tickets to reference.</p>
        <div *ngFor="let ticket of filteredTickets" class="ticket-picker-row">
          <button type="button" class="ticket-picker-insert" (click)="insertTicket(ticket.ticket_ref)">
            <strong>{{ ticket.ticket_ref }}</strong>
            <span>{{ ticket.type }}</span>
          </button>
          <button type="button" class="ticket-picker-open" (click)="openTicket(ticket.ticket_ref)" title="Open ticket">
            <mat-icon>forum</mat-icon>
          </button>
        </div>
      </div>

      <div *ngIf="mentionSuggestions.length > 0" class="mention-suggestions">
        <button
          type="button"
          *ngFor="let option of mentionSuggestions"
          class="mention-suggestion"
          (mousedown)="$event.preventDefault()"
          (click)="insertMention(option)"
        >
          <span class="mention-avatar">&#64;</span>
          <span>{{ option.label }}</span>
          <small>&#64;{{ option.token }}</small>
        </button>
      </div>

      <div *ngIf="detectedCodeLanguage && !codeDetectionDismissed" class="code-detection-chip">
        <mat-icon>code</mat-icon>
        <span>Looks like {{ detectedCodeLanguage }} code</span>
        <button
          type="button"
          class="code-detection-close"
          (click)="dismissCodeDetection()"
          title="Send as normal text"
        >
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="input-wrapper">
        <button mat-icon-button class="attach-btn" (click)="fileInput.click()" title="Attach files">
          <mat-icon>attach_file</mat-icon>
        </button>
        <button
          *ngIf="ticketsEnabled && showTicketPicker"
          mat-icon-button
          class="attach-btn"
          type="button"
          (click)="toggleTicketPicker()"
          title="Reference a ticket"
        >
          <mat-icon>confirmation_number</mat-icon>
        </button>
        <input
          #fileInput
          type="file"
          multiple
          style="display:none"
          (change)="onFilesSelected($event)"
        />
        <textarea
          #messageTextarea
          [ngModel]="messageText"
          (ngModelChange)="onTextChange($event)"
          (input)="autoResize()"
          (paste)="onPaste($event)"
          (click)="updateMentionSuggestions()"
          (keyup)="updateMentionSuggestions()"
          (keydown)="onKeydown($event)"
          placeholder="Type a message..."
          rows="1"
          class="message-textarea"
          [style.height.px]="textareaHeight"
        ></textarea>
        <button
          mat-icon-button
          class="send-btn"
          [disabled]="!canSend"
          (click)="send()"
        >
          <mat-icon>send</mat-icon>
        </button>
      </div>

    </div>
  `, isInline: true, styles: [".message-input-container{padding:8px 12px;border-top:1px solid rgba(255,255,255,.15);background:transparent;position:relative}.input-resize-handle{position:absolute;top:-5px;left:0;right:0;height:10px;display:flex;align-items:center;justify-content:center;cursor:ns-resize;z-index:2}.input-resize-handle span{width:42px;height:3px;border-radius:999px;background:#ffffff38;transition:background .15s,width .15s}.input-resize-handle:hover span{width:56px;background:#ffffff6b}.file-previews{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;max-height:80px;overflow-y:auto}.reply-compose-preview{display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:8px 10px;border-radius:12px;background:#7fb4ff1f;border-left:3px solid rgba(127,180,255,.8);color:#fff}.reply-compose-preview>mat-icon{color:#bfdbfe;font-size:18px;width:18px;height:18px;flex-shrink:0}.compose-preview-text{min-width:0;flex:1}.compose-preview-text span{display:block;font-size:11px;font-weight:700;color:#bfdbfe;margin-bottom:2px}.compose-preview-text p{margin:0;font-size:12px;color:#ffffffc7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.compose-cancel-btn{width:24px;height:24px;border:none;border-radius:999px;background:#ffffff14;color:#fffc;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex-shrink:0}.compose-cancel-btn mat-icon{font-size:16px;width:16px;height:16px}.mention-suggestions{margin-bottom:8px;border-radius:12px;overflow:hidden;background:#071d30;border:1px solid rgba(127,180,255,.22);box-shadow:0 10px 24px #0000003d}.mention-suggestion{width:100%;border:none;background:transparent;color:#fff;display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;text-align:left}.mention-suggestion:hover,.mention-suggestion:focus{background:#7fb4ff24;outline:none}.mention-avatar{width:22px;height:22px;border-radius:999px;background:#7fb4ff38;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0}.mention-suggestion small{margin-left:auto;color:#ffffff85;font-size:11px}.code-detection-chip{display:inline-flex;align-items:center;gap:7px;margin-bottom:8px;padding:6px 8px;border-radius:999px;background:#7fb4ff24;border:1px solid rgba(127,180,255,.32);color:#bfdbfe;font-size:12px;font-weight:700}.code-detection-chip>mat-icon{font-size:15px;width:15px;height:15px}.code-detection-close{width:20px;height:20px;border:none;border-radius:999px;background:#ffffff14;color:#ffffffd1;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.code-detection-close mat-icon{font-size:14px;width:14px;height:14px}.file-chip{display:flex;align-items:center;gap:4px;background:#ffffff26;border-radius:8px;padding:4px 4px 4px 8px;max-width:200px}.file-icon{font-size:16px;width:16px;height:16px;color:#fffc}.file-name{font-size:12px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100px}.file-size{font-size:10px;color:#ffffff80;flex-shrink:0}.file-remove{width:20px!important;height:20px!important}.file-remove mat-icon{font-size:14px;width:14px;height:14px;color:#fff9}.input-wrapper{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:2px 4px}.attach-btn,.send-btn{flex-shrink:0;width:36px;height:36px;padding:0!important;margin:0;min-width:36px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;line-height:0!important}.attach-btn mat-icon,.send-btn mat-icon{color:#ffffffb3;font-size:20px;width:20px;height:20px;line-height:20px;margin:0;display:flex;align-items:center;justify-content:center}.send-btn mat-icon{color:#ffffffe6}.message-textarea{flex:1;border:none;outline:none;background:transparent;resize:none;font-size:14px;font-family:inherit;line-height:1.5;min-height:24px;max-height:180px;padding:7px 0;color:#fff;overflow-y:hidden;box-sizing:border-box}.message-textarea::placeholder{color:#ffffff80}.ticket-picker{margin:0 0 8px;max-height:220px;overflow:auto;border:1px solid rgba(255,255,255,.15);border-radius:10px;background:#0b1c30}.ticket-picker-search,.ticket-picker-empty{display:block;width:100%;box-sizing:border-box;padding:8px 10px;color:#ffffffb3;font-size:12px}.ticket-picker-search{border:0;border-bottom:1px solid rgba(255,255,255,.12);background:transparent;color:#fff}.ticket-picker-row{display:flex;align-items:center}.ticket-picker-insert,.ticket-picker-open{border:0;background:transparent;color:#e2e8f0;cursor:pointer}.ticket-picker-insert{flex:1;display:flex;flex-direction:column;align-items:flex-start;padding:8px 10px;text-align:left}.ticket-picker-insert span{color:#ffffff8c;font-size:11px}.send-btn:disabled mat-icon{color:#ffffff4d}:host ::ng-deep .attach-btn .mat-mdc-button-touch-target,:host ::ng-deep .send-btn .mat-mdc-button-touch-target{height:36px!important;width:36px!important}:host ::ng-deep .attach-btn .mdc-icon-button__icon,:host ::ng-deep .send-btn .mdc-icon-button__icon{display:flex!important;align-items:center!important;justify-content:center!important;margin:0!important;padding:0!important}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessageInputComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-message-input', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule], template: `
    <div
      class="message-input-container"
    >
      <div
        class="input-resize-handle"
        title="Drag up to expand message box"
        (mousedown)="onResizeStart($event)"
      >
        <span></span>
      </div>

      <div *ngIf="replyTo" class="reply-compose-preview">
        <mat-icon>reply</mat-icon>
        <div class="compose-preview-text">
          <span>Replying to {{ replyTo.senderName }}</span>
          <p>{{ replyTo.content }}</p>
        </div>
        <button type="button" class="compose-cancel-btn" (click)="replyCancelled.emit()" title="Cancel reply">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- File previews -->
      <div *ngIf="selectedFiles.length > 0" class="file-previews">
        <div *ngFor="let file of selectedFiles; let i = index" class="file-chip">
          <mat-icon class="file-icon">{{ getFileIcon(file) }}</mat-icon>
          <span class="file-name">{{ file.name }}</span>
          <span class="file-size">{{ formatSize(file.size) }}</span>
          <button mat-icon-button class="file-remove" (click)="removeFile(i)">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <div *ngIf="ticketPickerOpen" class="ticket-picker">
        <input
          type="text"
          class="ticket-picker-search"
          [(ngModel)]="ticketFilter"
          placeholder="Find a ticket..."
        />
        <p *ngIf="ticketLoading" class="ticket-picker-empty">Loading tickets...</p>
        <p *ngIf="!ticketLoading && filteredTickets.length === 0" class="ticket-picker-empty">No tickets to reference.</p>
        <div *ngFor="let ticket of filteredTickets" class="ticket-picker-row">
          <button type="button" class="ticket-picker-insert" (click)="insertTicket(ticket.ticket_ref)">
            <strong>{{ ticket.ticket_ref }}</strong>
            <span>{{ ticket.type }}</span>
          </button>
          <button type="button" class="ticket-picker-open" (click)="openTicket(ticket.ticket_ref)" title="Open ticket">
            <mat-icon>forum</mat-icon>
          </button>
        </div>
      </div>

      <div *ngIf="mentionSuggestions.length > 0" class="mention-suggestions">
        <button
          type="button"
          *ngFor="let option of mentionSuggestions"
          class="mention-suggestion"
          (mousedown)="$event.preventDefault()"
          (click)="insertMention(option)"
        >
          <span class="mention-avatar">&#64;</span>
          <span>{{ option.label }}</span>
          <small>&#64;{{ option.token }}</small>
        </button>
      </div>

      <div *ngIf="detectedCodeLanguage && !codeDetectionDismissed" class="code-detection-chip">
        <mat-icon>code</mat-icon>
        <span>Looks like {{ detectedCodeLanguage }} code</span>
        <button
          type="button"
          class="code-detection-close"
          (click)="dismissCodeDetection()"
          title="Send as normal text"
        >
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="input-wrapper">
        <button mat-icon-button class="attach-btn" (click)="fileInput.click()" title="Attach files">
          <mat-icon>attach_file</mat-icon>
        </button>
        <button
          *ngIf="ticketsEnabled && showTicketPicker"
          mat-icon-button
          class="attach-btn"
          type="button"
          (click)="toggleTicketPicker()"
          title="Reference a ticket"
        >
          <mat-icon>confirmation_number</mat-icon>
        </button>
        <input
          #fileInput
          type="file"
          multiple
          style="display:none"
          (change)="onFilesSelected($event)"
        />
        <textarea
          #messageTextarea
          [ngModel]="messageText"
          (ngModelChange)="onTextChange($event)"
          (input)="autoResize()"
          (paste)="onPaste($event)"
          (click)="updateMentionSuggestions()"
          (keyup)="updateMentionSuggestions()"
          (keydown)="onKeydown($event)"
          placeholder="Type a message..."
          rows="1"
          class="message-textarea"
          [style.height.px]="textareaHeight"
        ></textarea>
        <button
          mat-icon-button
          class="send-btn"
          [disabled]="!canSend"
          (click)="send()"
        >
          <mat-icon>send</mat-icon>
        </button>
      </div>

    </div>
  `, styles: [".message-input-container{padding:8px 12px;border-top:1px solid rgba(255,255,255,.15);background:transparent;position:relative}.input-resize-handle{position:absolute;top:-5px;left:0;right:0;height:10px;display:flex;align-items:center;justify-content:center;cursor:ns-resize;z-index:2}.input-resize-handle span{width:42px;height:3px;border-radius:999px;background:#ffffff38;transition:background .15s,width .15s}.input-resize-handle:hover span{width:56px;background:#ffffff6b}.file-previews{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;max-height:80px;overflow-y:auto}.reply-compose-preview{display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:8px 10px;border-radius:12px;background:#7fb4ff1f;border-left:3px solid rgba(127,180,255,.8);color:#fff}.reply-compose-preview>mat-icon{color:#bfdbfe;font-size:18px;width:18px;height:18px;flex-shrink:0}.compose-preview-text{min-width:0;flex:1}.compose-preview-text span{display:block;font-size:11px;font-weight:700;color:#bfdbfe;margin-bottom:2px}.compose-preview-text p{margin:0;font-size:12px;color:#ffffffc7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.compose-cancel-btn{width:24px;height:24px;border:none;border-radius:999px;background:#ffffff14;color:#fffc;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex-shrink:0}.compose-cancel-btn mat-icon{font-size:16px;width:16px;height:16px}.mention-suggestions{margin-bottom:8px;border-radius:12px;overflow:hidden;background:#071d30;border:1px solid rgba(127,180,255,.22);box-shadow:0 10px 24px #0000003d}.mention-suggestion{width:100%;border:none;background:transparent;color:#fff;display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;text-align:left}.mention-suggestion:hover,.mention-suggestion:focus{background:#7fb4ff24;outline:none}.mention-avatar{width:22px;height:22px;border-radius:999px;background:#7fb4ff38;color:#bfdbfe;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0}.mention-suggestion small{margin-left:auto;color:#ffffff85;font-size:11px}.code-detection-chip{display:inline-flex;align-items:center;gap:7px;margin-bottom:8px;padding:6px 8px;border-radius:999px;background:#7fb4ff24;border:1px solid rgba(127,180,255,.32);color:#bfdbfe;font-size:12px;font-weight:700}.code-detection-chip>mat-icon{font-size:15px;width:15px;height:15px}.code-detection-close{width:20px;height:20px;border:none;border-radius:999px;background:#ffffff14;color:#ffffffd1;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.code-detection-close mat-icon{font-size:14px;width:14px;height:14px}.file-chip{display:flex;align-items:center;gap:4px;background:#ffffff26;border-radius:8px;padding:4px 4px 4px 8px;max-width:200px}.file-icon{font-size:16px;width:16px;height:16px;color:#fffc}.file-name{font-size:12px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100px}.file-size{font-size:10px;color:#ffffff80;flex-shrink:0}.file-remove{width:20px!important;height:20px!important}.file-remove mat-icon{font-size:14px;width:14px;height:14px;color:#fff9}.input-wrapper{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:2px 4px}.attach-btn,.send-btn{flex-shrink:0;width:36px;height:36px;padding:0!important;margin:0;min-width:36px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;line-height:0!important}.attach-btn mat-icon,.send-btn mat-icon{color:#ffffffb3;font-size:20px;width:20px;height:20px;line-height:20px;margin:0;display:flex;align-items:center;justify-content:center}.send-btn mat-icon{color:#ffffffe6}.message-textarea{flex:1;border:none;outline:none;background:transparent;resize:none;font-size:14px;font-family:inherit;line-height:1.5;min-height:24px;max-height:180px;padding:7px 0;color:#fff;overflow-y:hidden;box-sizing:border-box}.message-textarea::placeholder{color:#ffffff80}.ticket-picker{margin:0 0 8px;max-height:220px;overflow:auto;border:1px solid rgba(255,255,255,.15);border-radius:10px;background:#0b1c30}.ticket-picker-search,.ticket-picker-empty{display:block;width:100%;box-sizing:border-box;padding:8px 10px;color:#ffffffb3;font-size:12px}.ticket-picker-search{border:0;border-bottom:1px solid rgba(255,255,255,.12);background:transparent;color:#fff}.ticket-picker-row{display:flex;align-items:center}.ticket-picker-insert,.ticket-picker-open{border:0;background:transparent;color:#e2e8f0;cursor:pointer}.ticket-picker-insert{flex:1;display:flex;flex-direction:column;align-items:flex-start;padding:8px 10px;text-align:left}.ticket-picker-insert span{color:#ffffff8c;font-size:11px}.send-btn:disabled mat-icon{color:#ffffff4d}:host ::ng-deep .attach-btn .mat-mdc-button-touch-target,:host ::ng-deep .send-btn .mat-mdc-button-touch-target{height:36px!important;width:36px!important}:host ::ng-deep .attach-btn .mdc-icon-button__icon,:host ::ng-deep .send-btn .mdc-icon-button__icon{display:flex!important;align-items:center!important;justify-content:center!important;margin:0!important;padding:0!important}\n"] }]
        }], ctorParameters: () => [{ type: TicketLinkService }, { type: MessagingStoreService }], propDecorators: { conversationId: [{
                type: Input
            }], replyTo: [{
                type: Input
            }], enableMentions: [{
                type: Input
            }], mentionOptions: [{
                type: Input
            }], showTicketPicker: [{
                type: Input
            }], messageSent: [{
                type: Output
            }], messageWithFiles: [{
                type: Output
            }], replyCancelled: [{
                type: Output
            }], fileInput: [{
                type: ViewChild,
                args: ['fileInput']
            }], messageTextarea: [{
                type: ViewChild,
                args: ['messageTextarea']
            }] } });

class ChatThreadComponent {
    store;
    api;
    auth;
    fileService;
    cdr;
    sanitizer;
    scrollContainer;
    threadRoot;
    inlineEditTextareas;
    messageInput;
    lightboxOpen = new EventEmitter();
    messages = [];
    visibleContacts = [];
    conversationName = '';
    isGroup = false;
    isProject = false;
    isProjectSubgroup = false;
    projectDbGid;
    projectGid;
    parentConversationId;
    subgroupSubject;
    isRemovedFromGroup = false;
    messageTextScale = 1;
    codeTextScale = 1;
    loading = false;
    myContactId = null;
    replyToMessage = null;
    editingMessage = null;
    editingDraft = '';
    mentionOptions = [];
    conversationId = null;
    sub;
    shouldScrollToBottom = true;
    uploading = false;
    hoveredMessageId = null;
    messageContextMenu = null;
    quickEmojis = ['❤️', '👍', '😂', '😮', '😢', '🔥'];
    threadDragOver = false;
    threadDragDepth = 0;
    boundResetThreadDrag = this.resetThreadDrag.bind(this);
    /** Tracks which file IDs are currently being fetched to avoid duplicate requests */
    mediaLoading = new Set();
    /** Tracks file IDs where retrieval failed so UI doesn't spin forever. */
    mediaFailed = new Set();
    mediaQueue = [];
    activeMediaRequests = 0;
    maxMediaRequests = 2;
    lastMentionConversationId = null;
    lastGroupMembershipVersion = -1;
    messageParts(text) {
        const source = text || '';
        const parts = [];
        let last = 0;
        for (const match of source.matchAll(/\b[A-Z]{2,6}-\d{3,6}\b/g)) {
            const index = match.index ?? 0;
            if (index > last)
                parts.push({ text: source.slice(last, index), ticket: false });
            parts.push({ text: match[0], ticket: true });
            last = index + match[0].length;
        }
        if (last < source.length)
            parts.push({ text: source.slice(last), ticket: false });
        if (!parts.length)
            parts.push({ text: source, ticket: false });
        return parts;
    }
    openTicketRef(ticketRef, event) {
        event.stopPropagation();
        this.store.openTicket(ticketRef);
    }
    constructor(store, api, auth, fileService, cdr, sanitizer) {
        this.store = store;
        this.api = api;
        this.auth = auth;
        this.fileService = fileService;
        this.cdr = cdr;
        this.sanitizer = sanitizer;
    }
    ngOnInit() {
        this.myContactId = this.auth.contactId;
        document.addEventListener('drop', this.boundResetThreadDrag, true);
        document.addEventListener('dragend', this.boundResetThreadDrag, true);
        this.sub = combineLatest([
            this.store.activeConversationId,
            this.store.messagesMap,
            this.store.openChats,
            this.store.visibleContacts,
            this.store.loadingMessages,
            this.store.removedGroupIds,
            this.store.messageTextScale,
            this.store.codeTextScale,
            this.store.groupMembershipVersion,
        ]).subscribe(([convId, msgMap, chats, contacts, loading, removedGroupIds, messageTextScale, codeTextScale, groupMembershipVersion]) => {
            this.loading = loading;
            this.visibleContacts = contacts || [];
            this.messageTextScale = messageTextScale;
            this.codeTextScale = codeTextScale;
            if (this.isGroup && this.conversationId && this.mentionOptions.length === 0) {
                this.refreshMentionOptions();
            }
            if (this.isGroup &&
                this.conversationId &&
                groupMembershipVersion !== this.lastGroupMembershipVersion) {
                this.lastGroupMembershipVersion = groupMembershipVersion;
                this.refreshMentionOptions(true);
            }
            if (convId && convId !== this.conversationId) {
                this.conversationId = convId;
                this.resetMediaQueue();
                this.clearReply();
                this.clearEdit();
                this.shouldScrollToBottom = true;
                const chat = chats.find((c) => c.conversationId === convId);
                this.conversationName = chat?.name || 'Chat';
                this.isGroup = chat?.isGroup || false;
                this.isProject = chat?.isProject || false;
                this.isProjectSubgroup = chat?.isProjectSubgroup || false;
                this.projectDbGid = chat?.dbGid;
                this.projectGid = chat?.projectGid;
                this.parentConversationId = chat?.parentConversationId;
                this.subgroupSubject = chat?.subgroupSubject;
                this.refreshMentionOptions(true);
            }
            if (this.conversationId) {
                const prevLen = this.messages.length;
                this.messages = msgMap.get(this.conversationId) || [];
                if (this.messages.length > prevLen) {
                    this.shouldScrollToBottom = true;
                }
                // Pre-warm media cache for any image/file messages visible
                this.prewarmMedia(this.messages);
            }
            this.isRemovedFromGroup = !!this.conversationId && removedGroupIds.has(String(this.conversationId));
        });
    }
    ngAfterViewChecked() {
        if (this.shouldScrollToBottom) {
            this.scrollToBottom();
            this.shouldScrollToBottom = false;
        }
    }
    ngOnDestroy() {
        this.sub?.unsubscribe();
        document.removeEventListener('drop', this.boundResetThreadDrag, true);
        document.removeEventListener('dragend', this.boundResetThreadDrag, true);
    }
    goBack() {
        this.store.setView('inbox');
    }
    onClearConversation() {
        if (this.conversationId) {
            this.store.clearConversation(this.conversationId);
        }
    }
    onDeleteConversation() {
        if (this.conversationId) {
            this.store.deleteConversation(this.conversationId);
        }
    }
    onGroupSettings() {
        if (this.isRemovedFromGroup)
            return;
        if (this.conversationId) {
            this.store.openGroupSettings(this.conversationId, this.conversationName, this.isProject, this.isProjectSubgroup, this.projectDbGid, this.projectGid, this.parentConversationId, this.subgroupSubject);
        }
    }
    startReply(message, event) {
        event?.stopPropagation();
        if (this.isDeletedMessage(message) || this.isSystemMessage(message))
            return;
        this.clearEdit();
        this.replyToMessage = message;
        this.messageInput?.focus();
    }
    openMessageContextMenu(message, event) {
        event.preventDefault();
        event.stopPropagation();
        if (this.isDeletedMessage(message) || this.isSystemMessage(message))
            return;
        const hasActions = this.canReplyMessage(message) ||
            this.canEditMessage(message) ||
            this.canDeleteMessage(message);
        if (!hasActions)
            return;
        this.messageContextMenu = {
            message,
            ...this.getContextMenuPosition(event),
            confirmDelete: false,
        };
    }
    getContextMenuPosition(event) {
        const rect = this.threadRoot?.nativeElement?.getBoundingClientRect();
        if (!rect) {
            return {
                x: Math.min(event.clientX, window.innerWidth - 220),
                y: Math.min(event.clientY, window.innerHeight - 160),
            };
        }
        const menuWidth = 210;
        const menuHeight = 170;
        const padding = 8;
        const rawX = event.clientX - rect.left;
        const rawY = event.clientY - rect.top;
        return {
            x: Math.max(padding, Math.min(rawX, rect.width - menuWidth - padding)),
            y: Math.max(padding, Math.min(rawY, rect.height - menuHeight - padding)),
        };
    }
    closeMessageContextMenu() {
        this.messageContextMenu = null;
    }
    replyFromContextMenu() {
        const message = this.messageContextMenu?.message;
        if (!message || !this.canReplyMessage(message))
            return;
        this.startReply(message);
        this.closeMessageContextMenu();
    }
    editFromContextMenu() {
        const message = this.messageContextMenu?.message;
        if (!message || !this.canEditMessage(message))
            return;
        this.closeMessageContextMenu();
        this.startEditMessage(message);
    }
    requestDeleteFromContextMenu() {
        if (!this.messageContextMenu || !this.canDeleteMessage(this.messageContextMenu.message))
            return;
        this.messageContextMenu = { ...this.messageContextMenu, confirmDelete: true };
    }
    confirmDeleteFromContextMenu() {
        const message = this.messageContextMenu?.message;
        if (!message || !this.canDeleteMessage(message))
            return;
        this.closeMessageContextMenu();
        this.store.deleteMessage(message.message_id);
    }
    clearReply() {
        this.replyToMessage = null;
    }
    clearEdit() {
        this.editingMessage = null;
        this.editingDraft = '';
    }
    getReplyPreview(message) {
        const reply = message.reply_to;
        if (!reply)
            return null;
        return {
            senderName: reply.sender_name || 'Message',
            content: this.truncateReplyText(reply.content || 'Attachment'),
        };
    }
    getComposeReplyPreview(message) {
        return {
            senderName: this.getSenderName(message),
            content: this.truncateReplyText(this.getMessageBody(message) || this.getAttachmentName(message)),
        };
    }
    getMessageBody(message) {
        if (this.isDeletedMessage(message))
            return '[This message was deleted]';
        return String(message.content || '');
    }
    isDeletedMessage(message) {
        return Boolean(message.is_deleted || message.deleted_at || message.content === '[deleted]');
    }
    truncateReplyText(value) {
        const text = String(value || '').replace(/\s+/g, ' ').trim();
        return text.length > 120 ? `${text.slice(0, 117)}...` : text || 'Attachment';
    }
    refreshMentionOptions(force = false) {
        if (!this.isGroup || !this.conversationId) {
            this.mentionOptions = [];
            this.lastMentionConversationId = null;
            return;
        }
        const convId = this.conversationId;
        if (!force && this.lastMentionConversationId === convId && this.mentionOptions.length > 0)
            return;
        this.lastMentionConversationId = convId;
        this.api.getConversationParticipants(convId).subscribe({
            next: (members) => {
                const options = members
                    .filter((member) => String(member.contact_id) !== String(this.auth.contactId || ''))
                    .map((member) => this.participantToMentionOption(member))
                    .filter((option) => !!option);
                this.mentionOptions = options.length ? options : this.contactsToMentionOptions();
                this.cdr.markForCheck();
            },
            error: () => {
                this.mentionOptions = this.contactsToMentionOptions();
                this.cdr.markForCheck();
            },
        });
    }
    participantToMentionOption(member) {
        const token = this.toMentionToken(member.username || member.email || String(member.contact_id));
        if (!token)
            return null;
        return {
            contactId: String(member.contact_id),
            label: member.username || member.email || `Contact ${member.contact_id}`,
            token,
        };
    }
    contactsToMentionOptions() {
        return this.visibleContacts
            .filter((contact) => String(contact.contact_id) !== String(this.auth.contactId || ''))
            .map((contact) => {
            const label = getContactDisplayName(contact);
            return {
                contactId: String(contact.contact_id),
                label,
                token: this.toMentionToken(contact.username || contact.email?.split('@')[0] || label),
            };
        })
            .filter((option) => !!option.token);
    }
    toMentionToken(value) {
        return String(value || '')
            .trim()
            .replace(/^@/, '')
            .replace(/@.*$/, '')
            .replace(/[^a-zA-Z0-9._-]/g, '')
            .slice(0, 32);
    }
    getMentionIdsFromContent(content) {
        if (!this.isGroup || !content || !this.mentionOptions.length)
            return [];
        const mentionedTokens = new Set(Array.from(content.matchAll(/(^|[^a-zA-Z0-9._-])@([a-zA-Z0-9._-]+)/g))
            .map((match) => match[2].toLowerCase()));
        return this.mentionOptions
            .filter((option) => mentionedTokens.has(option.token.toLowerCase()))
            .map((option) => option.contactId);
    }
    onSendMessage(payload) {
        if (this.isRemovedFromGroup)
            return;
        const content = payload.text;
        const mentions = this.getMentionIdsFromContent(content);
        this.store.sendMessage(this.conversationId, content, 'TEXT', {
            replyTo: this.replyToMessage,
            mentions,
            forcePlainText: payload.forcePlainText,
        });
        this.clearReply();
        this.shouldScrollToBottom = true;
    }
    onSendWithFiles(payload) {
        if (this.isRemovedFromGroup)
            return;
        if (!this.conversationId || !this.auth.contactId)
            return;
        this.uploading = true;
        // Step 1: Upload all files and obtain real file_ids from the server.
        // Temp IDs are NEVER sent to any API — we wait for real IDs here.
        this.fileService.uploadFiles(payload.files).subscribe({
            next: (responses) => {
                const fileIds = responses.map((r) => r.file_id);
                const filenames = responses.map((r) => r.filename);
                const mimeTypes = responses.map((r, idx) => r.mime_type || payload.files[idx]?.type || '');
                // Guard: ensure all IDs are real (not temp)
                const hasTemp = fileIds.some(id => id?.startsWith('temp-'));
                if (hasTemp) {
                    this.uploading = false;
                    return;
                }
                // Step 2: Pre-warm image cache so the optimistic bubble renders immediately.
                this.fileService.prewarmCache(fileIds);
                // Step 3: Send the message with the real file_ids.
                const messageText = payload.text || filenames.join(', ');
                const outgoingText = this.store.prepareOutgoingMessageContent(messageText, this.replyToMessage, payload.forcePlainText);
                const replyTo = this.replyToMessage ? {
                    message_id: String(this.replyToMessage.message_id || ''),
                    sender_name: this.getSenderName(this.replyToMessage),
                    content: this.truncateReplyText(this.getMessageBody(this.replyToMessage) || this.getAttachmentName(this.replyToMessage)),
                } : undefined;
                const mentions = this.getMentionIdsFromContent(messageText);
                this.fileService
                    .sendMessageWithAttachments(this.conversationId, this.auth.contactId, outgoingText, fileIds, filenames, mimeTypes)
                    .subscribe({
                    next: (res) => {
                        this.uploading = false;
                        this.shouldScrollToBottom = true;
                        // Add optimistic message so the image appears instantly —
                        // the WebSocket event may arrive a moment later and dedup it.
                        const firstId = fileIds[0] || '';
                        const isImg = (mimeTypes[0] || '').startsWith('image/') ||
                            /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(filenames[0] || '');
                        const optimistic = {
                            message_id: res?.message_id ? String(res.message_id) : 'temp-' + Date.now(),
                            conversation_id: this.conversationId,
                            sender_id: this.auth.contactId,
                            sender_name: 'You',
                            message_type: isImg ? 'IMAGE' : 'FILE',
                            content: messageText,
                            reply_to: replyTo,
                            mentions,
                            render_as_plain_text: payload.forcePlainText,
                            media_url: firstId,
                            created_at: new Date().toISOString(),
                            is_read: false,
                            attachments: fileIds.map((id, idx) => ({
                                file_id: id,
                                filename: filenames[idx] || filenames[0] || `Attachment ${idx + 1}`,
                                mime_type: mimeTypes[idx] || undefined,
                                size_bytes: payload.files[idx]?.size,
                                url: responses[idx]?.url,
                            })),
                        };
                        this.store.appendOptimisticMessage(optimistic);
                        this.clearReply();
                        this.cdr.markForCheck();
                    },
                    error: () => {
                        this.uploading = false;
                    },
                });
            },
            error: () => {
                this.uploading = false;
            },
        });
    }
    loadOlder() {
        if (this.conversationId && this.messages.length > 0) {
            this.store.loadMessages(this.conversationId, this.messages[0].message_id);
        }
    }
    onScroll() { }
    onThreadDragEnter(event) {
        if (this.isRemovedFromGroup)
            return;
        if (!this.dragHasFiles(event))
            return;
        event.preventDefault();
        event.stopPropagation();
        this.threadDragDepth++;
        this.threadDragOver = true;
    }
    onThreadDragOver(event) {
        if (this.isRemovedFromGroup)
            return;
        if (!this.dragHasFiles(event))
            return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'copy';
        }
        this.threadDragOver = true;
    }
    onThreadDragLeave(event) {
        if (!this.dragHasFiles(event))
            return;
        event.preventDefault();
        event.stopPropagation();
        this.threadDragDepth = Math.max(0, this.threadDragDepth - 1);
        this.threadDragOver = this.threadDragDepth > 0;
    }
    onThreadDrop(event) {
        if (this.isRemovedFromGroup)
            return;
        if (!this.dragHasFiles(event))
            return;
        event.preventDefault();
        event.stopPropagation();
        this.resetThreadDrag();
        const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
        this.messageInput?.addFiles(files);
    }
    resetThreadDrag() {
        this.threadDragDepth = 0;
        this.threadDragOver = false;
    }
    exitRemovedGroup() {
        if (this.conversationId) {
            this.store.exitRemovedGroup(this.conversationId);
        }
    }
    dragHasFiles(event) {
        const types = event.dataTransfer?.types;
        if (!types)
            return false;
        return Array.from(types).includes('Files');
    }
    shouldShowDateSeparator(index) {
        if (index === 0)
            return true;
        const curr = new Date(this.messages[index].created_at).toDateString();
        const prev = new Date(this.messages[index - 1].created_at).toDateString();
        return curr !== prev;
    }
    shouldShowSender(index) {
        if (index === 0)
            return true;
        return this.messages[index].sender_id !== this.messages[index - 1].sender_id;
    }
    isOwnMessage(msg) {
        const currentContactId = this.auth.contactId || this.myContactId;
        if (currentContactId && String(msg.sender_id) === String(currentContactId))
            return true;
        if (String(msg.sender_name || '').trim().toLowerCase() === 'you')
            return true;
        const current = this.auth.currentContact;
        const senderUsername = String(msg.sender_username || '').trim().toLowerCase();
        const currentUsername = String(current?.username || '').trim().toLowerCase();
        if (senderUsername && currentUsername && senderUsername === currentUsername)
            return true;
        const senderName = getMessageSenderName(msg).trim().toLowerCase();
        const currentName = current ? getContactDisplayName(current).trim().toLowerCase() : '';
        return !!senderName && !!currentName && senderName === currentName;
    }
    canEditMessage(msg) {
        return (this.isOwnMessage(msg) &&
            !this.isDeletedMessage(msg) &&
            String(msg.message_type || '').toUpperCase() === 'TEXT' &&
            !String(msg.message_id || '').startsWith('temp-'));
    }
    canDeleteMessage(msg) {
        return (this.isOwnMessage(msg) &&
            !this.isDeletedMessage(msg));
    }
    canManageMessage(msg) {
        return this.canEditMessage(msg) || this.canDeleteMessage(msg);
    }
    canReplyMessage(msg) {
        return !this.isDeletedMessage(msg) && !this.isSystemMessage(msg);
    }
    isEditingMessage(msg) {
        return !!this.editingMessage && String(this.editingMessage.message_id) === String(msg.message_id);
    }
    onInlineEditInput(event) {
        this.editingDraft = event.target.value;
    }
    onInlineEditKeydown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.clearEdit();
            return;
        }
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            this.saveInlineEdit(event);
        }
    }
    canSaveInlineEdit() {
        const message = this.editingMessage;
        if (!message || !this.canEditMessage(message))
            return false;
        const next = this.editingDraft.trim();
        return !!next && next !== this.getMessageBody(message).trim();
    }
    saveInlineEdit(event) {
        event?.stopPropagation();
        const message = this.editingMessage;
        if (!message || !this.canSaveInlineEdit())
            return;
        this.store.editMessage(message.message_id, this.editingDraft.trim());
        this.clearEdit();
    }
    cancelInlineEdit(event) {
        event?.stopPropagation();
        this.clearEdit();
    }
    startEditMessage(msg) {
        if (!this.canEditMessage(msg))
            return;
        this.clearReply();
        this.editingMessage = msg;
        this.editingDraft = this.getMessageBody(msg);
        setTimeout(() => {
            const textarea = this.inlineEditTextareas?.first?.nativeElement;
            textarea?.focus();
            textarea?.select();
        });
    }
    isSystemMessage(msg) {
        const content = String(msg.content || '').trim();
        return msg.message_type === 'SYSTEM' ||
            /^.+ added .+ to the group$/.test(content) ||
            /^.+ removed .+ from the group$/.test(content);
    }
    isPreformattedText(msg) {
        return this.isPreformattedContent(this.getMessageBody(msg));
    }
    isPreformattedContent(content) {
        return content.includes('\t') || content.includes('\n') || / {2,}/.test(content);
    }
    getMessageCaption(msg) {
        const content = this.getMessageBody(msg).trim();
        if (!content)
            return '';
        const attachmentNames = this.getRenderableAttachments(msg)
            .map((attachment) => String(attachment.filename || '').trim())
            .filter(Boolean);
        if (!attachmentNames.length)
            return content;
        const namesText = attachmentNames.join(', ');
        if (content === namesText || attachmentNames.includes(content))
            return '';
        return content;
    }
    isCodeText(msg) {
        return this.isCodeContent(this.getMessageBody(msg), msg);
    }
    isCodeContent(value, msg) {
        const content = value.trim();
        if (msg?.render_as_plain_text)
            return false;
        if (!content || (msg ? this.isTableText(msg) : this.isTableContent(content)))
            return false;
        if (this.looksLikeMarkdown(content) && !this.isSingleFencedCodeBlock(content))
            return false;
        if (/^```[\s\S]*```$/.test(content))
            return true;
        return this.detectCodeLanguage(content) !== null;
    }
    isMarkdownText(msg) {
        return this.isMarkdownContent(this.getMessageBody(msg), msg);
    }
    isMarkdownContent(value, msg) {
        const content = value.trim();
        if (!content || (msg ? this.isTableText(msg) : this.isTableContent(content)) || this.isSingleFencedCodeBlock(content))
            return false;
        return this.looksLikeMarkdown(content);
    }
    getCodeLanguage(msg) {
        return this.getCodeLanguageContent(this.getMessageBody(msg));
    }
    getCodeLanguageContent(content) {
        const parsed = this.parseCodeBlock(content);
        return parsed.language || this.detectCodeLanguage(parsed.code) || 'code';
    }
    getHighlightedCode(msg) {
        return this.getHighlightedCodeContent(this.getMessageBody(msg));
    }
    getHighlightedCodeContent(content) {
        const parsed = this.parseCodeBlock(content);
        const language = parsed.language || this.detectCodeLanguage(parsed.code) || 'code';
        const escaped = this.escapeHtml(parsed.code);
        const highlighted = this.highlightCode(escaped, language);
        return this.sanitizer.bypassSecurityTrustHtml(highlighted);
    }
    getMarkdownHtml(msg) {
        return this.getMarkdownHtmlContent(this.getMessageBody(msg));
    }
    getMarkdownHtmlContent(content) {
        return this.sanitizer.bypassSecurityTrustHtml(this.renderMarkdown(content));
    }
    copyCode(msg, event) {
        event.stopPropagation();
        const content = this.getMessageBody(msg);
        const parsed = this.parseCodeBlock(content);
        this.copyText(parsed.code || content);
    }
    copyMessageText(msg, event) {
        event.stopPropagation();
        this.copyText(this.getMessageBody(msg));
    }
    copyTextValue(text, event) {
        event.stopPropagation();
        this.copyText(text);
    }
    parseCodeBlock(content) {
        const trimmed = content.trim();
        const match = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*\n?([\s\S]*?)```$/);
        if (!match)
            return { language: '', code: content };
        return { language: (match[1] || '').toLowerCase(), code: match[2] || '' };
    }
    isSingleFencedCodeBlock(content) {
        return /^```[a-zA-Z0-9_+-]*\s*\n?[\s\S]*?```$/.test(content.trim());
    }
    looksLikeMarkdown(content) {
        return /(^#{1,6}\s)|(^[-*]\s)|(^\d+\.\s)|(^>\s)|(\*\*[^*]+\*\*)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(^---$)|(^-\s\[[ x]\]\s)|(^```[a-zA-Z0-9_+-]*\s*$)/m.test(content);
    }
    detectCodeLanguage(code) {
        const trimmed = code.trim();
        if (!trimmed.includes('\n') && trimmed.length < 40)
            return null;
        if (/^\s*(select|with|insert|update|delete|create|alter|drop)\b/i.test(trimmed))
            return 'sql';
        const jsDeclaration = /\b(function|const|let|var)\s+[A-Za-z_$][\w$]*\s*(=|=>|\(|:)/.test(trimmed);
        const jsSyntax = /(=>|console\.log|import\s+.*from|export\s+|[{};])/.test(trimmed);
        if (jsDeclaration || jsSyntax)
            return 'javascript';
        if (/\b(def|import|from|print|class)\b/.test(trimmed) && /:\s*$|^\s{4}/m.test(trimmed))
            return 'python';
        if (/<\/?[a-z][\s\S]*>/i.test(trimmed))
            return 'html';
        if (/[{};]/.test(trimmed) && /[:=]/.test(trimmed))
            return 'code';
        return null;
    }
    highlightCode(escapedCode, language) {
        const protectedTokens = [];
        const protect = (value, regex, className) => value.replace(regex, (match) => {
            const token = `__CODE_TOKEN_${protectedTokens.length}__`;
            protectedTokens.push(`<span class="${className}">${match}</span>`);
            return token;
        });
        let highlighted = escapedCode;
        if (language === 'sql') {
            highlighted = protect(highlighted, /(--.*)$/gm, 'code-token-comment');
            highlighted = protect(highlighted, /(&quot;.*?&quot;|&#39;.*?&#39;|`.*?`)/g, 'code-token-string');
            highlighted = highlighted.replace(/\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP BY|ORDER BY|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|DROP|AND|OR|NULL|IS|NOT|AS|LIMIT)\b/gi, '<span class="code-token-keyword">$1</span>');
            highlighted = highlighted.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="code-token-number">$1</span>');
            return this.restoreCodeTokens(highlighted, protectedTokens);
        }
        highlighted = protect(highlighted, /(\/\/.*|#.*)$/gm, 'code-token-comment');
        highlighted = protect(highlighted, /(&quot;.*?&quot;|&#39;.*?&#39;|`.*?`)/g, 'code-token-string');
        highlighted = highlighted.replace(/\b(function|const|let|var|return|if|else|for|while|class|import|from|export|async|await|def|print|try|catch|new|true|false|null|None)\b/g, '<span class="code-token-keyword">$1</span>');
        highlighted = highlighted.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="code-token-number">$1</span>');
        highlighted = highlighted.replace(/\b([a-zA-Z_$][\w$]*)(?=\()/g, '<span class="code-token-function">$1</span>');
        return this.restoreCodeTokens(highlighted, protectedTokens);
    }
    restoreCodeTokens(value, protectedTokens) {
        return protectedTokens.reduce((html, token, index) => html.replace(new RegExp(`__CODE_TOKEN_${index}__`, 'g'), token), value);
    }
    renderMarkdown(raw) {
        const codeBlocks = [];
        const withoutCode = raw.replace(/```([a-zA-Z0-9_+-]*)\s*\n?([\s\S]*?)```/g, (_match, lang, code) => {
            const language = String(lang || 'code').toLowerCase();
            const token = `__MD_CODE_${codeBlocks.length}__`;
            codeBlocks.push(`<pre><code data-language="${this.escapeHtml(language)}">${this.escapeHtml(String(code || ''))}</code></pre>`);
            return token;
        });
        const lines = withoutCode.split(/\r?\n/);
        const html = [];
        let listType = null;
        const closeList = () => {
            if (listType) {
                html.push(`</${listType}>`);
                listType = null;
            }
        };
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) {
                closeList();
                continue;
            }
            const tokenMatch = trimmed.match(/^__MD_CODE_(\d+)__$/);
            if (tokenMatch) {
                closeList();
                html.push(codeBlocks[Number(tokenMatch[1])] || '');
                continue;
            }
            const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
            if (heading) {
                closeList();
                html.push(`<h${heading[1].length}>${this.renderMarkdownInline(heading[2])}</h${heading[1].length}>`);
                continue;
            }
            if (/^---+$/.test(trimmed)) {
                closeList();
                html.push('<hr>');
                continue;
            }
            const unordered = trimmed.match(/^[-*]\s+(?:\[[ x]\]\s+)?(.+)$/i);
            if (unordered) {
                if (listType !== 'ul') {
                    closeList();
                    html.push('<ul>');
                    listType = 'ul';
                }
                html.push(`<li>${this.renderMarkdownInline(unordered[1])}</li>`);
                continue;
            }
            const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
            if (ordered) {
                if (listType !== 'ol') {
                    closeList();
                    html.push('<ol>');
                    listType = 'ol';
                }
                html.push(`<li>${this.renderMarkdownInline(ordered[1])}</li>`);
                continue;
            }
            const quote = trimmed.match(/^>\s+(.+)$/);
            if (quote) {
                closeList();
                html.push(`<blockquote>${this.renderMarkdownInline(quote[1])}</blockquote>`);
                continue;
            }
            closeList();
            html.push(`<p>${this.renderMarkdownInline(trimmed)}</p>`);
        }
        closeList();
        return html.join('');
    }
    renderMarkdownInline(value) {
        let html = this.escapeHtml(value);
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
        return html;
    }
    copyText(text) {
        if (!text)
            return;
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).then(() => this.store.showToast('Copied to clipboard', 'success', 1600), () => this.fallbackCopyText(text));
            return;
        }
        this.fallbackCopyText(text);
    }
    fallbackCopyText(text) {
        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.left = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this.store.showToast('Copied to clipboard', 'success', 1600);
        }
        catch {
            this.store.showToast('Could not copy', 'error', 2200);
        }
    }
    escapeHtml(value) {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
    isTableText(msg) {
        const rows = this.getTableRows(msg);
        return rows.length >= 2 && rows.some((row) => row.length >= 2);
    }
    isTableContent(content) {
        const rows = this.getTableRowsFromContent(content);
        return rows.length >= 2 && rows.some((row) => row.length >= 2);
    }
    getTableRows(msg) {
        return this.getTableRowsFromContent(this.getMessageBody(msg));
    }
    getTableRowsFromContent(value) {
        const content = value.trim();
        if (!content.includes('\t'))
            return [];
        const rows = content
            .split(/\r?\n/)
            .map((line) => line.split('\t').map((cell) => cell.trim()))
            .filter((row) => row.some((cell) => cell.length > 0));
        const maxColumns = Math.max(0, ...rows.map((row) => row.length));
        if (maxColumns < 2)
            return [];
        return rows.map((row) => [
            ...row,
            ...Array.from({ length: maxColumns - row.length }, () => ''),
        ]);
    }
    isMessageRead(msg) {
        const value = msg.is_read;
        return value === true || value === 'true' || value === 'True' || value === '1';
    }
    getReadTooltip(msg) {
        if (!this.isGroup)
            return 'Read';
        const names = this.getReadByNames(msg);
        if (names.length > 0) {
            return `Read by ${names.join(', ')}`;
        }
        return 'Read';
    }
    getReadByNames(msg) {
        const anyMsg = msg;
        const rawNames = [
            ...this.toReadArray(anyMsg.read_by_names),
            ...this.toReadArray(anyMsg.readByNames),
            ...this.toReadArray(anyMsg.reader_names),
            ...this.toReadArray(anyMsg.readers),
            ...this.toReadArray(anyMsg.read_by),
            ...this.toReadArray(anyMsg.readBy),
        ];
        const names = rawNames
            .map((entry) => this.readEntryToName(entry))
            .filter((name) => !!name && name !== 'You');
        return Array.from(new Set(names));
    }
    toReadArray(value) {
        if (!value)
            return [];
        if (Array.isArray(value))
            return value;
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed)
                return [];
            try {
                const parsed = JSON.parse(trimmed);
                return Array.isArray(parsed) ? parsed : [parsed];
            }
            catch {
                return trimmed.includes(',') ? trimmed.split(',').map((v) => v.trim()) : [trimmed];
            }
        }
        return [value];
    }
    readEntryToName(entry) {
        if (entry == null)
            return null;
        if (typeof entry === 'string' || typeof entry === 'number') {
            const idOrName = String(entry).trim();
            const contact = this.visibleContacts.find((c) => String(c.contact_id) === idOrName);
            return contact ? getContactDisplayName(contact) : idOrName;
        }
        if (typeof entry === 'object') {
            const obj = entry;
            const explicit = obj.username || obj.name || obj.display_name || obj.displayName || obj.email;
            if (explicit)
                return String(explicit);
            if (obj.contact_id || obj.contactId) {
                return this.readEntryToName(obj.contact_id || obj.contactId);
            }
        }
        return null;
    }
    getSenderName(msg) {
        const fromMessage = getMessageSenderName(msg);
        if (fromMessage && fromMessage !== 'Unknown') {
            return fromMessage;
        }
        const fromContacts = this.visibleContacts.find((c) => String(c.contact_id) === String(msg.sender_id));
        if (fromContacts) {
            return getContactDisplayName(fromContacts);
        }
        if (this.isOwnMessage(msg)) {
            return 'You';
        }
        return `User ${msg.sender_id}`;
    }
    formatTime(dateStr) {
        if (!dateStr)
            return '';
        const d = new Date(dateStr);
        return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    }
    formatDate(dateStr) {
        const d = new Date(dateStr);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        if (d.toDateString() === today.toDateString())
            return 'Today';
        if (d.toDateString() === yesterday.toDateString())
            return 'Yesterday';
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    scrollToBottom() {
        try {
            const el = this.scrollContainer?.nativeElement;
            if (el) {
                el.scrollTop = el.scrollHeight;
            }
        }
        catch { /* ignore */ }
    }
    // ── Media helpers ────────────────────────────────────────────────────────
    getFilenameLike(msg, attachment) {
        const anyMsg = msg;
        return String(attachment?.filename ||
            this.getPrimaryAttachment(msg)?.filename ||
            anyMsg?.filename ||
            anyMsg?.file_name ||
            msg.content ||
            '').toLowerCase();
    }
    getRenderableAttachments(msg) {
        const attachments = this.getAllAttachments(msg);
        if (attachments.length > 0)
            return attachments;
        const primary = this.getPrimaryAttachment(msg);
        return primary ? [primary] : [];
    }
    trackByAttachment(index, attachment) {
        return attachment.file_id || attachment.url || `${attachment.filename}-${index}`;
    }
    getAllAttachments(msg) {
        const anyMsg = msg;
        const attachments = [];
        const add = (attachment) => {
            const raw = attachment;
            const fileId = String(typeof attachment === 'string' ? attachment :
                raw?.file_id ??
                    raw?.fileId ??
                    raw?.id ??
                    raw?.attachment_id ??
                    raw?.storage_file_id ??
                    '').trim();
            if (fileId.startsWith('{') || fileId.startsWith('[')) {
                const ids = this.toArray(fileId);
                const filenames = this.toArray(raw?.filenames ?? raw?.filename ?? raw?.file_name);
                const mimeTypes = this.toArray(raw?.mime_types ?? raw?.mimeTypes ?? raw?.mime_type);
                ids.forEach((id, idx) => {
                    add({
                        file_id: id,
                        filename: filenames[idx] || filenames[0] || raw?.filename || raw?.file_name || `Attachment ${idx + 1}`,
                        mime_type: mimeTypes[idx] || raw?.mime_type || raw?.mimeType,
                    });
                });
                return;
            }
            const url = String(raw?.url ?? raw?.file_url ?? raw?.download_url ?? '').trim();
            if (!fileId && !url)
                return;
            if (fileId && attachments.some((a) => a.file_id === fileId))
                return;
            if (!fileId && url && attachments.some((a) => a.url === url))
                return;
            attachments.push({
                file_id: fileId,
                filename: String(raw?.filename ??
                    raw?.file_name ??
                    raw?.name ??
                    (msg.message_type === 'IMAGE' ? 'Image' : 'File')),
                mime_type: raw?.mime_type ?? raw?.mimeType ?? (msg.message_type === 'IMAGE' ? 'image/*' : undefined),
                size_bytes: raw?.size_bytes ?? raw?.sizeBytes,
                url: url || undefined,
            });
        };
        if (Array.isArray(msg.attachments)) {
            msg.attachments.forEach(add);
        }
        const mediaValue = String(msg.media_url || '').trim();
        if (mediaValue.startsWith('{') || mediaValue.startsWith('[')) {
            try {
                const parsed = JSON.parse(mediaValue);
                const mediaAttachments = Array.isArray(parsed) ? parsed : parsed?.attachments;
                if (Array.isArray(mediaAttachments)) {
                    mediaAttachments.forEach(add);
                }
                if (!Array.isArray(parsed)) {
                    const ids = this.toArray(parsed?.ids ?? parsed?.file_ids ?? parsed?.attachment_ids);
                    const filenames = this.toArray(parsed?.filenames);
                    const mimeTypes = this.toArray(parsed?.mime_types ?? parsed?.mimeTypes);
                    ids.forEach((id, idx) => {
                        add({
                            file_id: id,
                            filename: filenames[idx] || filenames[0] || (msg.message_type === 'IMAGE' ? `Image ${idx + 1}` : `Attachment ${idx + 1}`),
                            mime_type: mimeTypes[idx] || (msg.message_type === 'IMAGE' ? 'image/*' : undefined),
                        });
                    });
                }
            }
            catch {
                // Non-JSON media_url values are handled by getPrimaryAttachment().
            }
        }
        const ids = this.toArray(anyMsg?.attachment_ids ?? anyMsg?.file_ids);
        const filenames = this.toArray(anyMsg?.filenames);
        const mimeTypes = this.toArray(anyMsg?.mime_types ?? anyMsg?.mimeTypes);
        ids.forEach((id, idx) => {
            add({
                file_id: id,
                filename: filenames[idx] || filenames[0] || (msg.message_type === 'IMAGE' ? `Image ${idx + 1}` : `Attachment ${idx + 1}`),
                mime_type: mimeTypes[idx] || anyMsg?.mime_type || anyMsg?.attachment_mime_type || (msg.message_type === 'IMAGE' ? 'image/*' : undefined),
            });
        });
        return attachments;
    }
    toArray(value) {
        if (Array.isArray(value)) {
            return value
                .map((x) => (typeof x === 'string' ? x : x?.file_id ?? x?.id ?? ''))
                .map((x) => String(x).trim())
                .filter(Boolean);
        }
        if (typeof value === 'string' && value.trim()) {
            const trimmed = value.trim();
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed))
                        return this.toArray(parsed);
                    return this.toArray(parsed?.ids ?? parsed?.file_ids ?? parsed?.attachment_ids ?? parsed?.attachments);
                }
                catch {
                    return [];
                }
            }
            return value
                .split(/[,\s]+/)
                .map((x) => x.trim())
                .filter(Boolean);
        }
        return [];
    }
    /** Returns the primary attachment for a message, if any. */
    getPrimaryAttachment(msg) {
        const attachments = this.getAllAttachments(msg);
        if (attachments.length > 0)
            return attachments[0];
        // Some API responses provide file metadata in alternate fields.
        const anyMsg = msg;
        const mu = String(msg.media_url || '').trim();
        const mediaIsDirectUrl = mu.startsWith('http://') || mu.startsWith('https://') || mu.startsWith('data:');
        const mediaIsStructured = mu.startsWith('{') || mu.startsWith('[');
        const fileId = anyMsg?.file_id ||
            anyMsg?.attachment_id ||
            anyMsg?.attachment_ids?.[0] ||
            (!mediaIsDirectUrl && !mediaIsStructured && mu ? mu : undefined);
        const mime = anyMsg?.mime_type || anyMsg?.attachment_mime_type || (msg.message_type === 'IMAGE' ? 'image/*' : undefined);
        const explicitFilename = anyMsg?.filename || anyMsg?.file_name;
        const filename = explicitFilename ||
            (msg.message_type === 'IMAGE' ? 'Image' : msg.message_type === 'FILE' ? 'File' : '');
        if (fileId || explicitFilename || mime || msg.message_type === 'FILE' || msg.message_type === 'IMAGE') {
            return {
                file_id: String(fileId || ''),
                filename: String(filename || 'File'),
                mime_type: mime ? String(mime) : undefined,
                url: mediaIsDirectUrl ? mu : undefined,
            };
        }
        return null;
    }
    isImageAttachment(msg, attachment) {
        const mime = attachment?.mime_type || this.getPrimaryAttachment(msg)?.mime_type || '';
        if (mime.startsWith('image/'))
            return true;
        const name = this.getFilenameLike(msg, attachment);
        if (/\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(name))
            return true;
        return msg.message_type === 'IMAGE';
    }
    /** Returns the cached data URL for a message's media, or null and triggers background load. */
    getMediaUrl(msg, attachment) {
        const att = attachment || this.getPrimaryAttachment(msg);
        const fileId = att?.file_id?.trim();
        const directUrl = att?.url ||
            (!attachment ? msg.media_url : undefined) ||
            (!attachment ? msg?.url : undefined) ||
            (!attachment ? msg?.file_url : undefined);
        if (directUrl &&
            (directUrl.startsWith('http://') ||
                directUrl.startsWith('https://') ||
                directUrl.startsWith('data:'))) {
            return directUrl;
        }
        if (!fileId) {
            return null;
        }
        const cached = this.fileService.getCachedDataUrl(fileId);
        if (cached)
            return cached;
        if (this.mediaFailed.has(fileId))
            return null;
        // Not yet cached — kick off a background fetch
        this.fetchMedia(fileId);
        return null;
    }
    prewarmMedia(messages) {
        for (const msg of messages) {
            for (const att of this.getRenderableAttachments(msg)) {
                if (!this.isImageAttachment(msg, att))
                    continue;
                const fileId = att.file_id?.trim();
                if (!fileId || fileId.startsWith('temp-'))
                    continue;
                if (this.mediaFailed.has(fileId))
                    continue;
                if (this.fileService.getCachedDataUrl(fileId))
                    continue;
                // Queue all files so download links appear once retrieval completes.
                this.fetchMedia(fileId);
            }
        }
    }
    fetchMedia(fileId) {
        if (!fileId || fileId.startsWith('temp-') || this.mediaLoading.has(fileId) || this.mediaFailed.has(fileId))
            return;
        this.mediaLoading.add(fileId);
        this.mediaQueue.push(fileId);
        this.pumpMediaQueue();
    }
    pumpMediaQueue() {
        while (this.activeMediaRequests < this.maxMediaRequests && this.mediaQueue.length > 0) {
            const fileId = this.mediaQueue.shift();
            if (!fileId)
                continue;
            this.activeMediaRequests += 1;
            this.fileService.getFileDataUrl(fileId).subscribe({
                next: () => {
                    this.finishMediaRequest(fileId);
                },
                error: () => {
                    this.mediaFailed.add(fileId);
                    this.finishMediaRequest(fileId);
                },
            });
        }
    }
    finishMediaRequest(fileId) {
        this.activeMediaRequests = Math.max(0, this.activeMediaRequests - 1);
        this.mediaLoading.delete(fileId);
        this.cdr.markForCheck();
        this.pumpMediaQueue();
    }
    resetMediaQueue() {
        this.mediaQueue = [];
        this.mediaLoading.clear();
        this.activeMediaRequests = 0;
    }
    shouldShowMediaSpinner(target) {
        const fileId = this.getAttachmentFileId(target);
        if (!fileId || fileId.startsWith('temp-'))
            return false;
        return this.mediaLoading.has(fileId) && !this.mediaFailed.has(fileId);
    }
    isVideoAttachment(msg, attachment) {
        const mime = attachment?.mime_type || this.getPrimaryAttachment(msg)?.mime_type || '';
        if (mime.startsWith('video/'))
            return true;
        const name = this.getFilenameLike(msg, attachment);
        return /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(name);
    }
    getAttachmentMimeType(msg, attachment) {
        return attachment?.mime_type || this.getPrimaryAttachment(msg)?.mime_type || 'application/octet-stream';
    }
    getAttachmentName(msg, attachment) {
        return attachment?.filename || this.getPrimaryAttachment(msg)?.filename || msg.content || 'File';
    }
    hasFileAttachment(msg) {
        return msg.message_type === 'FILE' || this.getRenderableAttachments(msg).length > 0;
    }
    hasMediaFailed(target) {
        const fileId = this.getAttachmentFileId(target);
        return !!fileId && this.mediaFailed.has(fileId);
    }
    getAttachmentFileId(target) {
        if ('file_id' in target)
            return target.file_id;
        return this.getPrimaryAttachment(target)?.file_id;
    }
    getFileIcon(msg, attachment) {
        const mime = this.getAttachmentMimeType(msg, attachment);
        const name = this.getAttachmentName(msg, attachment).toLowerCase();
        if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(name))
            return 'videocam';
        if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(name))
            return 'audiotrack';
        if (mime.includes('pdf') || name.endsWith('.pdf'))
            return 'picture_as_pdf';
        if (mime.includes('spreadsheet') || mime.includes('excel') || /\.(xls|xlsx|csv)$/i.test(name))
            return 'table_chart';
        if (mime.includes('document') || mime.includes('word') || /\.(doc|docx|txt|rtf)$/i.test(name))
            return 'description';
        if (mime.includes('zip') || /\.(zip|rar|7z|tar|gz)$/i.test(name))
            return 'folder_zip';
        return 'insert_drive_file';
    }
    openLightbox(dataUrl, event) {
        event?.stopPropagation();
        this.lightboxOpen.emit(dataUrl);
    }
    downloadAttachment(msg, attachment, event) {
        event?.preventDefault();
        event?.stopPropagation();
        const directUrl = attachment.url;
        if (directUrl && /^(https?:|data:)/i.test(directUrl)) {
            this.triggerDownload(directUrl, this.getAttachmentName(msg, attachment));
            return;
        }
        const fileId = attachment.file_id?.trim();
        if (!fileId || fileId.startsWith('temp-') || fileId.startsWith('{') || fileId.startsWith('[')) {
            return;
        }
        const cached = this.fileService.getCachedDataUrl(fileId);
        if (cached) {
            this.triggerDownload(cached, this.getAttachmentName(msg, attachment));
            return;
        }
        this.mediaLoading.add(fileId);
        this.fileService.getFileDataUrl(fileId).subscribe({
            next: (dataUrl) => {
                this.mediaLoading.delete(fileId);
                this.triggerDownload(dataUrl, this.getAttachmentName(msg, attachment));
                this.cdr.markForCheck();
            },
            error: () => {
                this.mediaLoading.delete(fileId);
                this.mediaFailed.add(fileId);
                this.cdr.markForCheck();
            },
        });
    }
    triggerDownload(url, filename) {
        const save = (href, revoke) => {
            const link = document.createElement('a');
            link.href = href;
            link.download = filename || 'attachment';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            if (revoke)
                URL.revokeObjectURL(revoke);
        };
        if (!url.startsWith('data:')) {
            save(url);
            return;
        }
        fetch(url)
            .then((response) => response.blob())
            .then((blob) => {
            const objectUrl = URL.createObjectURL(blob);
            save(objectUrl, objectUrl);
        })
            .catch(() => save(url));
    }
    // ── Reactions ────────────────────────────────────────────────────────────
    onEmojiSelected(emoji, messageId) {
        this.toggleReaction(emoji, messageId);
    }
    toggleReaction(emoji, messageId) {
        const msg = this.messages.find(m => m.message_id === messageId);
        if (!msg)
            return;
        const reaction = msg.reactions?.find(r => r.emoji === emoji);
        if (reaction?.hasReacted) {
            this.store.removeReaction(messageId, emoji);
        }
        else {
            this.store.addReaction(messageId, emoji);
        }
    }
    getReactorTooltip(reaction) {
        if (!reaction?.reactors?.length)
            return '';
        return reaction.reactors.join(', ');
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ChatThreadComponent, deps: [{ token: MessagingStoreService }, { token: MessagingApiService }, { token: AuthService }, { token: MessagingFileService }, { token: i0.ChangeDetectorRef }, { token: i5$1.DomSanitizer }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: ChatThreadComponent, isStandalone: true, selector: "app-chat-thread", outputs: { lightboxOpen: "lightboxOpen" }, viewQueries: [{ propertyName: "scrollContainer", first: true, predicate: ["scrollContainer"], descendants: true }, { propertyName: "threadRoot", first: true, predicate: ["threadRoot"], descendants: true }, { propertyName: "messageInput", first: true, predicate: MessageInputComponent, descendants: true }, { propertyName: "inlineEditTextareas", predicate: ["inlineEditTextarea"], descendants: true }], ngImport: i0, template: `
    <div
      #threadRoot
      class="chat-thread"
      [class.drag-over]="threadDragOver"
      [style.--message-text-scale]="messageTextScale"
      [style.--code-text-scale]="codeTextScale"
      (click)="closeMessageContextMenu()"
      (dragenter)="onThreadDragEnter($event)"
      (dragover)="onThreadDragOver($event)"
      (dragleave)="onThreadDragLeave($event)"
      (drop)="onThreadDrop($event)"
    >
      <div class="chat-header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <div class="header-info">
          <span class="chat-name">{{ conversationName }}</span>
        </div>
        <div class="header-actions">
          <button *ngIf="isGroup && !isRemovedFromGroup" mat-icon-button class="hdr-btn" (click)="onGroupSettings()" matTooltip="Group settings" matTooltipPosition="below">
            <mat-icon>settings</mat-icon>
          </button>
        </div>
      </div>

      <div class="messages-area" #scrollContainer (scroll)="onScroll()">
        <div *ngIf="threadDragOver" class="thread-drag-overlay">
          <mat-icon>cloud_upload</mat-icon>
          <span>Drop files anywhere in this chat</span>
        </div>

        <div *ngIf="isRemovedFromGroup" class="removed-group-state">
          <mat-icon>block</mat-icon>
          <h4>You were removed from this group</h4>
          <p>Messages, attachments, and group settings are no longer available.</p>
          <button type="button" mat-raised-button class="removed-exit-btn" (click)="exitRemovedGroup()">
            Exit Group
          </button>
        </div>

        <div *ngIf="!isRemovedFromGroup && loading" class="loading-indicator">
          <mat-spinner diameter="24"></mat-spinner>
          <span>Loading messages...</span>
        </div>

        <button
          *ngIf="!isRemovedFromGroup && messages.length >= 50 && !loading"
          mat-stroked-button
          class="load-more-btn"
          (click)="loadOlder()"
        >
          Load older messages
        </button>

        <div *ngIf="!isRemovedFromGroup" class="messages-list">
          <ng-container *ngFor="let msg of messages; let i = index">
            <div
              *ngIf="shouldShowDateSeparator(i)"
              class="date-separator"
            >
              <span>{{ formatDate(msg.created_at) }}</span>
            </div>

            <div
              *ngIf="isSystemMessage(msg); else chatMessage"
              class="system-message-row"
            >
              <span class="system-message-text">{{ msg.content }}</span>
            </div>

            <ng-template #chatMessage>
              <div
                class="message-bubble-row"
                [class.own]="isOwnMessage(msg)"
                [class.other]="!isOwnMessage(msg)"
                (contextmenu)="openMessageContextMenu(msg, $event)"
              >
              <div *ngIf="!isOwnMessage(msg)" class="sender-name">
                {{ getSenderName(msg) }}
              </div>
              <div
                class="message-bubble"
                [class.own-bubble]="isOwnMessage(msg)"
                (mouseenter)="hoveredMessageId = msg.message_id"
                (mouseleave)="hoveredMessageId = null"
                (contextmenu)="openMessageContextMenu(msg, $event)"
              >
                <div *ngIf="getReplyPreview(msg) as reply" class="reply-context">
                  <mat-icon>reply</mat-icon>
                  <div>
                    <span>{{ reply.senderName }}</span>
                    <p>{{ reply.content }}</p>
                  </div>
                </div>
                <!-- ATTACHMENTS ───────────────────────────────── -->
                <div *ngIf="hasFileAttachment(msg)" class="attachments-list">
                  <div *ngFor="let attachment of getRenderableAttachments(msg); trackBy: trackByAttachment" class="attachment-item">
                    <ng-container *ngIf="isImageAttachment(msg, attachment); else nonImageAttachment">
                      <div class="image-message">
                        <ng-container *ngIf="getMediaUrl(msg, attachment) as dataUrl; else imgFallback">
                          <div class="media-wrapper">
                            <img
                              [src]="dataUrl"
                              alt="Image"
                              class="media-img"
                              (mousedown)="$event.stopPropagation()"
                              (click)="openLightbox(dataUrl, $event)"
                            />
                            <div class="attachment-actions">
                              <button
                                type="button"
                                class="attachment-action-btn"
                                (click)="openLightbox(dataUrl, $event)"
                                title="Open image"
                              >
                                <mat-icon>open_in_full</mat-icon>
                              </button>
                              <button
                                type="button"
                                class="attachment-action-btn"
                                (click)="downloadAttachment(msg, attachment, $event)"
                                title="Download image"
                              >
                                <mat-icon>download</mat-icon>
                              </button>
                            </div>
                          </div>
                        </ng-container>
                        <ng-template #imgFallback>
                          <div *ngIf="shouldShowMediaSpinner(attachment); else imgAsFile" class="media-placeholder">
                            <mat-spinner diameter="22"></mat-spinner>
                          </div>
                          <ng-template #imgAsFile>
                            <div class="file-message">
                              <mat-icon class="file-msg-icon">image</mat-icon>
                              <span class="file-msg-name">{{ getAttachmentName(msg, attachment) }}</span>
                            </div>
                          </ng-template>
                        </ng-template>
                      </div>
                    </ng-container>

                    <ng-template #nonImageAttachment>
                      <div class="file-message attachment-thumb">
                        <button
                          type="button"
                          class="file-download-btn"
                          (click)="downloadAttachment(msg, attachment, $event)"
                          title="Download file"
                        >
                          <mat-icon class="file-download-icon">download</mat-icon>
                        </button>
                        <mat-icon class="file-msg-icon">{{ getFileIcon(msg, attachment) }}</mat-icon>
                        <span class="file-msg-name" [title]="getAttachmentName(msg, attachment)">
                          {{ getAttachmentName(msg, attachment) }}
                        </span>
                        <button
                          type="button"
                          class="file-download-link"
                          (click)="downloadAttachment(msg, attachment, $event)"
                          title="Download file"
                        >
                          Download
                        </button>
                      </div>
                    </ng-template>
                  </div>
                </div>
                <div
                  *ngIf="hasFileAttachment(msg) && getMessageCaption(msg)"
                  class="attachment-caption"
                >
                  <div *ngIf="isCodeContent(getMessageCaption(msg), msg); else nonCodeCaption" class="code-message-wrap attachment-render-block">
                    <button type="button" class="render-copy-btn" (click)="copyTextValue(getMessageCaption(msg), $event)" title="Copy code">
                      <mat-icon>content_copy</mat-icon>
                    </button>
                    <pre class="code-message"><code [innerHTML]="getHighlightedCodeContent(getMessageCaption(msg))"></code></pre>
                    <span class="code-language">{{ getCodeLanguageContent(getMessageCaption(msg)) }}</span>
                  </div>
                  <ng-template #nonCodeCaption>
                    <div *ngIf="isMarkdownContent(getMessageCaption(msg)); else plainCaption" class="md-message-wrap attachment-render-block">
                      <button type="button" class="render-copy-btn" (click)="copyTextValue(getMessageCaption(msg), $event)" title="Copy markdown">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <div class="md-message" [innerHTML]="getMarkdownHtmlContent(getMessageCaption(msg))"></div>
                      <span class="md-language">md</span>
                    </div>
                    <ng-template #plainCaption>
                      <div
                        class="text-content"
                        [class.preformatted-text]="isPreformattedContent(getMessageCaption(msg))"
                      >
                        <ng-container *ngFor="let part of messageParts(getMessageCaption(msg))">
                          <button *ngIf="part.ticket; else captionPlain" type="button" class="ticket-ref-link" (click)="openTicketRef(part.text, $event)">{{ part.text }}</button>
                          <ng-template #captionPlain>{{ part.text }}</ng-template>
                        </ng-container>
                      </div>
                    </ng-template>
                  </ng-template>
                </div>
                <ng-container *ngIf="msg.message_type === 'TEXT' && !hasFileAttachment(msg)">
                  <ng-container *ngIf="isEditingMessage(msg); else textMessageRender">
                    <div class="inline-edit-wrap" (click)="$event.stopPropagation()" (contextmenu)="$event.stopPropagation()">
                      <textarea
                        #inlineEditTextarea
                        class="inline-edit-textarea"
                        [value]="editingDraft"
                        (input)="onInlineEditInput($event)"
                        (keydown)="onInlineEditKeydown($event)"
                        rows="2"
                      ></textarea>
                      <div class="inline-edit-actions">
                        <button type="button" class="inline-edit-cancel" (click)="cancelInlineEdit($event)">Cancel</button>
                        <button
                          type="button"
                          class="inline-edit-save"
                          [disabled]="!canSaveInlineEdit()"
                          (click)="saveInlineEdit($event)"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </ng-container>
                  <ng-template #textMessageRender>
                    <div *ngIf="isCodeText(msg); else nonCodeTextMessage" class="code-message-wrap">
                      <button type="button" class="render-copy-btn" (click)="copyCode(msg, $event)" title="Copy code">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <pre class="code-message"><code [innerHTML]="getHighlightedCode(msg)"></code></pre>
                      <span class="code-language">{{ getCodeLanguage(msg) }}</span>
                    </div>
                    <ng-template #nonCodeTextMessage>
                    <div *ngIf="isTableText(msg); else plainTextMessage" class="table-message-wrap">
                      <button type="button" class="render-copy-btn" (click)="copyMessageText(msg, $event)" title="Copy table">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <table class="pasted-table">
                        <tbody>
                          <tr *ngFor="let row of getTableRows(msg); let rowIndex = index">
                            <ng-container *ngFor="let cell of row">
                              <th *ngIf="rowIndex === 0; else tableCell">{{ cell }}</th>
                              <ng-template #tableCell>
                                <td>{{ cell }}</td>
                              </ng-template>
                            </ng-container>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <ng-template #plainTextMessage>
                      <div *ngIf="isMarkdownText(msg); else rawTextMessage" class="md-message-wrap">
                        <button type="button" class="render-copy-btn" (click)="copyMessageText(msg, $event)" title="Copy markdown">
                          <mat-icon>content_copy</mat-icon>
                        </button>
                        <div class="md-message" [innerHTML]="getMarkdownHtml(msg)"></div>
                        <span class="md-language">md</span>
                      </div>
                      <ng-template #rawTextMessage>
                        <div
                          class="text-content"
                          [class.preformatted-text]="isPreformattedText(msg)"
                        >
                          <ng-container *ngFor="let part of messageParts(getMessageBody(msg))">
                            <button *ngIf="part.ticket; else bodyPlain" type="button" class="ticket-ref-link" (click)="openTicketRef(part.text, $event)">{{ part.text }}</button>
                            <ng-template #bodyPlain>{{ part.text }}</ng-template>
                          </ng-container>
                        </div>
                      </ng-template>
                    </ng-template>
                    </ng-template>
                  </ng-template>
                </ng-container>
                <div class="message-meta">
                  <span *ngIf="msg.edited_at && !isDeletedMessage(msg)" class="edited-label">edited</span>
                  <span class="msg-time">{{ formatTime(msg.created_at) }}</span>
                  <mat-icon
                    *ngIf="isOwnMessage(msg) && isMessageRead(msg)"
                    class="read-icon read"
                    [matTooltip]="getReadTooltip(msg)"
                    matTooltipPosition="above"
                  >done_all</mat-icon>
                  <mat-icon
                    *ngIf="isOwnMessage(msg) && !isMessageRead(msg)"
                    class="read-icon unread"
                    matTooltip="Sent"
                    matTooltipPosition="above"
                  >done</mat-icon>
                </div>
                <div *ngIf="hoveredMessageId === msg.message_id && !isDeletedMessage(msg)" class="quick-reactions">
                  <button
                    *ngFor="let emoji of quickEmojis"
                    class="quick-emoji-btn"
                    (click)="onEmojiSelected(emoji, msg.message_id)"
                    [attr.aria-label]="'React with ' + emoji"
                  >
                    {{ emoji }}
                  </button>
                </div>
                <div *ngIf="!isDeletedMessage(msg) && msg.reactions && msg.reactions.length > 0" class="reactions-row">
                  <button 
                    *ngFor="let r of msg.reactions" 
                    class="reaction-chip"
                    (click)="toggleReaction(r.emoji, msg.message_id)"
                    [class.own-reaction]="r.hasReacted"
                    [matTooltip]="getReactorTooltip(r)"
                    matTooltipPosition="above"
                  >
                    <span class="reaction-emoji">{{ r.emoji }}</span>
                    <span class="reaction-count">{{ r.count }}</span>
                  </button>
                </div>
              </div>
              </div>
            </ng-template>
          </ng-container>
        </div>

        <div *ngIf="!isRemovedFromGroup && messages.length === 0 && !loading" class="empty-chat">
          <mat-icon>chat_bubble_outline</mat-icon>
          <p>No messages yet. Say hello!</p>
        </div>
      </div>

      <div
        *ngIf="messageContextMenu as menu"
        class="message-context-menu"
        [style.left.px]="menu.x"
        [style.top.px]="menu.y"
        (click)="$event.stopPropagation()"
        (contextmenu)="$event.preventDefault()"
      >
        <ng-container *ngIf="!menu.confirmDelete; else deleteConfirmMenu">
          <button
            *ngIf="canReplyMessage(menu.message)"
            type="button"
            class="context-menu-item"
            (click)="replyFromContextMenu()"
          >
            <mat-icon>reply</mat-icon>
            <span>Reply</span>
          </button>
          <button
            *ngIf="canEditMessage(menu.message)"
            type="button"
            class="context-menu-item"
            (click)="editFromContextMenu()"
          >
            <mat-icon>edit</mat-icon>
            <span>Edit</span>
          </button>
          <button
            *ngIf="canDeleteMessage(menu.message)"
            type="button"
            class="context-menu-item danger"
            (click)="requestDeleteFromContextMenu()"
          >
            <mat-icon>delete</mat-icon>
            <span>Delete</span>
          </button>
        </ng-container>
        <ng-template #deleteConfirmMenu>
          <div class="context-menu-confirm">
            <div class="confirm-title">Delete this message?</div>
            <div class="confirm-actions">
              <button type="button" class="confirm-cancel" (click)="closeMessageContextMenu()">Cancel</button>
              <button type="button" class="confirm-delete" (click)="confirmDeleteFromContextMenu()">Delete</button>
            </div>
          </div>
        </ng-template>
      </div>

      <app-message-input
        *ngIf="!isRemovedFromGroup"
        [conversationId]="conversationId"
        [replyTo]="replyToMessage ? getComposeReplyPreview(replyToMessage) : null"
        [enableMentions]="isGroup"
        [mentionOptions]="mentionOptions"
        (messageSent)="onSendMessage($event)"
        (messageWithFiles)="onSendWithFiles($event)"
        (replyCancelled)="clearReply()"
      ></app-message-input>
    </div>

  `, isInline: true, styles: [":host{--attachment-thumb-size: 180px}.chat-thread{display:flex;flex-direction:column;height:100%;background:#041322;position:relative;container-type:inline-size;--attachment-thumb-size: clamp(120px, 48cqw, 180px)}.chat-thread.drag-over{outline:2px dashed rgba(255,255,255,.45);outline-offset:-6px}.thread-drag-overlay{position:absolute;inset:8px;z-index:20;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fff;background:#1f4bd852;border:2px dashed rgba(255,255,255,.55);border-radius:14px;font-size:14px;font-weight:600}.thread-drag-overlay mat-icon{font-size:36px;width:36px;height:36px}.chat-header{display:flex;align-items:center;padding:8px 8px 8px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px;flex-shrink:0}.chat-header button mat-icon{color:#fffc}.chat-name{font-size:16px;font-weight:600;color:#fff}.header-info{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;padding:0 4px}.header-actions{display:flex;align-items:center;gap:0}.header-actions button{width:32px;height:32px;min-width:32px!important;padding:0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;--mdc-icon-button-state-layer-size: 32px}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{font-size:20px;width:20px;height:20px;line-height:20px;margin:0;display:flex;align-items:center;justify-content:center}:host ::ng-deep .hdr-btn .mat-mdc-button-touch-target{width:32px!important;height:32px!important}.messages-area{flex:1;overflow-y:auto;padding:12px;background:transparent;scrollbar-width:none;-ms-overflow-style:none}.messages-area::-webkit-scrollbar{display:none}.loading-indicator{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;color:#ffffffb3;font-size:13px}.removed-group-state{height:100%;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:32px 24px;color:#ffffffc7;box-sizing:border-box}.removed-group-state mat-icon{width:44px;height:44px;font-size:44px;color:#f87171;margin-bottom:4px}.removed-group-state h4{margin:0;color:#fff;font-size:17px;font-weight:700}.removed-group-state p{margin:0 0 8px;max-width:280px;font-size:13px;line-height:1.4;color:#ffffff9e}.removed-exit-btn{border-radius:10px;background:#ffffff2e!important;color:#fff!important;font-weight:700;padding:0 18px}.load-more-btn{align-self:center;margin-bottom:16px;font-size:12px;color:#fff}.messages-list{display:flex;flex-direction:column;gap:1px;flex:1}.date-separator{text-align:center;margin:16px 0 8px;font-size:12px;color:#ffffffb3;font-weight:500}.message-bubble-row{display:flex;flex-direction:column;max-width:88%;margin-bottom:2px}.message-bubble-row.own{align-self:flex-end;align-items:flex-end}.message-bubble-row.other{align-self:flex-start;align-items:flex-start}.sender-name{font-size:11px;font-weight:700;color:#fffffff2;margin-bottom:3px;letter-spacing:.2px;padding:0 10px;text-shadow:0 1px 3px rgba(0,0,0,.4)}.system-message-row{align-self:center;max-width:88%;margin:8px auto;text-align:center}.system-message-text{display:inline-flex;align-items:center;justify-content:center;padding:5px 11px;border-radius:999px;background:#ffffff17;border:1px solid rgba(255,255,255,.12);color:#ffffffb8;font-size:11px;line-height:1.35}.message-bubble{padding:8px 14px 7px;border-radius:14px;font-size:calc(clamp(11px,3.4cqw,13px) * var(--message-text-scale, 1));line-height:1.32;word-break:break-word;color:#f5f7ff;position:relative;display:inline-block;min-width:fit-content}.message-bubble-row.other .message-bubble{background:#0d2540;border-bottom-left-radius:5px;box-shadow:0 1px 4px #0006}.message-bubble.own-bubble{background:#0a3d62;border-bottom-right-radius:5px;box-shadow:0 1px 4px #0006}.reply-context{display:flex;align-items:center;gap:7px;margin-bottom:7px;padding:7px 9px;border-radius:10px;background:#ffffff14;border-left:3px solid rgba(127,180,255,.78);max-width:min(68cqw,420px)}.reply-context mat-icon{color:#bfdbfe;font-size:16px;width:16px;height:16px;flex-shrink:0}.reply-context div{min-width:0}.reply-context span{display:block;color:#bfdbfe;font-size:11px;font-weight:700;margin-bottom:2px}.reply-context p{margin:0;color:#ffffffc7;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.text-content{white-space:pre-wrap;tab-size:4}.text-content.preformatted-text{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.45;overflow-x:auto;max-width:min(72cqw,520px);scrollbar-width:none;-ms-overflow-style:none}.text-content.preformatted-text::-webkit-scrollbar{display:none}.inline-edit-wrap{width:min(76cqw,520px);min-width:min(56cqw,260px)}.inline-edit-textarea{width:100%;min-height:72px;max-height:220px;box-sizing:border-box;border:1px solid rgba(255,255,255,.28);border-radius:10px;outline:none;resize:vertical;padding:9px 10px;background:#ffffff1a;color:#fff;font:inherit;line-height:1.35;white-space:pre-wrap}.inline-edit-textarea:focus{border-color:#bfdbfee6;box-shadow:0 0 0 2px #7fb4ff2e}.inline-edit-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}.inline-edit-cancel,.inline-edit-save{border:0;border-radius:8px;padding:6px 10px;color:#f8fafc;cursor:pointer;font-size:12px;font-weight:700}.inline-edit-cancel{background:#ffffff1f}.inline-edit-save{background:#2563eb}.inline-edit-save:disabled{cursor:not-allowed;opacity:.45}.attachment-caption{margin-top:8px;width:var(--attachment-thumb-size);max-width:var(--attachment-thumb-size);box-sizing:border-box}.attachment-caption .text-content{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}.attachment-render-block{width:100%;max-width:100%}.code-message-wrap{position:relative;max-width:min(76cqw,560px);border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.14);background:#061827}.render-copy-btn{position:absolute;top:6px;right:6px;z-index:2;width:26px;height:26px;border:none;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;padding:0;background:#071d30d1;color:#ffffffc7;cursor:pointer;opacity:0;transition:opacity .12s,background .12s,color .12s}.code-message-wrap:hover .render-copy-btn,.table-message-wrap:hover .render-copy-btn,.md-message-wrap:hover .render-copy-btn,.render-copy-btn:focus{opacity:1}.render-copy-btn:hover{background:#7fb4ff38;color:#fff}.render-copy-btn mat-icon{font-size:16px;width:16px;height:16px;line-height:16px}.code-message{margin:0;padding:12px 42px 28px 12px;overflow-x:auto;color:#dbeafe;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.45;white-space:pre;tab-size:2;scrollbar-width:none;-ms-overflow-style:none}.code-message::-webkit-scrollbar{display:none}.code-language{position:absolute;right:8px;bottom:6px;padding:2px 7px;border-radius:999px;background:#7fb4ff29;color:#bfdbfe;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}.md-language{position:absolute;right:8px;bottom:6px;padding:2px 7px;border-radius:999px;background:#86efac24;color:#bbf7d0;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}:host ::ng-deep .code-token-keyword{color:#93c5fd;font-weight:700}:host ::ng-deep .code-token-string{color:#86efac}:host ::ng-deep .code-token-number{color:#fbbf24}:host ::ng-deep .code-token-comment{color:#94a3b8;font-style:italic}:host ::ng-deep .code-token-function{color:#c4b5fd}.table-message-wrap{position:relative;max-width:min(76cqw,560px);overflow-x:auto;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:#ffffff0a;scrollbar-width:none;-ms-overflow-style:none}.table-message-wrap::-webkit-scrollbar{display:none}.pasted-table{border-collapse:collapse;min-width:100%;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.35;color:#f5f7ff}.pasted-table th,.pasted-table td{padding:6px 9px;border-right:1px solid rgba(255,255,255,.12);border-bottom:1px solid rgba(255,255,255,.12);text-align:left;white-space:pre-wrap;vertical-align:top}.pasted-table th{background:#ffffff1a;font-weight:700}.pasted-table tr:last-child td,.pasted-table tr:last-child th{border-bottom:none}.pasted-table th:last-child,.pasted-table td:last-child{border-right:none}.md-message-wrap{position:relative;max-width:min(76cqw,560px);overflow-x:auto;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0d;scrollbar-width:none;-ms-overflow-style:none}.md-message-wrap::-webkit-scrollbar{display:none}.md-message{padding:10px 42px 28px 12px;color:#f5f7ff;font-size:calc(clamp(11px,3.4cqw,13px) * var(--message-text-scale, 1));line-height:1.45;overflow-wrap:anywhere}:host ::ng-deep .md-message h1,:host ::ng-deep .md-message h2,:host ::ng-deep .md-message h3{margin:8px 0 6px;color:#fff;line-height:1.25}:host ::ng-deep .md-message h1{font-size:18px}:host ::ng-deep .md-message h2{font-size:16px}:host ::ng-deep .md-message h3{font-size:14px}:host ::ng-deep .md-message p{margin:6px 0}:host ::ng-deep .md-message ul,:host ::ng-deep .md-message ol{margin:6px 0;padding-left:20px}:host ::ng-deep .md-message blockquote{margin:8px 0;padding-left:10px;border-left:3px solid rgba(127,180,255,.55);color:#ffffffc7}:host ::ng-deep .md-message code{padding:1px 5px;border-radius:5px;background:#00000040;color:#bfdbfe;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:12px}:host ::ng-deep .md-message pre{margin:8px 0;padding:9px;border-radius:8px;overflow-x:auto;background:#061827;scrollbar-width:none;-ms-overflow-style:none}:host ::ng-deep .md-message pre::-webkit-scrollbar{display:none}:host ::ng-deep .md-message pre code{padding:0;background:transparent;color:#dbeafe;white-space:pre}.image-message{line-height:0}.media-wrapper{position:relative;display:inline-block;line-height:0;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);overflow:hidden;border-radius:10px;background:#ffffff14}.media-img{width:100%;height:100%;border-radius:inherit;display:block;cursor:zoom-in;object-fit:cover}.attachment-actions{position:absolute;right:6px;top:6px;display:flex;gap:4px;opacity:0;transition:opacity .12s ease;pointer-events:none}.media-wrapper:hover .attachment-actions{opacity:1;pointer-events:auto}.attachment-action-btn,.file-download-btn{border:none;border-radius:999px;background:#071d30d1;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.attachment-action-btn{width:28px;height:28px}.attachment-action-btn mat-icon{font-size:17px;width:17px;height:17px}.media-video{max-width:240px;max-height:260px;border-radius:10px;display:block;background:#000}.video-message{display:flex;flex-direction:column;gap:6px}.video-download{color:#ffffffc7;font-size:12px;text-decoration:underline;text-underline-offset:2px}.media-placeholder{display:flex;align-items:center;justify-content:center;gap:8px;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);border-radius:10px;background:#ffffff14;color:#fff9;font-size:11px}.media-load-label{font-size:11px;color:#fff9}.attachments-list{display:flex;flex-direction:column;gap:8px;max-width:100%}.attachment-item{max-width:100%}.file-message{display:flex;align-items:center;gap:8px;padding:4px 0}.attachment-thumb.file-message{position:relative;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);padding:12px;border-radius:10px;background:#ffffff14;flex-direction:column;justify-content:center;box-sizing:border-box;overflow:hidden}.file-download{display:inline-flex;align-items:center;gap:8px;color:#fff;text-decoration:none;max-width:240px}.file-msg-icon{font-size:42px;width:42px;height:42px;color:#fffc;flex-shrink:0}.file-msg-name{font-size:13px;color:#fff;line-height:1.2;max-width:100%;overflow:hidden;text-align:center;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;word-break:break-word}.file-download-icon{font-size:18px;width:18px;height:18px;color:#ffffffb3;flex-shrink:0}.file-download-btn{width:24px;height:24px;flex-shrink:0;position:absolute;right:6px;top:6px}.file-download-link{border:none;border-radius:999px;background:#ffffff29;color:#fff;cursor:pointer;font-size:11px;padding:4px 10px;margin-top:4px}.message-meta{display:flex;align-items:center;gap:4px;margin-top:3px}.msg-time{font-size:10px;color:#dae0faa8}.message-bubble-row.other .msg-time{color:#d8dff694}.edited-label{font-size:10px;font-style:italic;color:#dae0fa9e}.read-icon{font-size:14px;width:14px;height:14px;opacity:.7}.read-icon.read{color:#60a5fa;opacity:1}.read-icon.unread{color:#dae0fa80;opacity:1}.reply-message-btn{position:absolute;right:-10px;bottom:-10px;width:24px;height:24px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:#071d30;color:#ffffffc7;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;opacity:0;transform:scale(.92);transition:opacity .12s,transform .12s,background .12s,color .12s;z-index:3}.message-bubble:hover .reply-message-btn,.reply-message-btn:focus{opacity:1;transform:scale(1)}.reply-message-btn:hover{background:#7fb4ff38;color:#fff}.reply-message-btn mat-icon{font-size:15px;width:15px;height:15px;line-height:15px}.quick-reactions{position:absolute;top:-18px;right:0;display:flex;align-items:center;gap:4px;padding:3px 5px;background:#071d30;border:1px solid rgba(255,255,255,.14);border-radius:999px;box-shadow:0 6px 14px #00000047;z-index:4}.message-bubble-row.other .quick-reactions{left:0;right:auto}.message-bubble-row.own .quick-reactions{left:auto;right:0}.quick-emoji-btn{width:20px;height:20px;border:none;border-radius:999px;background:transparent;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1;cursor:pointer;padding:0;transition:transform .12s ease,background .12s ease}.quick-emoji-btn:hover{background:#ffffff2e;transform:scale(1.14)}.reactions-row{display:flex;flex-wrap:wrap;gap:3px;margin-top:5px}.reaction-chip{background:#ffffff14;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:2px 7px;font-size:11px;color:#f2f6ff;cursor:pointer;transition:all .2s;display:inline-flex;align-items:center;gap:3px;max-width:180px}.reaction-chip:hover{background:#ffffff40;transform:scale(1.05)}.reaction-chip.own-reaction{background:#2a5bff4d;border-color:#2a5bff80}.empty-chat{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;color:#9ca3af}.empty-chat mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:8px}.empty-chat p{font-size:14px;margin:0}.message-context-menu{position:absolute;z-index:10000;min-width:150px;padding:6px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:#07111efa;box-shadow:0 18px 45px #00000061;color:#f8fafc}.context-menu-item{width:100%;border:0;border-radius:9px;padding:9px 10px;background:transparent;color:inherit;display:flex;align-items:center;gap:9px;cursor:pointer;font-size:13px;text-align:left}.context-menu-item:hover{background:#ffffff17}.context-menu-item mat-icon{font-size:17px;width:17px;height:17px}.context-menu-item.danger{color:#fecaca}.context-menu-confirm{padding:8px;width:190px}.confirm-title{color:#f8fafc;font-size:13px;font-weight:600;margin-bottom:10px}.confirm-actions{display:flex;justify-content:flex-end;gap:8px}.confirm-cancel,.confirm-delete{border:0;border-radius:8px;padding:7px 10px;color:#f8fafc;cursor:pointer;font-size:12px}.confirm-cancel{background:#ffffff1f}.confirm-delete{background:#dc2626}.ticket-ref-link{border:0;padding:0;background:transparent;color:#7dd3fc;font:inherit;text-decoration:underline;cursor:pointer}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatButton, selector: "    button[mat-button], button[mat-raised-button], button[mat-flat-button],    button[mat-stroked-button]  ", exportAs: ["matButton"] }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatProgressSpinnerModule }, { kind: "component", type: i9.MatProgressSpinner, selector: "mat-progress-spinner, mat-spinner", inputs: ["color", "mode", "value", "diameter", "strokeWidth"], exportAs: ["matProgressSpinner"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }, { kind: "component", type: MessageInputComponent, selector: "app-message-input", inputs: ["conversationId", "replyTo", "enableMentions", "mentionOptions", "showTicketPicker"], outputs: ["messageSent", "messageWithFiles", "replyCancelled"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ChatThreadComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-chat-thread', standalone: true, imports: [
                        CommonModule, MatIconModule, MatButtonModule,
                        MatProgressSpinnerModule, MatTooltipModule, MessageInputComponent,
                    ], template: `
    <div
      #threadRoot
      class="chat-thread"
      [class.drag-over]="threadDragOver"
      [style.--message-text-scale]="messageTextScale"
      [style.--code-text-scale]="codeTextScale"
      (click)="closeMessageContextMenu()"
      (dragenter)="onThreadDragEnter($event)"
      (dragover)="onThreadDragOver($event)"
      (dragleave)="onThreadDragLeave($event)"
      (drop)="onThreadDrop($event)"
    >
      <div class="chat-header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <div class="header-info">
          <span class="chat-name">{{ conversationName }}</span>
        </div>
        <div class="header-actions">
          <button *ngIf="isGroup && !isRemovedFromGroup" mat-icon-button class="hdr-btn" (click)="onGroupSettings()" matTooltip="Group settings" matTooltipPosition="below">
            <mat-icon>settings</mat-icon>
          </button>
        </div>
      </div>

      <div class="messages-area" #scrollContainer (scroll)="onScroll()">
        <div *ngIf="threadDragOver" class="thread-drag-overlay">
          <mat-icon>cloud_upload</mat-icon>
          <span>Drop files anywhere in this chat</span>
        </div>

        <div *ngIf="isRemovedFromGroup" class="removed-group-state">
          <mat-icon>block</mat-icon>
          <h4>You were removed from this group</h4>
          <p>Messages, attachments, and group settings are no longer available.</p>
          <button type="button" mat-raised-button class="removed-exit-btn" (click)="exitRemovedGroup()">
            Exit Group
          </button>
        </div>

        <div *ngIf="!isRemovedFromGroup && loading" class="loading-indicator">
          <mat-spinner diameter="24"></mat-spinner>
          <span>Loading messages...</span>
        </div>

        <button
          *ngIf="!isRemovedFromGroup && messages.length >= 50 && !loading"
          mat-stroked-button
          class="load-more-btn"
          (click)="loadOlder()"
        >
          Load older messages
        </button>

        <div *ngIf="!isRemovedFromGroup" class="messages-list">
          <ng-container *ngFor="let msg of messages; let i = index">
            <div
              *ngIf="shouldShowDateSeparator(i)"
              class="date-separator"
            >
              <span>{{ formatDate(msg.created_at) }}</span>
            </div>

            <div
              *ngIf="isSystemMessage(msg); else chatMessage"
              class="system-message-row"
            >
              <span class="system-message-text">{{ msg.content }}</span>
            </div>

            <ng-template #chatMessage>
              <div
                class="message-bubble-row"
                [class.own]="isOwnMessage(msg)"
                [class.other]="!isOwnMessage(msg)"
                (contextmenu)="openMessageContextMenu(msg, $event)"
              >
              <div *ngIf="!isOwnMessage(msg)" class="sender-name">
                {{ getSenderName(msg) }}
              </div>
              <div
                class="message-bubble"
                [class.own-bubble]="isOwnMessage(msg)"
                (mouseenter)="hoveredMessageId = msg.message_id"
                (mouseleave)="hoveredMessageId = null"
                (contextmenu)="openMessageContextMenu(msg, $event)"
              >
                <div *ngIf="getReplyPreview(msg) as reply" class="reply-context">
                  <mat-icon>reply</mat-icon>
                  <div>
                    <span>{{ reply.senderName }}</span>
                    <p>{{ reply.content }}</p>
                  </div>
                </div>
                <!-- ATTACHMENTS ───────────────────────────────── -->
                <div *ngIf="hasFileAttachment(msg)" class="attachments-list">
                  <div *ngFor="let attachment of getRenderableAttachments(msg); trackBy: trackByAttachment" class="attachment-item">
                    <ng-container *ngIf="isImageAttachment(msg, attachment); else nonImageAttachment">
                      <div class="image-message">
                        <ng-container *ngIf="getMediaUrl(msg, attachment) as dataUrl; else imgFallback">
                          <div class="media-wrapper">
                            <img
                              [src]="dataUrl"
                              alt="Image"
                              class="media-img"
                              (mousedown)="$event.stopPropagation()"
                              (click)="openLightbox(dataUrl, $event)"
                            />
                            <div class="attachment-actions">
                              <button
                                type="button"
                                class="attachment-action-btn"
                                (click)="openLightbox(dataUrl, $event)"
                                title="Open image"
                              >
                                <mat-icon>open_in_full</mat-icon>
                              </button>
                              <button
                                type="button"
                                class="attachment-action-btn"
                                (click)="downloadAttachment(msg, attachment, $event)"
                                title="Download image"
                              >
                                <mat-icon>download</mat-icon>
                              </button>
                            </div>
                          </div>
                        </ng-container>
                        <ng-template #imgFallback>
                          <div *ngIf="shouldShowMediaSpinner(attachment); else imgAsFile" class="media-placeholder">
                            <mat-spinner diameter="22"></mat-spinner>
                          </div>
                          <ng-template #imgAsFile>
                            <div class="file-message">
                              <mat-icon class="file-msg-icon">image</mat-icon>
                              <span class="file-msg-name">{{ getAttachmentName(msg, attachment) }}</span>
                            </div>
                          </ng-template>
                        </ng-template>
                      </div>
                    </ng-container>

                    <ng-template #nonImageAttachment>
                      <div class="file-message attachment-thumb">
                        <button
                          type="button"
                          class="file-download-btn"
                          (click)="downloadAttachment(msg, attachment, $event)"
                          title="Download file"
                        >
                          <mat-icon class="file-download-icon">download</mat-icon>
                        </button>
                        <mat-icon class="file-msg-icon">{{ getFileIcon(msg, attachment) }}</mat-icon>
                        <span class="file-msg-name" [title]="getAttachmentName(msg, attachment)">
                          {{ getAttachmentName(msg, attachment) }}
                        </span>
                        <button
                          type="button"
                          class="file-download-link"
                          (click)="downloadAttachment(msg, attachment, $event)"
                          title="Download file"
                        >
                          Download
                        </button>
                      </div>
                    </ng-template>
                  </div>
                </div>
                <div
                  *ngIf="hasFileAttachment(msg) && getMessageCaption(msg)"
                  class="attachment-caption"
                >
                  <div *ngIf="isCodeContent(getMessageCaption(msg), msg); else nonCodeCaption" class="code-message-wrap attachment-render-block">
                    <button type="button" class="render-copy-btn" (click)="copyTextValue(getMessageCaption(msg), $event)" title="Copy code">
                      <mat-icon>content_copy</mat-icon>
                    </button>
                    <pre class="code-message"><code [innerHTML]="getHighlightedCodeContent(getMessageCaption(msg))"></code></pre>
                    <span class="code-language">{{ getCodeLanguageContent(getMessageCaption(msg)) }}</span>
                  </div>
                  <ng-template #nonCodeCaption>
                    <div *ngIf="isMarkdownContent(getMessageCaption(msg)); else plainCaption" class="md-message-wrap attachment-render-block">
                      <button type="button" class="render-copy-btn" (click)="copyTextValue(getMessageCaption(msg), $event)" title="Copy markdown">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <div class="md-message" [innerHTML]="getMarkdownHtmlContent(getMessageCaption(msg))"></div>
                      <span class="md-language">md</span>
                    </div>
                    <ng-template #plainCaption>
                      <div
                        class="text-content"
                        [class.preformatted-text]="isPreformattedContent(getMessageCaption(msg))"
                      >
                        <ng-container *ngFor="let part of messageParts(getMessageCaption(msg))">
                          <button *ngIf="part.ticket; else captionPlain" type="button" class="ticket-ref-link" (click)="openTicketRef(part.text, $event)">{{ part.text }}</button>
                          <ng-template #captionPlain>{{ part.text }}</ng-template>
                        </ng-container>
                      </div>
                    </ng-template>
                  </ng-template>
                </div>
                <ng-container *ngIf="msg.message_type === 'TEXT' && !hasFileAttachment(msg)">
                  <ng-container *ngIf="isEditingMessage(msg); else textMessageRender">
                    <div class="inline-edit-wrap" (click)="$event.stopPropagation()" (contextmenu)="$event.stopPropagation()">
                      <textarea
                        #inlineEditTextarea
                        class="inline-edit-textarea"
                        [value]="editingDraft"
                        (input)="onInlineEditInput($event)"
                        (keydown)="onInlineEditKeydown($event)"
                        rows="2"
                      ></textarea>
                      <div class="inline-edit-actions">
                        <button type="button" class="inline-edit-cancel" (click)="cancelInlineEdit($event)">Cancel</button>
                        <button
                          type="button"
                          class="inline-edit-save"
                          [disabled]="!canSaveInlineEdit()"
                          (click)="saveInlineEdit($event)"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </ng-container>
                  <ng-template #textMessageRender>
                    <div *ngIf="isCodeText(msg); else nonCodeTextMessage" class="code-message-wrap">
                      <button type="button" class="render-copy-btn" (click)="copyCode(msg, $event)" title="Copy code">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <pre class="code-message"><code [innerHTML]="getHighlightedCode(msg)"></code></pre>
                      <span class="code-language">{{ getCodeLanguage(msg) }}</span>
                    </div>
                    <ng-template #nonCodeTextMessage>
                    <div *ngIf="isTableText(msg); else plainTextMessage" class="table-message-wrap">
                      <button type="button" class="render-copy-btn" (click)="copyMessageText(msg, $event)" title="Copy table">
                        <mat-icon>content_copy</mat-icon>
                      </button>
                      <table class="pasted-table">
                        <tbody>
                          <tr *ngFor="let row of getTableRows(msg); let rowIndex = index">
                            <ng-container *ngFor="let cell of row">
                              <th *ngIf="rowIndex === 0; else tableCell">{{ cell }}</th>
                              <ng-template #tableCell>
                                <td>{{ cell }}</td>
                              </ng-template>
                            </ng-container>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <ng-template #plainTextMessage>
                      <div *ngIf="isMarkdownText(msg); else rawTextMessage" class="md-message-wrap">
                        <button type="button" class="render-copy-btn" (click)="copyMessageText(msg, $event)" title="Copy markdown">
                          <mat-icon>content_copy</mat-icon>
                        </button>
                        <div class="md-message" [innerHTML]="getMarkdownHtml(msg)"></div>
                        <span class="md-language">md</span>
                      </div>
                      <ng-template #rawTextMessage>
                        <div
                          class="text-content"
                          [class.preformatted-text]="isPreformattedText(msg)"
                        >
                          <ng-container *ngFor="let part of messageParts(getMessageBody(msg))">
                            <button *ngIf="part.ticket; else bodyPlain" type="button" class="ticket-ref-link" (click)="openTicketRef(part.text, $event)">{{ part.text }}</button>
                            <ng-template #bodyPlain>{{ part.text }}</ng-template>
                          </ng-container>
                        </div>
                      </ng-template>
                    </ng-template>
                    </ng-template>
                  </ng-template>
                </ng-container>
                <div class="message-meta">
                  <span *ngIf="msg.edited_at && !isDeletedMessage(msg)" class="edited-label">edited</span>
                  <span class="msg-time">{{ formatTime(msg.created_at) }}</span>
                  <mat-icon
                    *ngIf="isOwnMessage(msg) && isMessageRead(msg)"
                    class="read-icon read"
                    [matTooltip]="getReadTooltip(msg)"
                    matTooltipPosition="above"
                  >done_all</mat-icon>
                  <mat-icon
                    *ngIf="isOwnMessage(msg) && !isMessageRead(msg)"
                    class="read-icon unread"
                    matTooltip="Sent"
                    matTooltipPosition="above"
                  >done</mat-icon>
                </div>
                <div *ngIf="hoveredMessageId === msg.message_id && !isDeletedMessage(msg)" class="quick-reactions">
                  <button
                    *ngFor="let emoji of quickEmojis"
                    class="quick-emoji-btn"
                    (click)="onEmojiSelected(emoji, msg.message_id)"
                    [attr.aria-label]="'React with ' + emoji"
                  >
                    {{ emoji }}
                  </button>
                </div>
                <div *ngIf="!isDeletedMessage(msg) && msg.reactions && msg.reactions.length > 0" class="reactions-row">
                  <button 
                    *ngFor="let r of msg.reactions" 
                    class="reaction-chip"
                    (click)="toggleReaction(r.emoji, msg.message_id)"
                    [class.own-reaction]="r.hasReacted"
                    [matTooltip]="getReactorTooltip(r)"
                    matTooltipPosition="above"
                  >
                    <span class="reaction-emoji">{{ r.emoji }}</span>
                    <span class="reaction-count">{{ r.count }}</span>
                  </button>
                </div>
              </div>
              </div>
            </ng-template>
          </ng-container>
        </div>

        <div *ngIf="!isRemovedFromGroup && messages.length === 0 && !loading" class="empty-chat">
          <mat-icon>chat_bubble_outline</mat-icon>
          <p>No messages yet. Say hello!</p>
        </div>
      </div>

      <div
        *ngIf="messageContextMenu as menu"
        class="message-context-menu"
        [style.left.px]="menu.x"
        [style.top.px]="menu.y"
        (click)="$event.stopPropagation()"
        (contextmenu)="$event.preventDefault()"
      >
        <ng-container *ngIf="!menu.confirmDelete; else deleteConfirmMenu">
          <button
            *ngIf="canReplyMessage(menu.message)"
            type="button"
            class="context-menu-item"
            (click)="replyFromContextMenu()"
          >
            <mat-icon>reply</mat-icon>
            <span>Reply</span>
          </button>
          <button
            *ngIf="canEditMessage(menu.message)"
            type="button"
            class="context-menu-item"
            (click)="editFromContextMenu()"
          >
            <mat-icon>edit</mat-icon>
            <span>Edit</span>
          </button>
          <button
            *ngIf="canDeleteMessage(menu.message)"
            type="button"
            class="context-menu-item danger"
            (click)="requestDeleteFromContextMenu()"
          >
            <mat-icon>delete</mat-icon>
            <span>Delete</span>
          </button>
        </ng-container>
        <ng-template #deleteConfirmMenu>
          <div class="context-menu-confirm">
            <div class="confirm-title">Delete this message?</div>
            <div class="confirm-actions">
              <button type="button" class="confirm-cancel" (click)="closeMessageContextMenu()">Cancel</button>
              <button type="button" class="confirm-delete" (click)="confirmDeleteFromContextMenu()">Delete</button>
            </div>
          </div>
        </ng-template>
      </div>

      <app-message-input
        *ngIf="!isRemovedFromGroup"
        [conversationId]="conversationId"
        [replyTo]="replyToMessage ? getComposeReplyPreview(replyToMessage) : null"
        [enableMentions]="isGroup"
        [mentionOptions]="mentionOptions"
        (messageSent)="onSendMessage($event)"
        (messageWithFiles)="onSendWithFiles($event)"
        (replyCancelled)="clearReply()"
      ></app-message-input>
    </div>

  `, styles: [":host{--attachment-thumb-size: 180px}.chat-thread{display:flex;flex-direction:column;height:100%;background:#041322;position:relative;container-type:inline-size;--attachment-thumb-size: clamp(120px, 48cqw, 180px)}.chat-thread.drag-over{outline:2px dashed rgba(255,255,255,.45);outline-offset:-6px}.thread-drag-overlay{position:absolute;inset:8px;z-index:20;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fff;background:#1f4bd852;border:2px dashed rgba(255,255,255,.55);border-radius:14px;font-size:14px;font-weight:600}.thread-drag-overlay mat-icon{font-size:36px;width:36px;height:36px}.chat-header{display:flex;align-items:center;padding:8px 8px 8px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px;flex-shrink:0}.chat-header button mat-icon{color:#fffc}.chat-name{font-size:16px;font-weight:600;color:#fff}.header-info{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;padding:0 4px}.header-actions{display:flex;align-items:center;gap:0}.header-actions button{width:32px;height:32px;min-width:32px!important;padding:0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;--mdc-icon-button-state-layer-size: 32px}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{font-size:20px;width:20px;height:20px;line-height:20px;margin:0;display:flex;align-items:center;justify-content:center}:host ::ng-deep .hdr-btn .mat-mdc-button-touch-target{width:32px!important;height:32px!important}.messages-area{flex:1;overflow-y:auto;padding:12px;background:transparent;scrollbar-width:none;-ms-overflow-style:none}.messages-area::-webkit-scrollbar{display:none}.loading-indicator{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;color:#ffffffb3;font-size:13px}.removed-group-state{height:100%;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:32px 24px;color:#ffffffc7;box-sizing:border-box}.removed-group-state mat-icon{width:44px;height:44px;font-size:44px;color:#f87171;margin-bottom:4px}.removed-group-state h4{margin:0;color:#fff;font-size:17px;font-weight:700}.removed-group-state p{margin:0 0 8px;max-width:280px;font-size:13px;line-height:1.4;color:#ffffff9e}.removed-exit-btn{border-radius:10px;background:#ffffff2e!important;color:#fff!important;font-weight:700;padding:0 18px}.load-more-btn{align-self:center;margin-bottom:16px;font-size:12px;color:#fff}.messages-list{display:flex;flex-direction:column;gap:1px;flex:1}.date-separator{text-align:center;margin:16px 0 8px;font-size:12px;color:#ffffffb3;font-weight:500}.message-bubble-row{display:flex;flex-direction:column;max-width:88%;margin-bottom:2px}.message-bubble-row.own{align-self:flex-end;align-items:flex-end}.message-bubble-row.other{align-self:flex-start;align-items:flex-start}.sender-name{font-size:11px;font-weight:700;color:#fffffff2;margin-bottom:3px;letter-spacing:.2px;padding:0 10px;text-shadow:0 1px 3px rgba(0,0,0,.4)}.system-message-row{align-self:center;max-width:88%;margin:8px auto;text-align:center}.system-message-text{display:inline-flex;align-items:center;justify-content:center;padding:5px 11px;border-radius:999px;background:#ffffff17;border:1px solid rgba(255,255,255,.12);color:#ffffffb8;font-size:11px;line-height:1.35}.message-bubble{padding:8px 14px 7px;border-radius:14px;font-size:calc(clamp(11px,3.4cqw,13px) * var(--message-text-scale, 1));line-height:1.32;word-break:break-word;color:#f5f7ff;position:relative;display:inline-block;min-width:fit-content}.message-bubble-row.other .message-bubble{background:#0d2540;border-bottom-left-radius:5px;box-shadow:0 1px 4px #0006}.message-bubble.own-bubble{background:#0a3d62;border-bottom-right-radius:5px;box-shadow:0 1px 4px #0006}.reply-context{display:flex;align-items:center;gap:7px;margin-bottom:7px;padding:7px 9px;border-radius:10px;background:#ffffff14;border-left:3px solid rgba(127,180,255,.78);max-width:min(68cqw,420px)}.reply-context mat-icon{color:#bfdbfe;font-size:16px;width:16px;height:16px;flex-shrink:0}.reply-context div{min-width:0}.reply-context span{display:block;color:#bfdbfe;font-size:11px;font-weight:700;margin-bottom:2px}.reply-context p{margin:0;color:#ffffffc7;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.text-content{white-space:pre-wrap;tab-size:4}.text-content.preformatted-text{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.45;overflow-x:auto;max-width:min(72cqw,520px);scrollbar-width:none;-ms-overflow-style:none}.text-content.preformatted-text::-webkit-scrollbar{display:none}.inline-edit-wrap{width:min(76cqw,520px);min-width:min(56cqw,260px)}.inline-edit-textarea{width:100%;min-height:72px;max-height:220px;box-sizing:border-box;border:1px solid rgba(255,255,255,.28);border-radius:10px;outline:none;resize:vertical;padding:9px 10px;background:#ffffff1a;color:#fff;font:inherit;line-height:1.35;white-space:pre-wrap}.inline-edit-textarea:focus{border-color:#bfdbfee6;box-shadow:0 0 0 2px #7fb4ff2e}.inline-edit-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}.inline-edit-cancel,.inline-edit-save{border:0;border-radius:8px;padding:6px 10px;color:#f8fafc;cursor:pointer;font-size:12px;font-weight:700}.inline-edit-cancel{background:#ffffff1f}.inline-edit-save{background:#2563eb}.inline-edit-save:disabled{cursor:not-allowed;opacity:.45}.attachment-caption{margin-top:8px;width:var(--attachment-thumb-size);max-width:var(--attachment-thumb-size);box-sizing:border-box}.attachment-caption .text-content{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}.attachment-render-block{width:100%;max-width:100%}.code-message-wrap{position:relative;max-width:min(76cqw,560px);border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.14);background:#061827}.render-copy-btn{position:absolute;top:6px;right:6px;z-index:2;width:26px;height:26px;border:none;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;padding:0;background:#071d30d1;color:#ffffffc7;cursor:pointer;opacity:0;transition:opacity .12s,background .12s,color .12s}.code-message-wrap:hover .render-copy-btn,.table-message-wrap:hover .render-copy-btn,.md-message-wrap:hover .render-copy-btn,.render-copy-btn:focus{opacity:1}.render-copy-btn:hover{background:#7fb4ff38;color:#fff}.render-copy-btn mat-icon{font-size:16px;width:16px;height:16px;line-height:16px}.code-message{margin:0;padding:12px 42px 28px 12px;overflow-x:auto;color:#dbeafe;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.45;white-space:pre;tab-size:2;scrollbar-width:none;-ms-overflow-style:none}.code-message::-webkit-scrollbar{display:none}.code-language{position:absolute;right:8px;bottom:6px;padding:2px 7px;border-radius:999px;background:#7fb4ff29;color:#bfdbfe;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}.md-language{position:absolute;right:8px;bottom:6px;padding:2px 7px;border-radius:999px;background:#86efac24;color:#bbf7d0;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}:host ::ng-deep .code-token-keyword{color:#93c5fd;font-weight:700}:host ::ng-deep .code-token-string{color:#86efac}:host ::ng-deep .code-token-number{color:#fbbf24}:host ::ng-deep .code-token-comment{color:#94a3b8;font-style:italic}:host ::ng-deep .code-token-function{color:#c4b5fd}.table-message-wrap{position:relative;max-width:min(76cqw,560px);overflow-x:auto;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:#ffffff0a;scrollbar-width:none;-ms-overflow-style:none}.table-message-wrap::-webkit-scrollbar{display:none}.pasted-table{border-collapse:collapse;min-width:100%;font-size:calc(clamp(10px,3.1cqw,12px) * var(--code-text-scale, 1));line-height:1.35;color:#f5f7ff}.pasted-table th,.pasted-table td{padding:6px 9px;border-right:1px solid rgba(255,255,255,.12);border-bottom:1px solid rgba(255,255,255,.12);text-align:left;white-space:pre-wrap;vertical-align:top}.pasted-table th{background:#ffffff1a;font-weight:700}.pasted-table tr:last-child td,.pasted-table tr:last-child th{border-bottom:none}.pasted-table th:last-child,.pasted-table td:last-child{border-right:none}.md-message-wrap{position:relative;max-width:min(76cqw,560px);overflow-x:auto;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#ffffff0d;scrollbar-width:none;-ms-overflow-style:none}.md-message-wrap::-webkit-scrollbar{display:none}.md-message{padding:10px 42px 28px 12px;color:#f5f7ff;font-size:calc(clamp(11px,3.4cqw,13px) * var(--message-text-scale, 1));line-height:1.45;overflow-wrap:anywhere}:host ::ng-deep .md-message h1,:host ::ng-deep .md-message h2,:host ::ng-deep .md-message h3{margin:8px 0 6px;color:#fff;line-height:1.25}:host ::ng-deep .md-message h1{font-size:18px}:host ::ng-deep .md-message h2{font-size:16px}:host ::ng-deep .md-message h3{font-size:14px}:host ::ng-deep .md-message p{margin:6px 0}:host ::ng-deep .md-message ul,:host ::ng-deep .md-message ol{margin:6px 0;padding-left:20px}:host ::ng-deep .md-message blockquote{margin:8px 0;padding-left:10px;border-left:3px solid rgba(127,180,255,.55);color:#ffffffc7}:host ::ng-deep .md-message code{padding:1px 5px;border-radius:5px;background:#00000040;color:#bfdbfe;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,monospace;font-size:12px}:host ::ng-deep .md-message pre{margin:8px 0;padding:9px;border-radius:8px;overflow-x:auto;background:#061827;scrollbar-width:none;-ms-overflow-style:none}:host ::ng-deep .md-message pre::-webkit-scrollbar{display:none}:host ::ng-deep .md-message pre code{padding:0;background:transparent;color:#dbeafe;white-space:pre}.image-message{line-height:0}.media-wrapper{position:relative;display:inline-block;line-height:0;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);overflow:hidden;border-radius:10px;background:#ffffff14}.media-img{width:100%;height:100%;border-radius:inherit;display:block;cursor:zoom-in;object-fit:cover}.attachment-actions{position:absolute;right:6px;top:6px;display:flex;gap:4px;opacity:0;transition:opacity .12s ease;pointer-events:none}.media-wrapper:hover .attachment-actions{opacity:1;pointer-events:auto}.attachment-action-btn,.file-download-btn{border:none;border-radius:999px;background:#071d30d1;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.attachment-action-btn{width:28px;height:28px}.attachment-action-btn mat-icon{font-size:17px;width:17px;height:17px}.media-video{max-width:240px;max-height:260px;border-radius:10px;display:block;background:#000}.video-message{display:flex;flex-direction:column;gap:6px}.video-download{color:#ffffffc7;font-size:12px;text-decoration:underline;text-underline-offset:2px}.media-placeholder{display:flex;align-items:center;justify-content:center;gap:8px;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);border-radius:10px;background:#ffffff14;color:#fff9;font-size:11px}.media-load-label{font-size:11px;color:#fff9}.attachments-list{display:flex;flex-direction:column;gap:8px;max-width:100%}.attachment-item{max-width:100%}.file-message{display:flex;align-items:center;gap:8px;padding:4px 0}.attachment-thumb.file-message{position:relative;width:var(--attachment-thumb-size);height:var(--attachment-thumb-size);padding:12px;border-radius:10px;background:#ffffff14;flex-direction:column;justify-content:center;box-sizing:border-box;overflow:hidden}.file-download{display:inline-flex;align-items:center;gap:8px;color:#fff;text-decoration:none;max-width:240px}.file-msg-icon{font-size:42px;width:42px;height:42px;color:#fffc;flex-shrink:0}.file-msg-name{font-size:13px;color:#fff;line-height:1.2;max-width:100%;overflow:hidden;text-align:center;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;word-break:break-word}.file-download-icon{font-size:18px;width:18px;height:18px;color:#ffffffb3;flex-shrink:0}.file-download-btn{width:24px;height:24px;flex-shrink:0;position:absolute;right:6px;top:6px}.file-download-link{border:none;border-radius:999px;background:#ffffff29;color:#fff;cursor:pointer;font-size:11px;padding:4px 10px;margin-top:4px}.message-meta{display:flex;align-items:center;gap:4px;margin-top:3px}.msg-time{font-size:10px;color:#dae0faa8}.message-bubble-row.other .msg-time{color:#d8dff694}.edited-label{font-size:10px;font-style:italic;color:#dae0fa9e}.read-icon{font-size:14px;width:14px;height:14px;opacity:.7}.read-icon.read{color:#60a5fa;opacity:1}.read-icon.unread{color:#dae0fa80;opacity:1}.reply-message-btn{position:absolute;right:-10px;bottom:-10px;width:24px;height:24px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:#071d30;color:#ffffffc7;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;opacity:0;transform:scale(.92);transition:opacity .12s,transform .12s,background .12s,color .12s;z-index:3}.message-bubble:hover .reply-message-btn,.reply-message-btn:focus{opacity:1;transform:scale(1)}.reply-message-btn:hover{background:#7fb4ff38;color:#fff}.reply-message-btn mat-icon{font-size:15px;width:15px;height:15px;line-height:15px}.quick-reactions{position:absolute;top:-18px;right:0;display:flex;align-items:center;gap:4px;padding:3px 5px;background:#071d30;border:1px solid rgba(255,255,255,.14);border-radius:999px;box-shadow:0 6px 14px #00000047;z-index:4}.message-bubble-row.other .quick-reactions{left:0;right:auto}.message-bubble-row.own .quick-reactions{left:auto;right:0}.quick-emoji-btn{width:20px;height:20px;border:none;border-radius:999px;background:transparent;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1;cursor:pointer;padding:0;transition:transform .12s ease,background .12s ease}.quick-emoji-btn:hover{background:#ffffff2e;transform:scale(1.14)}.reactions-row{display:flex;flex-wrap:wrap;gap:3px;margin-top:5px}.reaction-chip{background:#ffffff14;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:2px 7px;font-size:11px;color:#f2f6ff;cursor:pointer;transition:all .2s;display:inline-flex;align-items:center;gap:3px;max-width:180px}.reaction-chip:hover{background:#ffffff40;transform:scale(1.05)}.reaction-chip.own-reaction{background:#2a5bff4d;border-color:#2a5bff80}.empty-chat{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;color:#9ca3af}.empty-chat mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:8px}.empty-chat p{font-size:14px;margin:0}.message-context-menu{position:absolute;z-index:10000;min-width:150px;padding:6px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:#07111efa;box-shadow:0 18px 45px #00000061;color:#f8fafc}.context-menu-item{width:100%;border:0;border-radius:9px;padding:9px 10px;background:transparent;color:inherit;display:flex;align-items:center;gap:9px;cursor:pointer;font-size:13px;text-align:left}.context-menu-item:hover{background:#ffffff17}.context-menu-item mat-icon{font-size:17px;width:17px;height:17px}.context-menu-item.danger{color:#fecaca}.context-menu-confirm{padding:8px;width:190px}.confirm-title{color:#f8fafc;font-size:13px;font-weight:600;margin-bottom:10px}.confirm-actions{display:flex;justify-content:flex-end;gap:8px}.confirm-cancel,.confirm-delete{border:0;border-radius:8px;padding:7px 10px;color:#f8fafc;cursor:pointer;font-size:12px}.confirm-cancel{background:#ffffff1f}.confirm-delete{background:#dc2626}.ticket-ref-link{border:0;padding:0;background:transparent;color:#7dd3fc;font:inherit;text-decoration:underline;cursor:pointer}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: MessagingApiService }, { type: AuthService }, { type: MessagingFileService }, { type: i0.ChangeDetectorRef }, { type: i5$1.DomSanitizer }], propDecorators: { scrollContainer: [{
                type: ViewChild,
                args: ['scrollContainer']
            }], threadRoot: [{
                type: ViewChild,
                args: ['threadRoot']
            }], inlineEditTextareas: [{
                type: ViewChildren,
                args: ['inlineEditTextarea']
            }], messageInput: [{
                type: ViewChild,
                args: [MessageInputComponent]
            }], lightboxOpen: [{
                type: Output
            }] } });

class NewConversationComponent {
    store;
    contacts = [];
    searchQuery = '';
    sub;
    constructor(store) {
        this.store = store;
    }
    ngOnInit() {
        this.store.loadVisibleContacts();
        this.sub = this.store.visibleContacts.subscribe((c) => (this.contacts = c));
    }
    ngOnDestroy() {
        this.sub?.unsubscribe();
    }
    get filteredContacts() {
        if (!this.searchQuery.trim())
            return this.contacts;
        const q = this.searchQuery.toLowerCase();
        return this.contacts.filter((c) => this.getDisplayName(c).toLowerCase().includes(q) ||
            (c.company_name || '').toLowerCase().includes(q) ||
            (c.email || '').toLowerCase().includes(q));
    }
    getDisplayName(contact) {
        return getContactDisplayName(contact);
    }
    selectContact(contact) {
        const displayName = this.getDisplayName(contact);
        this.store.openDirectConversation(contact.contact_id, displayName);
    }
    goBack() {
        this.store.setView('inbox');
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: NewConversationComponent, deps: [{ token: MessagingStoreService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: NewConversationComponent, isStandalone: true, selector: "app-new-conversation", ngImport: i0, template: `
    <div class="new-conv-container">
      <div class="header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <h3>New Message</h3>
      </div>

      <div class="search-bar">
        <mat-icon class="search-icon">search</mat-icon>
        <input
          type="text"
          [(ngModel)]="searchQuery"
          placeholder="Search contacts..."
          class="search-input"
        />
      </div>

      <div class="contacts-list">
        <div
          *ngFor="let contact of filteredContacts"
          class="contact-item"
          matRipple
          (click)="selectContact(contact)"
        >
          <div class="contact-avatar">
            <mat-icon>person</mat-icon>
          </div>
          <div class="contact-info">
            <span class="contact-name">{{ getDisplayName(contact) }}</span>
            <span class="contact-company">{{ contact.company_name }}</span>
          </div>
        </div>

        <div *ngIf="filteredContacts.length === 0" class="empty-state">
          <mat-icon>person_search</mat-icon>
          <p>{{ searchQuery ? 'No contacts found' : 'No visible contacts' }}</p>
        </div>
      </div>
    </div>
  `, isInline: true, styles: [".new-conv-container{display:flex;flex-direction:column;height:100%}.header{display:flex;align-items:center;padding:12px 8px 12px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px}.header h3{margin:0;font-size:18px;font-weight:600;color:#fff}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{color:#fffc}.search-bar{display:flex;align-items:center;margin:12px 16px;padding:8px 12px;background:#ffffff26;border-radius:10px}.search-icon{color:#fff9;font-size:20px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.contacts-list{flex:1;overflow-y:auto}.contact-item{display:flex;align-items:center;padding:10px 16px;cursor:pointer;transition:background .15s;gap:12px}.contact-item:hover{background:#ffffff1a}.contact-avatar{width:40px;height:40px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.contact-avatar mat-icon{color:#ffffffb3}.contact-info{display:flex;flex-direction:column}.contact-name{font-weight:500;font-size:14px;color:#fff}.contact-company{font-size:12px;color:#ffffffb3}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#fff9}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{font-size:14px;margin:0}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatRippleModule }, { kind: "directive", type: i7.MatRipple, selector: "[mat-ripple], [matRipple]", inputs: ["matRippleColor", "matRippleUnbounded", "matRippleCentered", "matRippleRadius", "matRippleAnimation", "matRippleDisabled", "matRippleTrigger"], exportAs: ["matRipple"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: NewConversationComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-new-conversation', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatRippleModule, MatTooltipModule], template: `
    <div class="new-conv-container">
      <div class="header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <h3>New Message</h3>
      </div>

      <div class="search-bar">
        <mat-icon class="search-icon">search</mat-icon>
        <input
          type="text"
          [(ngModel)]="searchQuery"
          placeholder="Search contacts..."
          class="search-input"
        />
      </div>

      <div class="contacts-list">
        <div
          *ngFor="let contact of filteredContacts"
          class="contact-item"
          matRipple
          (click)="selectContact(contact)"
        >
          <div class="contact-avatar">
            <mat-icon>person</mat-icon>
          </div>
          <div class="contact-info">
            <span class="contact-name">{{ getDisplayName(contact) }}</span>
            <span class="contact-company">{{ contact.company_name }}</span>
          </div>
        </div>

        <div *ngIf="filteredContacts.length === 0" class="empty-state">
          <mat-icon>person_search</mat-icon>
          <p>{{ searchQuery ? 'No contacts found' : 'No visible contacts' }}</p>
        </div>
      </div>
    </div>
  `, styles: [".new-conv-container{display:flex;flex-direction:column;height:100%}.header{display:flex;align-items:center;padding:12px 8px 12px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px}.header h3{margin:0;font-size:18px;font-weight:600;color:#fff}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{color:#fffc}.search-bar{display:flex;align-items:center;margin:12px 16px;padding:8px 12px;background:#ffffff26;border-radius:10px}.search-icon{color:#fff9;font-size:20px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#fff9}.contacts-list{flex:1;overflow-y:auto}.contact-item{display:flex;align-items:center;padding:10px 16px;cursor:pointer;transition:background .15s;gap:12px}.contact-item:hover{background:#ffffff1a}.contact-avatar{width:40px;height:40px;border-radius:50%;background:#0d2540;display:flex;align-items:center;justify-content:center;flex-shrink:0}.contact-avatar mat-icon{color:#ffffffb3}.contact-info{display:flex;flex-direction:column}.contact-name{font-weight:500;font-size:14px;color:#fff}.contact-company{font-size:12px;color:#ffffffb3}.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;color:#fff9}.empty-state mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px}.empty-state p{font-size:14px;margin:0}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }] });

class GroupManagerComponent {
    store;
    api;
    auth;
    contacts = [];
    selectedContacts = [];
    currentMembers = [];
    groupName = '';
    originalGroupName = '';
    searchQuery = '';
    isEditMode = false;
    isProjectGroup = false;
    isProjectSubgroup = false;
    isProjectSubgroupCreate = false;
    projectDbGid;
    projectGid;
    parentConversationId;
    subgroupSubject = '';
    originalSubgroupSubject = '';
    editingConversationId = null;
    creatorContactId = null;
    loadingMembers = false;
    creatingGroup = false;
    deletingGroup = false;
    showDeleteConfirm = false;
    subs = [];
    constructor(store, api, auth) {
        this.store = store;
        this.api = api;
        this.auth = auth;
    }
    ngOnInit() {
        this.creatorContactId = this.auth.contactId;
        this.store.loadVisibleContacts();
        this.subs.push(this.store.visibleContacts.subscribe((c) => {
            if (!this.isProjectGroup)
                this.contacts = c;
        }));
        this.subs.push(this.store.groupSettings.subscribe((settings) => {
            if (settings) {
                this.isProjectSubgroupCreate = !!settings.isProjectSubgroupCreate;
                this.isEditMode = !this.isProjectSubgroupCreate;
                this.editingConversationId = this.isProjectSubgroupCreate ? null : settings.conversationId;
                this.groupName = settings.name;
                this.originalGroupName = settings.name;
                this.isProjectGroup = !!settings.isProject;
                this.isProjectSubgroup = !!settings.isProjectSubgroup;
                this.projectDbGid = settings.dbGid;
                this.projectGid = settings.projectGid;
                this.parentConversationId = settings.parentConversationId || settings.conversationId;
                this.subgroupSubject = settings.subject || '';
                this.originalSubgroupSubject = settings.subject || '';
                this.selectedContacts = [];
                this.currentMembers = [];
                this.showDeleteConfirm = false;
                if (this.isEditMode) {
                    this.loadCurrentMembers(settings.conversationId);
                }
                this.loadProjectEligibleContacts();
            }
            else {
                this.isEditMode = false;
                this.isProjectGroup = false;
                this.isProjectSubgroup = false;
                this.isProjectSubgroupCreate = false;
                this.projectDbGid = undefined;
                this.projectGid = undefined;
                this.parentConversationId = undefined;
                this.editingConversationId = null;
                this.groupName = '';
                this.originalGroupName = '';
                this.subgroupSubject = '';
                this.originalSubgroupSubject = '';
                this.selectedContacts = [];
                this.currentMembers = [];
                this.showDeleteConfirm = false;
            }
        }));
    }
    ngOnDestroy() {
        this.subs.forEach((s) => s.unsubscribe());
    }
    loadCurrentMembers(conversationId) {
        this.loadingMembers = true;
        this.api.getConversationParticipants(conversationId).subscribe({
            next: (members) => {
                this.currentMembers = members;
                this.loadingMembers = false;
                if (this.isEditMode && !this.currentUserIsAdmin) {
                    this.selectedContacts = [];
                }
            },
            error: () => {
                this.loadingMembers = false;
            },
        });
    }
    loadProjectEligibleContacts() {
        if (!this.isProjectGroup)
            return;
        this.contacts = [];
        if (!this.projectDbGid || !this.projectGid)
            return;
        this.api.getEligibleProjectUsers(this.projectDbGid, this.projectGid).subscribe({
            next: (response) => {
                this.contacts = response.users || [];
            },
            error: () => {
                this.contacts = [];
            },
        });
    }
    get filteredContacts() {
        const alreadyInGroup = new Set(this.currentMembers.map((m) => m.contact_id));
        let list = this.contacts.filter((c) => c.contact_id !== this.creatorContactId && !alreadyInGroup.has(c.contact_id));
        if (this.searchQuery.trim()) {
            const q = this.searchQuery.toLowerCase();
            list = list.filter((c) => this.getDisplayName(c).toLowerCase().includes(q) ||
                (c.company_name || '').toLowerCase().includes(q));
        }
        return list;
    }
    getDisplayName(contact) {
        return getContactDisplayName(contact);
    }
    getMemberName(member) {
        return member.username || member.email || `Contact ${member.contact_id}`;
    }
    isAdminMember(member) {
        return member.is_admin === true ||
            member.is_admin === 'true' ||
            member.is_admin === 'True' ||
            String(member.role || '').toLowerCase() === 'admin';
    }
    get currentUserIsAdmin() {
        if (!this.creatorContactId)
            return false;
        const me = this.currentMembers.find((m) => String(m.contact_id) === String(this.creatorContactId));
        return !!me && this.isAdminMember(me);
    }
    get canManageMembers() {
        return !this.isEditMode || this.currentUserIsAdmin;
    }
    get isProjectNameLocked() {
        return this.isProjectGroup && !this.isProjectSubgroup;
    }
    get pageTitle() {
        if (this.isProjectSubgroupCreate)
            return 'Create Subgroup';
        if (this.isProjectSubgroup)
            return 'Subgroup Settings';
        return this.isEditMode ? 'Group Settings' : 'Create Group';
    }
    get createButtonLabel() {
        const count = this.selectedContacts.length + 1;
        return this.isProjectSubgroup
            ? `Create Subgroup (${count} member${count === 1 ? '' : 's'})`
            : `Create Group (${count} members)`;
    }
    get canRenameGroup() {
        return this.isEditMode && this.currentUserIsAdmin && !this.isProjectNameLocked;
    }
    canRemoveMember(member) {
        return this.canManageMembers && String(member.contact_id) !== String(this.creatorContactId);
    }
    get canSubmit() {
        if (this.creatingGroup)
            return false;
        if (!this.groupName.trim())
            return false;
        if (this.isEditMode) {
            if (!this.canManageMembers)
                return false;
            const renamed = this.canRenameGroup && this.groupName.trim() !== this.originalGroupName;
            const subjectChanged = this.isProjectSubgroup && this.subgroupSubject.trim() !== this.originalSubgroupSubject;
            return renamed || subjectChanged || this.selectedContacts.length > 0;
        }
        return this.isProjectSubgroup || this.selectedContacts.length >= 1;
    }
    isSelected(contact) {
        return this.selectedContacts.some((c) => c.contact_id === contact.contact_id);
    }
    toggleContact(contact) {
        if (this.isEditMode && !this.canManageMembers)
            return;
        if (this.isSelected(contact)) {
            this.removeContact(contact);
        }
        else {
            this.selectedContacts = [...this.selectedContacts, contact];
        }
    }
    removeContact(contact) {
        this.selectedContacts = this.selectedContacts.filter((c) => c.contact_id !== contact.contact_id);
    }
    removeMember(member) {
        if (!this.editingConversationId || !this.canRemoveMember(member))
            return;
        if (confirm(`Remove ${this.getMemberName(member)} from this group?`)) {
            this.store.manageGroup('remove', this.editingConversationId, undefined, [member.contact_id], {
                success: () => {
                    this.currentMembers = this.currentMembers.filter(m => m.contact_id !== member.contact_id);
                },
            });
        }
    }
    setAdmin(member, isAdmin) {
        if (!this.editingConversationId || !this.canManageMembers)
            return;
        if (String(member.contact_id) === String(this.creatorContactId))
            return;
        this.store.setGroupAdmin(this.editingConversationId, member.contact_id, isAdmin, {
            success: () => {
                this.currentMembers = this.currentMembers.map((m) => String(m.contact_id) === String(member.contact_id)
                    ? { ...m, role: isAdmin ? 'admin' : 'member', is_admin: isAdmin }
                    : m);
            },
        });
    }
    onSubmit() {
        if (!this.canSubmit)
            return;
        if (this.isEditMode && this.editingConversationId) {
            const renamed = this.canRenameGroup && this.groupName.trim() !== this.originalGroupName;
            const subjectChanged = this.isProjectSubgroup && this.subgroupSubject.trim() !== this.originalSubgroupSubject;
            if (this.isProjectSubgroup && (renamed || subjectChanged)) {
                this.store.updateProjectSubgroup(this.editingConversationId, this.groupName.trim(), this.subgroupSubject.trim() || null);
            }
            else if (renamed) {
                this.store.manageGroup('rename', this.editingConversationId, this.groupName.trim());
            }
            if (this.canManageMembers && this.selectedContacts.length > 0) {
                const ids = this.selectedContacts.map((c) => c.contact_id);
                this.store.manageGroup('add', this.editingConversationId, undefined, ids);
            }
            this.store.clearGroupSettings();
            this.store.setView('chat');
        }
        else {
            this.creatingGroup = true;
            const ids = this.selectedContacts.map((c) => c.contact_id);
            if (this.isProjectSubgroup && this.parentConversationId) {
                this.store.createProjectSubgroup(this.parentConversationId, this.groupName.trim(), this.subgroupSubject.trim() || null, ids, {
                    error: () => {
                        this.creatingGroup = false;
                    },
                });
                return;
            }
            this.store.createGroupConversation(ids, this.groupName.trim(), {
                error: () => {
                    this.creatingGroup = false;
                },
            });
        }
    }
    requestDeleteGroup() {
        if (!this.editingConversationId || this.deletingGroup)
            return;
        this.showDeleteConfirm = true;
    }
    cancelDeleteGroup() {
        if (this.deletingGroup)
            return;
        this.showDeleteConfirm = false;
    }
    confirmDeleteGroup() {
        if (this.editingConversationId && !this.deletingGroup) {
            this.deletingGroup = true;
            this.store.deleteGroup(this.editingConversationId, {
                error: () => {
                    this.deletingGroup = false;
                    this.showDeleteConfirm = false;
                },
            });
        }
    }
    goBack() {
        if (this.isEditMode) {
            this.store.clearGroupSettings();
            this.store.setView('chat');
        }
        else if (this.isProjectSubgroupCreate) {
            this.store.clearGroupSettings();
            this.store.setView('inbox');
        }
        else {
            this.store.setView('inbox');
        }
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: GroupManagerComponent, deps: [{ token: MessagingStoreService }, { token: MessagingApiService }, { token: AuthService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: GroupManagerComponent, isStandalone: true, selector: "app-group-manager", ngImport: i0, template: `
    <div class="group-manager">
      <div class="header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <h3>{{ pageTitle }}</h3>
      </div>

      <div class="scrollable">
        <div class="form-section">
          <label class="field-label">{{ isProjectSubgroup ? 'Subgroup Name' : 'Group Name' }}</label>
          <input
            type="text"
            [(ngModel)]="groupName"
            [placeholder]="isProjectSubgroup ? 'Enter subgroup name...' : 'Enter group name...'"
            class="text-field"
            [readonly]="isProjectNameLocked || (isEditMode && !canManageMembers)"
            [class.readonly]="isProjectNameLocked || (isEditMode && !canManageMembers)"
          />
          <div *ngIf="isProjectNameLocked" class="field-note">Project group names are locked to the GIS project name.</div>
        </div>

        <div *ngIf="isProjectSubgroup" class="form-section">
          <label class="field-label">Subject</label>
          <textarea
            [(ngModel)]="subgroupSubject"
            placeholder="Optional subgroup subject..."
            class="text-field subject-field"
            [readonly]="isEditMode && !canManageMembers"
            [class.readonly]="isEditMode && !canManageMembers"
            rows="3"
          ></textarea>
        </div>

        <ng-container *ngIf="isEditMode">
          <div class="form-section section-gap">
            <label class="field-label">Current Members</label>
            <div *ngIf="loadingMembers" class="loading-row">
              <mat-spinner diameter="18"></mat-spinner>
              <span>Loading members...</span>
            </div>
            <div *ngIf="!loadingMembers" class="members-list">
              <div *ngFor="let m of currentMembers" class="member-row">
                <div class="member-avatar"><mat-icon>person</mat-icon></div>
                <div class="member-info">
                  <span class="member-name">
                    {{ getMemberName(m) }}{{ m.contact_id === creatorContactId ? ' (you)' : '' }}
                    <span *ngIf="isAdminMember(m)" class="admin-badge">Admin</span>
                  </span>
                  <span class="member-sub">{{ m.company || m.email }}</span>
                </div>
                <button 
                  *ngIf="canManageMembers && m.contact_id !== creatorContactId"
                  mat-icon-button
                  class="admin-member-btn"
                  (click)="setAdmin(m, !isAdminMember(m))"
                  [matTooltip]="isAdminMember(m) ? 'Remove admin' : 'Make admin'"
                  matTooltipPosition="left"
                >
                  <mat-icon>{{ isAdminMember(m) ? 'shield' : 'admin_panel_settings' }}</mat-icon>
                </button>
                <button 
                  *ngIf="canRemoveMember(m)" 
                  mat-icon-button 
                  class="remove-member-btn"
                  (click)="removeMember(m)"
                  matTooltip="Remove from group"
                  matTooltipPosition="left"
                >
                  <mat-icon>person_remove</mat-icon>
                </button>
              </div>
              <div *ngIf="currentMembers.length === 0" class="empty-members">No members found</div>
            </div>
          </div>

          <div *ngIf="canManageMembers" class="form-section section-gap">
            <label class="field-label">Add Members</label>
            <div class="search-bar">
              <mat-icon class="search-icon">search</mat-icon>
              <input type="text" [(ngModel)]="searchQuery" placeholder="Search contacts..." class="search-input" />
            </div>
          </div>
        </ng-container>

        <ng-container *ngIf="!isEditMode">
          <div class="form-section section-gap">
            <label class="field-label">{{ isProjectSubgroup ? 'Add Members (optional)' : 'Add Members (min 1 other person)' }}</label>
            <div class="search-bar">
              <mat-icon class="search-icon">search</mat-icon>
              <input type="text" [(ngModel)]="searchQuery" placeholder="Search contacts..." class="search-input" />
            </div>
          </div>
        </ng-container>

        <div *ngIf="selectedContacts.length > 0 && (!isEditMode || canManageMembers)" class="selected-chips">
          <div *ngFor="let c of selectedContacts" class="chip">
            <span>{{ getDisplayName(c) }}</span>
            <button mat-icon-button class="chip-remove" (click)="removeContact(c)">
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>

        <div *ngIf="!isEditMode || canManageMembers" class="contacts-list">
          <div
            *ngFor="let contact of filteredContacts"
            class="contact-item"
            matRipple
            [class.selected]="isSelected(contact)"
            (click)="toggleContact(contact)"
          >
            <div class="contact-avatar">
              <mat-icon>person</mat-icon>
            </div>
            <div class="contact-info">
              <span class="contact-name">{{ getDisplayName(contact) }}</span>
              <span class="contact-company">{{ contact.company_name }}</span>
            </div>
            <mat-icon *ngIf="isSelected(contact)" class="check-icon">check_circle</mat-icon>
          </div>
        </div>
      </div>

      <div class="action-bar">
        <button
          *ngIf="!isEditMode || canManageMembers"
          mat-raised-button
          [disabled]="!canSubmit"
          (click)="onSubmit()"
          class="create-btn"
        >
          <mat-icon>{{ isEditMode ? 'save' : 'group_add' }}</mat-icon>
          <ng-container *ngIf="!isEditMode && !creatingGroup">{{ createButtonLabel }}</ng-container>
          <ng-container *ngIf="!isEditMode && creatingGroup">{{ isProjectSubgroup ? 'Creating subgroup...' : 'Creating group...' }}</ng-container>
          <ng-container *ngIf="isEditMode">Save Changes</ng-container>
        </button>
        <button
          *ngIf="isEditMode"
          mat-stroked-button
          class="delete-btn"
          [disabled]="deletingGroup"
          (click)="requestDeleteGroup()"
        >
          <mat-icon>logout</mat-icon>
          {{ deletingGroup ? 'Exiting group...' : 'Exit Group' }}
        </button>
      </div>

      <div *ngIf="showDeleteConfirm" class="confirm-overlay">
        <div class="confirm-card">
          <div class="confirm-icon">
            <mat-icon>warning</mat-icon>
          </div>
          <div class="confirm-copy">
            <h4>Exit group?</h4>
            <p>Are you sure you want to exit "{{ groupName.trim() || 'this group' }}"?</p>
          </div>
          <div class="confirm-actions">
            <button mat-stroked-button class="confirm-cancel" [disabled]="deletingGroup" (click)="cancelDeleteGroup()">
              Cancel
            </button>
            <button mat-raised-button class="confirm-delete" [disabled]="deletingGroup" (click)="confirmDeleteGroup()">
              <mat-icon>logout</mat-icon>
              {{ deletingGroup ? 'Exiting...' : 'Exit Group' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `, isInline: true, styles: [".group-manager{display:flex;flex-direction:column;height:100%;position:relative}.header{display:flex;align-items:center;padding:12px 8px 12px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px;flex-shrink:0}.header h3{margin:0;font-size:18px;font-weight:600;color:#fff}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{color:#fffc}.scrollable{flex:1;overflow-y:auto}.form-section{padding:12px 16px 0}.section-gap{padding-top:16px}.field-label{display:block;font-size:12px;font-weight:600;color:#ffffffb3;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px}.text-field{width:100%;padding:10px 12px;border:1px solid rgba(255,255,255,.25);border-radius:8px;font-size:14px;color:#fff;background:#ffffff1a;outline:none;transition:border-color .2s;box-sizing:border-box}.text-field:focus{border-color:#ffffff80}.text-field::placeholder{color:#ffffff80}.subject-field{min-height:74px;resize:vertical;font-family:inherit;line-height:1.4}.text-field.readonly{cursor:not-allowed;color:#ffffffbf;background:#ffffff0f;border-color:#ffffff29}.field-note{margin-top:6px;font-size:12px;color:#ffffff8c}.loading-row{display:flex;align-items:center;gap:8px;color:#fff9;font-size:13px;padding:8px 0}.members-list{border-radius:8px;overflow:hidden}.member-row{display:flex;align-items:center;padding:8px 12px;gap:10px;background:#ffffff12;border-bottom:1px solid rgba(255,255,255,.06)}.member-row:last-child{border-bottom:none}.member-avatar{width:30px;height:30px;border-radius:50%;background:#fff3;display:flex;align-items:center;justify-content:center;flex-shrink:0}.member-avatar mat-icon{color:#fff;font-size:18px}.member-info{display:flex;flex-direction:column;flex:1;min-width:0}.member-name{font-size:13px;font-weight:500;color:#fff}.admin-badge{display:inline-flex;align-items:center;margin-left:6px;padding:1px 6px;border-radius:999px;color:#bfdbfe;background:#2563eb38;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.member-sub{font-size:11px;color:#ffffff80}.remove-member-btn{color:#fff9!important}.admin-member-btn{color:#93c5fdf2!important}.remove-member-btn:hover{color:#f87171!important;background:#f871711a!important}.empty-members{font-size:13px;color:#ffffff80;padding:8px 0}.search-bar{display:flex;align-items:center;padding:8px 12px;background:#ffffff1a;border-radius:10px}.search-icon{color:#fff9;font-size:20px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#ffffff80}.selected-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 16px}.chip{display:flex;align-items:center;background:#fff3;color:#fff;border-radius:16px;padding:4px 6px 4px 12px;font-size:12px;font-weight:500}.chip-remove{width:20px!important;height:20px!important;line-height:20px!important}.chip-remove mat-icon{font-size:14px;width:14px;height:14px;color:#fffc}.contacts-list{padding-top:4px}.contact-item{display:flex;align-items:center;padding:10px 16px;cursor:pointer;transition:background .15s;gap:12px}.contact-item:hover{background:#ffffff14}.contact-item.selected{background:#ffffff26}.contact-avatar{width:36px;height:36px;border-radius:50%;background:#fff3;display:flex;align-items:center;justify-content:center;flex-shrink:0}.contact-avatar mat-icon{color:#fff;font-size:20px}.contact-info{flex:1;display:flex;flex-direction:column}.contact-name{font-weight:500;font-size:14px;color:#fff}.contact-company{font-size:12px;color:#fff9}.check-icon{color:#22c55e;font-size:22px}.action-bar{padding:12px 16px;border-top:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:8px;flex-shrink:0}.create-btn{width:100%;background:#fff3!important;color:#fff!important;border-radius:10px;font-weight:600}.create-btn:disabled{opacity:.5}.create-btn mat-icon{margin-right:8px}.delete-btn{width:100%;color:#f87171!important;border-color:#f8717166!important;border-radius:10px;font-weight:600}.delete-btn mat-icon{margin-right:8px}.confirm-overlay{position:absolute;inset:0;z-index:10;display:flex;align-items:flex-end;padding:16px;background:#0413229e;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);box-sizing:border-box}.confirm-card{width:100%;padding:16px;border-radius:14px;background:#0c1f35;border:1px solid rgba(255,255,255,.14);box-shadow:0 16px 40px #00000073;color:#fff}.confirm-icon{width:36px;height:36px;border-radius:50%;background:#f8717124;display:flex;align-items:center;justify-content:center;margin-bottom:10px}.confirm-icon mat-icon{color:#f87171}.confirm-copy h4{margin:0 0 6px;font-size:16px;font-weight:700}.confirm-copy p{margin:0;color:#ffffffb3;font-size:13px;line-height:1.4}.confirm-actions{display:flex;gap:8px;margin-top:16px}.confirm-cancel,.confirm-delete{flex:1;border-radius:10px;font-weight:600}.confirm-cancel{color:#fff!important;border-color:#ffffff40!important}.confirm-delete{background:#dc2626e6!important;color:#fff!important}.confirm-delete mat-icon{margin-right:6px;font-size:18px;width:18px;height:18px}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatButton, selector: "    button[mat-button], button[mat-raised-button], button[mat-flat-button],    button[mat-stroked-button]  ", exportAs: ["matButton"] }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatRippleModule }, { kind: "directive", type: i7.MatRipple, selector: "[mat-ripple], [matRipple]", inputs: ["matRippleColor", "matRippleUnbounded", "matRippleCentered", "matRippleRadius", "matRippleAnimation", "matRippleDisabled", "matRippleTrigger"], exportAs: ["matRipple"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }, { kind: "ngmodule", type: MatProgressSpinnerModule }, { kind: "component", type: i9.MatProgressSpinner, selector: "mat-progress-spinner, mat-spinner", inputs: ["color", "mode", "value", "diameter", "strokeWidth"], exportAs: ["matProgressSpinner"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: GroupManagerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-group-manager', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatRippleModule, MatTooltipModule, MatProgressSpinnerModule], template: `
    <div class="group-manager">
      <div class="header">
        <button mat-icon-button class="hdr-btn" (click)="goBack()" matTooltip="Back" matTooltipPosition="below">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <h3>{{ pageTitle }}</h3>
      </div>

      <div class="scrollable">
        <div class="form-section">
          <label class="field-label">{{ isProjectSubgroup ? 'Subgroup Name' : 'Group Name' }}</label>
          <input
            type="text"
            [(ngModel)]="groupName"
            [placeholder]="isProjectSubgroup ? 'Enter subgroup name...' : 'Enter group name...'"
            class="text-field"
            [readonly]="isProjectNameLocked || (isEditMode && !canManageMembers)"
            [class.readonly]="isProjectNameLocked || (isEditMode && !canManageMembers)"
          />
          <div *ngIf="isProjectNameLocked" class="field-note">Project group names are locked to the GIS project name.</div>
        </div>

        <div *ngIf="isProjectSubgroup" class="form-section">
          <label class="field-label">Subject</label>
          <textarea
            [(ngModel)]="subgroupSubject"
            placeholder="Optional subgroup subject..."
            class="text-field subject-field"
            [readonly]="isEditMode && !canManageMembers"
            [class.readonly]="isEditMode && !canManageMembers"
            rows="3"
          ></textarea>
        </div>

        <ng-container *ngIf="isEditMode">
          <div class="form-section section-gap">
            <label class="field-label">Current Members</label>
            <div *ngIf="loadingMembers" class="loading-row">
              <mat-spinner diameter="18"></mat-spinner>
              <span>Loading members...</span>
            </div>
            <div *ngIf="!loadingMembers" class="members-list">
              <div *ngFor="let m of currentMembers" class="member-row">
                <div class="member-avatar"><mat-icon>person</mat-icon></div>
                <div class="member-info">
                  <span class="member-name">
                    {{ getMemberName(m) }}{{ m.contact_id === creatorContactId ? ' (you)' : '' }}
                    <span *ngIf="isAdminMember(m)" class="admin-badge">Admin</span>
                  </span>
                  <span class="member-sub">{{ m.company || m.email }}</span>
                </div>
                <button 
                  *ngIf="canManageMembers && m.contact_id !== creatorContactId"
                  mat-icon-button
                  class="admin-member-btn"
                  (click)="setAdmin(m, !isAdminMember(m))"
                  [matTooltip]="isAdminMember(m) ? 'Remove admin' : 'Make admin'"
                  matTooltipPosition="left"
                >
                  <mat-icon>{{ isAdminMember(m) ? 'shield' : 'admin_panel_settings' }}</mat-icon>
                </button>
                <button 
                  *ngIf="canRemoveMember(m)" 
                  mat-icon-button 
                  class="remove-member-btn"
                  (click)="removeMember(m)"
                  matTooltip="Remove from group"
                  matTooltipPosition="left"
                >
                  <mat-icon>person_remove</mat-icon>
                </button>
              </div>
              <div *ngIf="currentMembers.length === 0" class="empty-members">No members found</div>
            </div>
          </div>

          <div *ngIf="canManageMembers" class="form-section section-gap">
            <label class="field-label">Add Members</label>
            <div class="search-bar">
              <mat-icon class="search-icon">search</mat-icon>
              <input type="text" [(ngModel)]="searchQuery" placeholder="Search contacts..." class="search-input" />
            </div>
          </div>
        </ng-container>

        <ng-container *ngIf="!isEditMode">
          <div class="form-section section-gap">
            <label class="field-label">{{ isProjectSubgroup ? 'Add Members (optional)' : 'Add Members (min 1 other person)' }}</label>
            <div class="search-bar">
              <mat-icon class="search-icon">search</mat-icon>
              <input type="text" [(ngModel)]="searchQuery" placeholder="Search contacts..." class="search-input" />
            </div>
          </div>
        </ng-container>

        <div *ngIf="selectedContacts.length > 0 && (!isEditMode || canManageMembers)" class="selected-chips">
          <div *ngFor="let c of selectedContacts" class="chip">
            <span>{{ getDisplayName(c) }}</span>
            <button mat-icon-button class="chip-remove" (click)="removeContact(c)">
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>

        <div *ngIf="!isEditMode || canManageMembers" class="contacts-list">
          <div
            *ngFor="let contact of filteredContacts"
            class="contact-item"
            matRipple
            [class.selected]="isSelected(contact)"
            (click)="toggleContact(contact)"
          >
            <div class="contact-avatar">
              <mat-icon>person</mat-icon>
            </div>
            <div class="contact-info">
              <span class="contact-name">{{ getDisplayName(contact) }}</span>
              <span class="contact-company">{{ contact.company_name }}</span>
            </div>
            <mat-icon *ngIf="isSelected(contact)" class="check-icon">check_circle</mat-icon>
          </div>
        </div>
      </div>

      <div class="action-bar">
        <button
          *ngIf="!isEditMode || canManageMembers"
          mat-raised-button
          [disabled]="!canSubmit"
          (click)="onSubmit()"
          class="create-btn"
        >
          <mat-icon>{{ isEditMode ? 'save' : 'group_add' }}</mat-icon>
          <ng-container *ngIf="!isEditMode && !creatingGroup">{{ createButtonLabel }}</ng-container>
          <ng-container *ngIf="!isEditMode && creatingGroup">{{ isProjectSubgroup ? 'Creating subgroup...' : 'Creating group...' }}</ng-container>
          <ng-container *ngIf="isEditMode">Save Changes</ng-container>
        </button>
        <button
          *ngIf="isEditMode"
          mat-stroked-button
          class="delete-btn"
          [disabled]="deletingGroup"
          (click)="requestDeleteGroup()"
        >
          <mat-icon>logout</mat-icon>
          {{ deletingGroup ? 'Exiting group...' : 'Exit Group' }}
        </button>
      </div>

      <div *ngIf="showDeleteConfirm" class="confirm-overlay">
        <div class="confirm-card">
          <div class="confirm-icon">
            <mat-icon>warning</mat-icon>
          </div>
          <div class="confirm-copy">
            <h4>Exit group?</h4>
            <p>Are you sure you want to exit "{{ groupName.trim() || 'this group' }}"?</p>
          </div>
          <div class="confirm-actions">
            <button mat-stroked-button class="confirm-cancel" [disabled]="deletingGroup" (click)="cancelDeleteGroup()">
              Cancel
            </button>
            <button mat-raised-button class="confirm-delete" [disabled]="deletingGroup" (click)="confirmDeleteGroup()">
              <mat-icon>logout</mat-icon>
              {{ deletingGroup ? 'Exiting...' : 'Exit Group' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `, styles: [".group-manager{display:flex;flex-direction:column;height:100%;position:relative}.header{display:flex;align-items:center;padding:12px 8px 12px 4px;border-bottom:1px solid rgba(255,255,255,.15);gap:4px;flex-shrink:0}.header h3{margin:0;font-size:18px;font-weight:600;color:#fff}.hdr-btn{border-radius:6px!important;transition:background .15s,box-shadow .15s}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{color:#fffc}.scrollable{flex:1;overflow-y:auto}.form-section{padding:12px 16px 0}.section-gap{padding-top:16px}.field-label{display:block;font-size:12px;font-weight:600;color:#ffffffb3;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px}.text-field{width:100%;padding:10px 12px;border:1px solid rgba(255,255,255,.25);border-radius:8px;font-size:14px;color:#fff;background:#ffffff1a;outline:none;transition:border-color .2s;box-sizing:border-box}.text-field:focus{border-color:#ffffff80}.text-field::placeholder{color:#ffffff80}.subject-field{min-height:74px;resize:vertical;font-family:inherit;line-height:1.4}.text-field.readonly{cursor:not-allowed;color:#ffffffbf;background:#ffffff0f;border-color:#ffffff29}.field-note{margin-top:6px;font-size:12px;color:#ffffff8c}.loading-row{display:flex;align-items:center;gap:8px;color:#fff9;font-size:13px;padding:8px 0}.members-list{border-radius:8px;overflow:hidden}.member-row{display:flex;align-items:center;padding:8px 12px;gap:10px;background:#ffffff12;border-bottom:1px solid rgba(255,255,255,.06)}.member-row:last-child{border-bottom:none}.member-avatar{width:30px;height:30px;border-radius:50%;background:#fff3;display:flex;align-items:center;justify-content:center;flex-shrink:0}.member-avatar mat-icon{color:#fff;font-size:18px}.member-info{display:flex;flex-direction:column;flex:1;min-width:0}.member-name{font-size:13px;font-weight:500;color:#fff}.admin-badge{display:inline-flex;align-items:center;margin-left:6px;padding:1px 6px;border-radius:999px;color:#bfdbfe;background:#2563eb38;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.member-sub{font-size:11px;color:#ffffff80}.remove-member-btn{color:#fff9!important}.admin-member-btn{color:#93c5fdf2!important}.remove-member-btn:hover{color:#f87171!important;background:#f871711a!important}.empty-members{font-size:13px;color:#ffffff80;padding:8px 0}.search-bar{display:flex;align-items:center;padding:8px 12px;background:#ffffff1a;border-radius:10px}.search-icon{color:#fff9;font-size:20px;width:20px;height:20px;margin-right:8px}.search-input{flex:1;border:none;outline:none;background:transparent;font-size:14px;color:#fff}.search-input::placeholder{color:#ffffff80}.selected-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 16px}.chip{display:flex;align-items:center;background:#fff3;color:#fff;border-radius:16px;padding:4px 6px 4px 12px;font-size:12px;font-weight:500}.chip-remove{width:20px!important;height:20px!important;line-height:20px!important}.chip-remove mat-icon{font-size:14px;width:14px;height:14px;color:#fffc}.contacts-list{padding-top:4px}.contact-item{display:flex;align-items:center;padding:10px 16px;cursor:pointer;transition:background .15s;gap:12px}.contact-item:hover{background:#ffffff14}.contact-item.selected{background:#ffffff26}.contact-avatar{width:36px;height:36px;border-radius:50%;background:#fff3;display:flex;align-items:center;justify-content:center;flex-shrink:0}.contact-avatar mat-icon{color:#fff;font-size:20px}.contact-info{flex:1;display:flex;flex-direction:column}.contact-name{font-weight:500;font-size:14px;color:#fff}.contact-company{font-size:12px;color:#fff9}.check-icon{color:#22c55e;font-size:22px}.action-bar{padding:12px 16px;border-top:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:8px;flex-shrink:0}.create-btn{width:100%;background:#fff3!important;color:#fff!important;border-radius:10px;font-weight:600}.create-btn:disabled{opacity:.5}.create-btn mat-icon{margin-right:8px}.delete-btn{width:100%;color:#f87171!important;border-color:#f8717166!important;border-radius:10px;font-weight:600}.delete-btn mat-icon{margin-right:8px}.confirm-overlay{position:absolute;inset:0;z-index:10;display:flex;align-items:flex-end;padding:16px;background:#0413229e;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);box-sizing:border-box}.confirm-card{width:100%;padding:16px;border-radius:14px;background:#0c1f35;border:1px solid rgba(255,255,255,.14);box-shadow:0 16px 40px #00000073;color:#fff}.confirm-icon{width:36px;height:36px;border-radius:50%;background:#f8717124;display:flex;align-items:center;justify-content:center;margin-bottom:10px}.confirm-icon mat-icon{color:#f87171}.confirm-copy h4{margin:0 0 6px;font-size:16px;font-weight:700}.confirm-copy p{margin:0;color:#ffffffb3;font-size:13px;line-height:1.4}.confirm-actions{display:flex;gap:8px;margin-top:16px}.confirm-cancel,.confirm-delete{flex:1;border-radius:10px;font-weight:600}.confirm-cancel{color:#fff!important;border-color:#ffffff40!important}.confirm-delete{background:#dc2626e6!important;color:#fff!important}.confirm-delete mat-icon{margin-right:6px;font-size:18px;width:18px;height:18px}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: MessagingApiService }, { type: AuthService }] });

/**
 * Ticket opened from the webview chat. The same person can read it,
 * add a service comment (with files), and add files to the ticket.
 */
class TicketChatComponent {
    store;
    tickets;
    lightboxOpen = new EventEmitter();
    ticketRef = '';
    ticket = null;
    loading = false;
    busy = false;
    error = '';
    draft = '';
    titleDraft = '';
    commentFiles = [];
    subtaskTitle = '';
    peopleQuery = '';
    contacts = [];
    viewerUrl = '';
    viewerName = '';
    viewerId = '';
    dropHover = false;
    pane = 'details';
    statuses = ['Open', 'In Progress', 'Awaiting Feedback', 'Reopened', 'Closed'];
    previews = new Map();
    sub = new Subscription();
    stopLive = null;
    constructor(store, tickets) {
        this.store = store;
        this.tickets = tickets;
    }
    ngOnInit() {
        this.sub.add(this.store.activeTicketRef.subscribe((ref) => {
            if (!ref || ref === this.ticketRef && this.ticket)
                return;
            this.ticketRef = ref;
            this.load(ref);
        }));
        this.stopLive = this.tickets.connectLive((event) => {
            if (event.ticket_ref === this.ticketRef)
                this.load(event.ticket_ref, true);
        });
    }
    ngOnDestroy() {
        this.stopLive?.();
        this.sub.unsubscribe();
    }
    get awaitingFeedback() {
        return (this.ticket?.ticket_status || '').toLowerCase() === 'awaiting feedback';
    }
    get ticketHeading() {
        const ref = (this.ticket?.ticket_ref || this.ticketRef || 'Ticket').trim();
        const title = (this.ticket?.title || '').trim();
        return title ? `${ref} ${title}` : ref;
    }
    get titleChanged() {
        return (this.titleDraft || '').trim() !== (this.ticket?.title || '').trim();
    }
    get members() {
        const raw = this.ticket?.user_information?.members;
        return Array.isArray(raw) ? raw : [];
    }
    saveTitle() {
        if (!this.ticket || !this.titleChanged)
            return;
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
    changeStatus(next) {
        if (!this.ticket || !next || next === this.ticket.ticket_status)
            return;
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
    addSubtask() {
        if (!this.ticket || !this.subtaskTitle.trim())
            return;
        this.busy = true;
        this.tickets.addSubtask(this.ticket.pk, this.subtaskTitle.trim()).subscribe({
            next: (updated) => { this.ticket = updated; this.subtaskTitle = ''; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that subtask.'; },
        });
    }
    toggleSubtask(item) {
        if (!this.ticket)
            return;
        this.busy = true;
        this.tickets.setSubtaskDone(this.ticket.pk, item.id, !item.done).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not update that subtask.'; },
        });
    }
    get contactMatches() {
        const query = this.peopleQuery.trim().toLowerCase();
        if (query.length < 1)
            return [];
        const taken = new Set(this.members.map((email) => email.toLowerCase()));
        return this.contacts.filter((contact) => {
            const email = (contact.email || '').toLowerCase();
            if (!email || taken.has(email))
                return false;
            const label = this.contactLabel(contact).toLowerCase();
            return label.includes(query) || email.includes(query);
        }).slice(0, 6);
    }
    contactLabel(contact) {
        return getContactDisplayName(contact);
    }
    addContact(contact) {
        if (!contact.email)
            return;
        this.peopleQuery = '';
        this.addMember(contact.email);
    }
    addMember(email) {
        if (!this.ticket || !email.trim())
            return;
        this.busy = true;
        this.tickets.addMember(this.ticket.pk, email.trim()).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not add that person.'; },
        });
    }
    removeMember(email) {
        if (!this.ticket)
            return;
        this.busy = true;
        this.tickets.removeMember(this.ticket.pk, email).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that person.'; },
        });
    }
    growComposer(event) {
        const area = event.target;
        area.style.height = 'auto';
        area.style.height = Math.min(area.scrollHeight, 140) + 'px';
    }
    viewFile(fileId, filename) {
        const open = (url) => {
            if (!url)
                return;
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
    back() {
        this.store.closeTicket();
    }
    onCommentFiles(event) {
        const input = event.target;
        if (!input.files?.length)
            return;
        this.commentFiles = [...this.commentFiles, ...Array.from(input.files)];
        input.value = '';
    }
    onTicketFiles(event) {
        const input = event.target;
        if (!this.ticket || !input.files?.length)
            return;
        const files = Array.from(input.files);
        input.value = '';
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addAttachments(this.ticket.pk, uploaded))).subscribe({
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
    initials(user) {
        const parts = (user || '?').split(/[\s.@]+/).filter(Boolean);
        return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
    }
    relativeTime(value) {
        const then = new Date(value).getTime();
        if (!Number.isFinite(then))
            return '';
        const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
        if (mins < 1)
            return 'now';
        if (mins < 60)
            return `${mins}m ago`;
        const hours = Math.round(mins / 60);
        if (hours < 24)
            return `${hours}h ago`;
        const days = Math.round(hours / 24);
        return `${days}d ago`;
    }
    canRemoveSubtask(item) {
        const mine = (this.tickets.actor || '').trim().toLowerCase();
        return !!mine && mine === (item.added_by || '').trim().toLowerCase();
    }
    removeSubtask(item) {
        if (!this.ticket || !this.canRemoveSubtask(item))
            return;
        this.busy = true;
        this.tickets.removeSubtask(this.ticket.pk, item.id).subscribe({
            next: (updated) => { this.ticket = updated; this.busy = false; },
            error: (err) => { this.busy = false; this.error = err?.error?.detail || 'Could not remove that subtask.'; },
        });
    }
    bubbleColor(user) {
        const colors = ['#0d2540', '#1d4e3a', '#4a2c4a', '#3d3a1f', '#1e3a5f', '#3a2a1a', '#243044', '#12343b'];
        let hash = 0;
        for (const ch of user || '?')
            hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
        return colors[hash % colors.length];
    }
    onPaste(event) {
        const target = event.target;
        if (target?.closest('textarea, input'))
            return;
        const files = filesFromClipboard(event);
        if (!files.length)
            return;
        event.preventDefault();
        this.takeFiles(files);
    }
    onDragOver(event) {
        if (!dragHasFiles(event))
            return;
        event.preventDefault();
        if (event.dataTransfer)
            event.dataTransfer.dropEffect = 'copy';
        this.dropHover = true;
    }
    onDragLeave(event) {
        const next = event.relatedTarget;
        if (next && event.currentTarget.contains(next))
            return;
        this.dropHover = false;
    }
    onDrop(event) {
        if (!dragHasFiles(event))
            return;
        event.preventDefault();
        this.dropHover = false;
        this.takeFiles(Array.from(event.dataTransfer?.files || []));
    }
    takeFiles(files) {
        if (!files.length || !this.ticket)
            return;
        if (this.pane === 'chat') {
            this.postMessage('', files);
            return;
        }
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addAttachments(this.ticket.pk, uploaded))).subscribe({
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
    onText(payload) {
        this.postMessage(payload.text, []);
    }
    onFiles(payload) {
        this.postMessage(payload.text, payload.files);
    }
    postMessage(text, files) {
        if (!this.ticket || this.busy)
            return;
        const body = (text || '').trim();
        if (!body && files.length === 0)
            return;
        this.busy = true;
        this.error = '';
        this.tickets.uploadFiles(files).pipe(switchMap((uploaded) => this.tickets.addComment(this.ticket.pk, body, uploaded))).subscribe({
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
    isImage(filename) {
        return !!filename && /\.(png|jpe?g|gif|bmp|webp|svg|ico|tiff?)$/i.test(filename);
    }
    preview(fileId) {
        return this.previews.get(fileId) || null;
    }
    download(fileId, filename) {
        this.tickets.downloadFile(fileId, filename);
    }
    loadImagePreviews(ticket) {
        const files = [
            ...(ticket.attachments || []),
            ...(ticket.service_comments || []).flatMap((message) => message.attachments || []),
        ];
        for (const file of files) {
            if (!file.file_id || !this.isImage(file.filename) || this.previews.has(file.file_id))
                continue;
            this.previews.set(file.file_id, '');
            this.tickets.fileDataUrl(file.file_id).subscribe({
                next: (url) => this.previews.set(file.file_id, url),
                error: () => this.previews.delete(file.file_id),
            });
        }
    }
    load(ref, silent = false) {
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
    loadMemberCandidates(pk) {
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
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, deps: [{ token: MessagingStoreService }, { token: TicketLinkService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TicketChatComponent, isStandalone: true, selector: "app-ticket-chat", outputs: { lightboxOpen: "lightboxOpen" }, ngImport: i0, template: `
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
  `, isInline: true, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.title-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}.title-row .grow{flex:1}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.NgSelectOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.ɵNgSelectMultipleOption, selector: "option", inputs: ["ngValue", "value"] }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.SelectControlValueAccessor, selector: "select:not([multiple])[formControlName],select:not([multiple])[formControl],select:not([multiple])[ngModel]", inputs: ["compareWith"] }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.MaxLengthValidator, selector: "[maxlength][formControlName],[maxlength][formControl],[maxlength][ngModel]", inputs: ["maxlength"] }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "component", type: MessageInputComponent, selector: "app-message-input", inputs: ["conversationId", "replyTo", "enableMentions", "mentionOptions", "showTicketPicker"], outputs: ["messageSent", "messageWithFiles", "replyCancelled"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TicketChatComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-ticket-chat', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MessageInputComponent], template: `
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
  `, styles: [":host{display:block;height:100%}.ticket-chat{display:flex;flex-direction:column;height:100%;background:#041322;color:#f8fafc}.ticket-header,.composer-row,.comment-top,.section-title,.file-row{display:flex;align-items:center;gap:8px}.ticket-header{padding:8px 8px 0}.ticket-heading{display:flex;flex-direction:column;min-width:0}.ticket-ref{font-weight:700}.ticket-status,.ticket-meta,.empty,.comment-top span:last-child{color:#fff9;font-size:12px}.ticket-body{flex:1;overflow:auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px;min-width:0}.ticket-comments,.comment p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;font-size:13px;max-width:100%}.section-title{justify-content:space-between;margin-top:8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.title-row{display:flex;gap:8px;align-items:center;margin-bottom:8px}.title-row .grow{flex:1}.text-btn,.file-row,.icon-btn,.send-btn,.pending button{border:0;background:transparent;color:#7dd3fc;cursor:pointer}.attach-grid{display:flex;flex-wrap:wrap;gap:8px}.file-name{flex:1;min-width:0;overflow-wrap:anywhere}.ticket-tabs{display:flex;gap:6px;padding:8px 12px 0}.ticket-tabs button{border:0;background:transparent;color:#ffffffa6;border-bottom:2px solid transparent;padding:8px 10px;cursor:pointer;font-weight:700}.ticket-tabs button.active{color:#fff;border-bottom-color:#7fb4ff}.chat-pane{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0}.chat-row{display:flex;gap:8px;align-items:flex-start;min-width:0}.avatar{width:32px;height:32px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}.chat-top{display:flex;gap:8px;align-items:baseline;margin-bottom:4px}.chat-name{font-size:12px;font-weight:700;overflow-wrap:anywhere}.chat-time{font-size:11px;color:#ffffff8c;white-space:nowrap}.ticket-body,.chat-pane{overscroll-behavior:contain}.chat-card{flex:0 1 auto;max-width:calc(100% - 40px);min-width:0}.chat-bubble{display:inline-block;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px}.chat-bubble p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.subtask-add{position:relative}.subtask-add .grow{width:100%;padding-right:36px}.subtask-add .send-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px}.media-wrapper{position:relative;width:220px;max-width:100%;height:160px;margin-top:6px;border-radius:8px;overflow:hidden;background:#0b1c30}.attach-grid .media-wrapper{width:200px;height:150px}.media-img{width:100%;height:100%;object-fit:contain;cursor:zoom-in;display:block}.drop-hover{outline:2px dashed rgba(127,180,255,.7);outline-offset:-6px}.file-fallback{display:flex;align-items:center;gap:6px;height:100%;padding:8px;box-sizing:border-box}.attachment-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}.attachment-actions button{width:28px;height:28px;border:0;border-radius:8px;background:#0000008c;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.attachment-actions mat-icon{font-size:16px;width:16px;height:16px}.composer-row{display:flex;align-items:flex-end;gap:4px;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 12px}.message-textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;border:0;outline:none;background:transparent;color:#fff;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;padding:8px 0}.composer{border-top:1px solid rgba(255,255,255,.12);padding:10px 12px 14px}select,.grow,.people-search input,.composer-row input{width:100%;max-width:100%;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#0d2540;color:#fff;padding:8px 10px}select option{color:#fff;background:#0d2540}.hint{font-size:12px;color:#fcd34d;margin:0}.row-actions,.subtask,.person{display:flex;gap:8px;align-items:center}.person{justify-content:space-between;padding:4px 0}.role{font-size:11px;color:#ffffff8c}.subtask span{flex:1;min-width:0;overflow-wrap:anywhere}.people-search,.contact-hit{display:flex;flex-direction:column;gap:4px}.contact-hit{text-align:left;border:0;background:#ffffff0f;color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}.input-shell{display:flex;align-items:flex-end;gap:4px;width:100%;box-sizing:border-box;background:#ffffff1a;border-radius:24px;padding:4px 4px 4px 8px}.input-shell textarea{flex:1;min-width:0;width:100%;max-height:140px;resize:none;overflow-x:hidden;overflow-y:auto;border:0;background:transparent;color:#fff;padding:8px 4px;font:inherit;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}.send-btn,.icon-btn{flex:0 0 auto;width:36px;height:36px;border:0;background:transparent;color:#ffffffd9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.send-btn mat-icon,.icon-btn mat-icon{font-size:20px;width:20px;height:20px}.pending{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:12px}.pending span{background:#ffffff14;border-radius:999px;padding:3px 8px;max-width:100%;overflow-wrap:anywhere}.error{color:#fca5a5;font-size:12px;margin:8px 0 0}.empty{padding:4px 0}.viewer{position:absolute;inset:0;background:#000000d1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:5}.viewer img{max-width:92%;max-height:75%;object-fit:contain}.viewer-actions{display:flex;gap:8px}:host{position:relative}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: TicketLinkService }], propDecorators: { lightboxOpen: [{
                type: Output
            }] } });

class ChatPanelComponent {
    store;
    isOpen = false;
    activeView = 'inbox';
    wsStatus = 'disconnected';
    side = 'right';
    sidebarWidth = 400;
    toast = null;
    // ── Floating window state ──
    isFloating = false;
    floatX = 80;
    floatY = 80;
    floatWidth = 380;
    floatHeight = 540;
    defaultWidth = 400;
    resizing = false;
    resizeStartX = 0;
    resizeStartWidth = 0;
    boundResizeMove = this.onResizeMove.bind(this);
    boundResizeEnd = this.onResizeEnd.bind(this);
    // float drag
    floatDragging = false;
    floatDragOffX = 0;
    floatDragOffY = 0;
    boundFloatMove = this.onFloatDragMove.bind(this);
    boundFloatEnd = this.onFloatDragEnd.bind(this);
    // float resize
    floatResizing = false;
    floatResizeStartX = 0;
    floatResizeStartY = 0;
    floatResizeStartW = 0;
    floatResizeStartH = 0;
    boundFloatResizeMove = this.onFloatResizeMove.bind(this);
    boundFloatResizeEnd = this.onFloatResizeEnd.bind(this);
    sub;
    // ── Lightbox state ──
    lightboxUrl = null;
    lightboxDetached = false;
    lightboxX = 100;
    lightboxY = 80;
    lightboxW = 560;
    lightboxH = 460;
    lbDragging = false;
    lbDragOffX = 0;
    lbDragOffY = 0;
    lbResizing = false;
    lbResizeStartX = 0;
    lbResizeStartY = 0;
    lbResizeStartW = 0;
    lbResizeStartH = 0;
    boundLbMove = this.onLbDragMove.bind(this);
    boundLbEnd = this.onLbDragEnd.bind(this);
    boundLbResizeMove = this.onLbResizeMove.bind(this);
    boundLbResizeEnd = this.onLbResizeEnd.bind(this);
    constructor(store) {
        this.store = store;
    }
    ngOnInit() {
        this.side = this.store.getSidebarSide();
        const saved = localStorage.getItem('messaging_sidebar_width');
        if (saved)
            this.sidebarWidth = parseInt(saved, 10) || this.defaultWidth;
        const savedFloat = localStorage.getItem('messaging_float_state');
        if (savedFloat) {
            try {
                const f = JSON.parse(savedFloat);
                this.isFloating = f.isFloating ?? false;
                this.store.setPanelFloating(this.isFloating);
                this.floatX = f.x ?? 80;
                this.floatY = f.y ?? 80;
                this.floatWidth = f.w ?? 380;
                this.floatHeight = f.h ?? 540;
            }
            catch { }
        }
        this.sub = combineLatest([
            this.store.panelOpen,
            this.store.activeView,
            this.store.wsStatus,
            this.store.sidebarSide,
            this.store.toast,
        ]).subscribe(([open, view, ws, side, toast]) => {
            this.isOpen = open;
            this.activeView = view;
            this.wsStatus = ws;
            this.side = side;
            this.toast = toast;
        });
    }
    ngOnDestroy() {
        this.sub?.unsubscribe();
        document.removeEventListener('mousemove', this.boundResizeMove);
        document.removeEventListener('mouseup', this.boundResizeEnd);
        document.removeEventListener('mousemove', this.boundFloatMove);
        document.removeEventListener('mouseup', this.boundFloatEnd);
        document.removeEventListener('mousemove', this.boundFloatResizeMove);
        document.removeEventListener('mouseup', this.boundFloatResizeEnd);
        document.removeEventListener('mousemove', this.boundLbMove);
        document.removeEventListener('mouseup', this.boundLbEnd);
        document.removeEventListener('mousemove', this.boundLbResizeMove);
        document.removeEventListener('mouseup', this.boundLbResizeEnd);
    }
    // ── Lightbox ──
    openLightbox(url) {
        this.lightboxUrl = url;
        this.detachLightbox();
    }
    keepScroll(event) {
        event.stopPropagation();
    }
    onLightboxBackdropClick(event) {
        if (this.lightboxDetached)
            return;
        if (event.target !== event.currentTarget)
            return;
        this.lightboxUrl = null;
    }
    detachLightbox() {
        this.lightboxDetached = true;
        this.lightboxX = Math.max(20, Math.round((window.innerWidth - this.lightboxW) / 2));
        this.lightboxY = Math.max(20, Math.round((window.innerHeight - this.lightboxH) / 2));
    }
    onLbDragStart(event) {
        if (event.target.closest('button'))
            return;
        event.preventDefault();
        this.lbDragging = true;
        this.lbDragOffX = event.clientX - this.lightboxX;
        this.lbDragOffY = event.clientY - this.lightboxY;
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundLbMove);
        document.addEventListener('mouseup', this.boundLbEnd);
    }
    onLbDragMove(event) {
        if (!this.lbDragging)
            return;
        this.lightboxX = Math.max(0, Math.min(event.clientX - this.lbDragOffX, window.innerWidth - this.lightboxW));
        this.lightboxY = Math.max(0, Math.min(event.clientY - this.lbDragOffY, window.innerHeight - 60));
    }
    onLbDragEnd() {
        if (!this.lbDragging)
            return;
        this.lbDragging = false;
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundLbMove);
        document.removeEventListener('mouseup', this.boundLbEnd);
    }
    onLbResizeStart(event) {
        event.preventDefault();
        event.stopPropagation();
        this.lbResizing = true;
        this.lbResizeStartX = event.clientX;
        this.lbResizeStartY = event.clientY;
        this.lbResizeStartW = this.lightboxW;
        this.lbResizeStartH = this.lightboxH;
        document.body.style.cursor = 'se-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundLbResizeMove);
        document.addEventListener('mouseup', this.boundLbResizeEnd);
    }
    onLbResizeMove(event) {
        if (!this.lbResizing)
            return;
        this.lightboxW = Math.max(240, this.lbResizeStartW + (event.clientX - this.lbResizeStartX));
        this.lightboxH = Math.max(200, this.lbResizeStartH + (event.clientY - this.lbResizeStartY));
    }
    onLbResizeEnd() {
        if (!this.lbResizing)
            return;
        this.lbResizing = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundLbResizeMove);
        document.removeEventListener('mouseup', this.boundLbResizeEnd);
    }
    toggleSide() {
        this.store.toggleSidebarSide();
    }
    openNewConversation() {
        this.store.setView('new-conversation');
    }
    openGroupManager() {
        this.store.setView('group-manager');
    }
    getStatusTooltip() {
        if (this.wsStatus === 'authenticated')
            return 'Connected';
        if (this.wsStatus === 'connecting')
            return 'Connecting';
        return 'Disconnected';
    }
    close() {
        this.store.closePanel();
    }
    toggleFloat() {
        this.isFloating = !this.isFloating;
        this.store.setPanelFloating(this.isFloating);
        if (this.isFloating) {
            // Centre the float window on screen when first popping out
            this.floatX = Math.max(20, Math.round((window.innerWidth - this.floatWidth) / 2));
            this.floatY = Math.max(20, Math.round((window.innerHeight - this.floatHeight) / 2));
        }
        this.saveFloatState();
    }
    // ── Sidebar resize ──
    onResizeStart(event) {
        event.preventDefault();
        this.resizing = true;
        this.resizeStartX = event.clientX;
        this.resizeStartWidth = this.sidebarWidth;
        document.body.style.cursor = 'ew-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundResizeMove);
        document.addEventListener('mouseup', this.boundResizeEnd);
    }
    onResizeMove(event) {
        if (!this.resizing)
            return;
        const dx = event.clientX - this.resizeStartX;
        if (this.side === 'right') {
            this.sidebarWidth = Math.max(200, this.resizeStartWidth - dx);
        }
        else {
            this.sidebarWidth = Math.max(200, this.resizeStartWidth + dx);
        }
        this.sidebarWidth = Math.min(this.sidebarWidth, window.innerWidth * 0.9);
    }
    onResizeEnd() {
        if (!this.resizing)
            return;
        this.resizing = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundResizeMove);
        document.removeEventListener('mouseup', this.boundResizeEnd);
        localStorage.setItem('messaging_sidebar_width', String(this.sidebarWidth));
    }
    // ── Floating panel drag ──
    onFloatDragStart(event) {
        // Ignore if coming from a button inside the header
        if (event.target.closest('button'))
            return;
        event.preventDefault();
        this.floatDragging = true;
        this.floatDragOffX = event.clientX - this.floatX;
        this.floatDragOffY = event.clientY - this.floatY;
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundFloatMove);
        document.addEventListener('mouseup', this.boundFloatEnd);
    }
    onFloatDragMove(event) {
        if (!this.floatDragging)
            return;
        this.floatX = Math.max(0, Math.min(event.clientX - this.floatDragOffX, window.innerWidth - this.floatWidth));
        this.floatY = Math.max(0, Math.min(event.clientY - this.floatDragOffY, window.innerHeight - 60));
    }
    onFloatDragEnd() {
        if (!this.floatDragging)
            return;
        this.floatDragging = false;
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundFloatMove);
        document.removeEventListener('mouseup', this.boundFloatEnd);
        this.saveFloatState();
    }
    // ── Floating panel resize (SE corner) ──
    onFloatResizeStart(event) {
        event.preventDefault();
        event.stopPropagation();
        this.floatResizing = true;
        this.floatResizeStartX = event.clientX;
        this.floatResizeStartY = event.clientY;
        this.floatResizeStartW = this.floatWidth;
        this.floatResizeStartH = this.floatHeight;
        document.body.style.cursor = 'se-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', this.boundFloatResizeMove);
        document.addEventListener('mouseup', this.boundFloatResizeEnd);
    }
    onFloatResizeMove(event) {
        if (!this.floatResizing)
            return;
        this.floatWidth = Math.max(280, this.floatResizeStartW + (event.clientX - this.floatResizeStartX));
        this.floatHeight = Math.max(320, this.floatResizeStartH + (event.clientY - this.floatResizeStartY));
    }
    onFloatResizeEnd() {
        if (!this.floatResizing)
            return;
        this.floatResizing = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', this.boundFloatResizeMove);
        document.removeEventListener('mouseup', this.boundFloatResizeEnd);
        this.saveFloatState();
    }
    saveFloatState() {
        localStorage.setItem('messaging_float_state', JSON.stringify({
            isFloating: this.isFloating,
            x: this.floatX,
            y: this.floatY,
            w: this.floatWidth,
            h: this.floatHeight,
        }));
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ChatPanelComponent, deps: [{ token: MessagingStoreService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: ChatPanelComponent, isStandalone: true, selector: "app-chat-panel", ngImport: i0, template: `
    <!-- Sidebar / Floating panel -->
    <div
      class="sidebar"
      [class.open]="isOpen"
      [class.side-left]="!isFloating && side === 'left'"
      [class.side-right]="!isFloating && side === 'right'"
      [class.floating]="isFloating"
      [style.width.px]="isFloating ? floatWidth : sidebarWidth"
      [style.height.px]="isFloating ? floatHeight : null"
      (wheel)="keepScroll($event)"
      [style.left.px]="isFloating ? floatX : null"
      [style.top.px]="isFloating ? floatY : null"
    >
      <!-- Resize handle (sidebar mode only) -->
      <div
        *ngIf="!isFloating"
        class="resize-handle"
        [class.handle-left]="side === 'right'"
        [class.handle-right]="side === 'left'"
        (mousedown)="onResizeStart($event)"
      ></div>

      <!-- Sidebar header (acts as drag handle in floating mode) -->
      <div
        class="sidebar-header"
        [class.drag-handle]="isFloating"
        (mousedown)="isFloating && onFloatDragStart($event)"
      >
        <div class="header-left">
          <span
            class="status-dot"
            [class.connected]="wsStatus === 'authenticated'"
            [class.connecting]="wsStatus === 'connecting'"
            [class.disconnected]="wsStatus === 'disconnected'"
            [matTooltip]="getStatusTooltip()"
            matTooltipPosition="below"
          ></span>
          <span class="header-title">Messages</span>
        </div>
        <div class="header-actions">
          <button
            *ngIf="activeView === 'inbox'"
            mat-icon-button
            class="hdr-btn"
            (click)="openNewConversation()"
            matTooltip="New conversation"
            matTooltipPosition="below"
          >
            <mat-icon>edit_square</mat-icon>
          </button>
          <button
            *ngIf="activeView === 'inbox'"
            mat-icon-button
            class="hdr-btn"
            (click)="openGroupManager()"
            matTooltip="Create group"
            matTooltipPosition="below"
          >
            <mat-icon>group_add</mat-icon>
          </button>
          <!-- Side-swap (sidebar mode only) -->
          <button *ngIf="!isFloating" mat-icon-button class="hdr-btn" (click)="toggleSide()"
            [matTooltip]="'Move to ' + (side === 'right' ? 'left' : 'right')" matTooltipPosition="below">
            <mat-icon>{{ side === 'right' ? 'chevron_left' : 'chevron_right' }}</mat-icon>
          </button>
          <!-- Pop-out / dock toggle -->
          <button mat-icon-button class="hdr-btn"
            (click)="toggleFloat()"
            [matTooltip]="isFloating ? 'Dock to sidebar' : 'Pop out to floating window'"
            matTooltipPosition="below">
            <mat-icon>{{ isFloating ? 'picture_in_picture_alt' : 'open_in_new' }}</mat-icon>
          </button>
          <div class="btn-spacer"></div>
          <button mat-icon-button class="hdr-btn" (click)="close()" matTooltip="Close messenger" matTooltipPosition="below">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- View container -->
      <div class="sidebar-content">
        <app-inbox-list *ngIf="activeView === 'inbox'"></app-inbox-list>
        <app-chat-thread
          *ngIf="activeView === 'chat'"
          (lightboxOpen)="openLightbox($event)"
        ></app-chat-thread>
        <app-new-conversation *ngIf="activeView === 'new-conversation'"></app-new-conversation>
        <app-group-manager *ngIf="activeView === 'group-manager'"></app-group-manager>
        <app-ticket-chat *ngIf="activeView === 'ticket'" (lightboxOpen)="openLightbox($event)"></app-ticket-chat>
      </div>

      <div *ngIf="toast" class="messaging-toast" [class.success]="toast.type === 'success'" [class.error]="toast.type === 'error'">
        <mat-icon>{{ toast.type === 'error' ? 'error' : toast.type === 'success' ? 'check_circle' : 'info' }}</mat-icon>
        <span>{{ toast.message }}</span>
      </div>

      <!-- Resize corner (floating mode only) -->
      <div *ngIf="isFloating" class="float-resize-corner" (mousedown)="onFloatResizeStart($event)"></div>
    </div>

    <!-- ── Lightbox: sibling of .sidebar so position:fixed is relative to viewport ── -->
    <div
      *ngIf="lightboxUrl"
      class="lb-overlay"
      [class.lb-detached]="lightboxDetached"
      [style.left.px]="lightboxDetached ? lightboxX : null"
      [style.top.px]="lightboxDetached ? lightboxY : null"
      [style.width.px]="lightboxDetached ? lightboxW : null"
      [style.height.px]="lightboxDetached ? lightboxH : null"
      (click)="onLightboxBackdropClick($event)"
    >
      <div *ngIf="lightboxDetached" class="lb-drag-bar" (mousedown)="onLbDragStart($event)">
        <span class="lb-drag-title">Image viewer</span>
        <div class="lb-drag-actions">
          <button type="button" class="lb-action-btn"
            (click)="$event.stopPropagation(); lightboxDetached = false" title="Fullscreen">
            <mat-icon>fullscreen</mat-icon>
          </button>
          <button type="button" class="lb-action-btn"
            (click)="$event.stopPropagation(); lightboxUrl = null; lightboxDetached = false" title="Close">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>
      <img [src]="lightboxUrl" class="lb-img" [class.lb-img-detached]="lightboxDetached"
           (click)="$event.stopPropagation()" />
      <ng-container *ngIf="!lightboxDetached">
        <button class="lb-close" (click)="lightboxUrl = null"><mat-icon>close</mat-icon></button>
        <button class="lb-detach-btn" (click)="detachLightbox()" title="Detach to floating window">
          <mat-icon>picture_in_picture</mat-icon>
        </button>
      </ng-container>
      <div *ngIf="lightboxDetached" class="lb-resize-corner" (mousedown)="onLbResizeStart($event)"></div>
    </div>
  `, isInline: true, styles: [".sidebar{position:fixed;top:0;bottom:0;width:400px;background:#041322;z-index:9999;display:flex;flex-direction:column;box-shadow:0 0 40px #0009;transition:transform .3s cubic-bezier(.4,0,.2,1);container-type:inline-size;overscroll-behavior:none}.sidebar,.sidebar *{overscroll-behavior:contain}.sidebar.side-right{right:0;transform:translate(100%)}.sidebar.side-left{left:0;transform:translate(-100%)}.sidebar.open.side-right,.sidebar.open.side-left{transform:translate(0)}.resize-handle{position:absolute;top:0;bottom:0;width:5px;cursor:ew-resize;z-index:1;transition:background .15s}.resize-handle:hover,.resize-handle:active{background:#ffffff26}.resize-handle.handle-left{left:0}.resize-handle.handle-right{right:0}.sidebar-header{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 8px 14px;border-bottom:1px solid rgba(255,255,255,.15);flex-shrink:0;position:relative;z-index:2;min-height:48px}.header-left{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 auto}.header-title{font-size:clamp(11px,5cqw,16px);font-weight:700;color:#fff;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.header-actions{display:flex;align-items:center;gap:0;flex-shrink:0}.btn-spacer{width:12px}.hdr-btn{width:32px;height:32px;min-width:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:6px!important;transition:background .15s,box-shadow .15s;--mdc-icon-button-state-layer-size: 32px}.hdr-btn .mat-mdc-button-touch-target{width:32px;height:32px}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{font-size:20px;color:#ffffffd9}@container (max-width: 330px){.sidebar-header{padding:8px 6px 8px 10px}.header-title{display:none}.header-left{flex:0 0 auto;gap:0}.btn-spacer{width:4px}.hdr-btn{width:28px;height:28px;min-width:28px;--mdc-icon-button-state-layer-size: 28px}.hdr-btn mat-icon{font-size:18px}}.sidebar-content{flex:1;overflow:hidden;overscroll-behavior:contain;min-height:0}.messaging-toast{position:absolute;left:16px;right:16px;bottom:16px;z-index:5;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;background:#192a3ff5;border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 26px #00000059;color:#fff;font-size:13px;pointer-events:none}.messaging-toast.success{background:#14532df5;border-color:#22c55e66}.messaging-toast.error{background:#7f1d1df5;border-color:#f8717173}.messaging-toast mat-icon{font-size:18px;width:18px;height:18px}.status-dot{width:8px;height:8px;border-radius:50%;background:#fff6;flex-shrink:0}.status-dot.connected{background:#22c55e;box-shadow:0 0 0 3px #22c55e2e}.status-dot.connecting{background:#f59e0b;animation:blink 1s infinite}.status-dot.disconnected{background:#ef4444;box-shadow:0 0 0 3px #ef444424}@keyframes blink{50%{opacity:.3}}.sidebar.floating{position:fixed!important;right:unset!important;left:80px;top:80px;transform:none!important;border-radius:12px;overflow:hidden;resize:none;min-width:280px;min-height:320px}.sidebar.floating:not(.open){display:none}.drag-handle{cursor:grab;-webkit-user-select:none;user-select:none}.drag-handle:active{cursor:grabbing}.float-resize-corner{position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,rgba(255,255,255,.25) 50%);border-bottom-right-radius:12px}@media (max-width: 480px){.sidebar{width:100%!important}.resize-handle{display:none}}.lb-overlay{position:fixed;inset:0;background:#000000e0;display:flex;align-items:center;justify-content:center;z-index:99999;cursor:pointer}.lb-overlay.lb-detached{inset:unset;background:#0c1f35;border:1px solid rgba(255,255,255,.18);border-radius:12px;box-shadow:0 12px 48px #000000b3;display:flex;flex-direction:column;overflow:hidden;cursor:default;min-width:240px;min-height:200px}.lb-drag-bar{display:flex;align-items:center;justify-content:space-between;padding:6px 8px 6px 12px;background:#041322;border-bottom:1px solid rgba(255,255,255,.12);cursor:grab;flex-shrink:0;-webkit-user-select:none;user-select:none}.lb-drag-bar:active{cursor:grabbing}.lb-drag-title{font-size:12px;color:#fff9;letter-spacing:.4px}.lb-drag-actions{display:flex;gap:2px}.lb-action-btn{background:transparent;border:none;border-radius:6px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#ffffffb3;transition:background .15s}.lb-action-btn:hover{background:#ffffff26}.lb-action-btn mat-icon{font-size:16px;width:16px;height:16px}.lb-img{max-width:92vw;max-height:92vh;border-radius:8px;box-shadow:0 8px 40px #0009;cursor:default}.lb-img.lb-img-detached{max-width:100%;max-height:100%;border-radius:0;box-shadow:none;object-fit:contain;flex:1}.lb-close{position:absolute;top:16px;right:16px;background:#ffffff26;border:none;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#fff;transition:background .15s}.lb-close:hover{background:#ffffff4d}.lb-detach-btn{position:absolute;top:16px;right:60px;background:#ffffff26;border:none;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#fff;transition:background .15s}.lb-detach-btn:hover{background:#ffffff4d}.lb-resize-corner{position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,rgba(255,255,255,.2) 50%);border-bottom-right-radius:12px}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }, { kind: "component", type: InboxListComponent, selector: "app-inbox-list" }, { kind: "component", type: ChatThreadComponent, selector: "app-chat-thread", outputs: ["lightboxOpen"] }, { kind: "component", type: NewConversationComponent, selector: "app-new-conversation" }, { kind: "component", type: GroupManagerComponent, selector: "app-group-manager" }, { kind: "component", type: TicketChatComponent, selector: "app-ticket-chat", outputs: ["lightboxOpen"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ChatPanelComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-chat-panel', standalone: true, imports: [
                        CommonModule, FormsModule, MatIconModule, MatButtonModule, MatTooltipModule,
                        InboxListComponent, ChatThreadComponent,
                        NewConversationComponent, GroupManagerComponent, TicketChatComponent,
                    ], template: `
    <!-- Sidebar / Floating panel -->
    <div
      class="sidebar"
      [class.open]="isOpen"
      [class.side-left]="!isFloating && side === 'left'"
      [class.side-right]="!isFloating && side === 'right'"
      [class.floating]="isFloating"
      [style.width.px]="isFloating ? floatWidth : sidebarWidth"
      [style.height.px]="isFloating ? floatHeight : null"
      (wheel)="keepScroll($event)"
      [style.left.px]="isFloating ? floatX : null"
      [style.top.px]="isFloating ? floatY : null"
    >
      <!-- Resize handle (sidebar mode only) -->
      <div
        *ngIf="!isFloating"
        class="resize-handle"
        [class.handle-left]="side === 'right'"
        [class.handle-right]="side === 'left'"
        (mousedown)="onResizeStart($event)"
      ></div>

      <!-- Sidebar header (acts as drag handle in floating mode) -->
      <div
        class="sidebar-header"
        [class.drag-handle]="isFloating"
        (mousedown)="isFloating && onFloatDragStart($event)"
      >
        <div class="header-left">
          <span
            class="status-dot"
            [class.connected]="wsStatus === 'authenticated'"
            [class.connecting]="wsStatus === 'connecting'"
            [class.disconnected]="wsStatus === 'disconnected'"
            [matTooltip]="getStatusTooltip()"
            matTooltipPosition="below"
          ></span>
          <span class="header-title">Messages</span>
        </div>
        <div class="header-actions">
          <button
            *ngIf="activeView === 'inbox'"
            mat-icon-button
            class="hdr-btn"
            (click)="openNewConversation()"
            matTooltip="New conversation"
            matTooltipPosition="below"
          >
            <mat-icon>edit_square</mat-icon>
          </button>
          <button
            *ngIf="activeView === 'inbox'"
            mat-icon-button
            class="hdr-btn"
            (click)="openGroupManager()"
            matTooltip="Create group"
            matTooltipPosition="below"
          >
            <mat-icon>group_add</mat-icon>
          </button>
          <!-- Side-swap (sidebar mode only) -->
          <button *ngIf="!isFloating" mat-icon-button class="hdr-btn" (click)="toggleSide()"
            [matTooltip]="'Move to ' + (side === 'right' ? 'left' : 'right')" matTooltipPosition="below">
            <mat-icon>{{ side === 'right' ? 'chevron_left' : 'chevron_right' }}</mat-icon>
          </button>
          <!-- Pop-out / dock toggle -->
          <button mat-icon-button class="hdr-btn"
            (click)="toggleFloat()"
            [matTooltip]="isFloating ? 'Dock to sidebar' : 'Pop out to floating window'"
            matTooltipPosition="below">
            <mat-icon>{{ isFloating ? 'picture_in_picture_alt' : 'open_in_new' }}</mat-icon>
          </button>
          <div class="btn-spacer"></div>
          <button mat-icon-button class="hdr-btn" (click)="close()" matTooltip="Close messenger" matTooltipPosition="below">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>

      <!-- View container -->
      <div class="sidebar-content">
        <app-inbox-list *ngIf="activeView === 'inbox'"></app-inbox-list>
        <app-chat-thread
          *ngIf="activeView === 'chat'"
          (lightboxOpen)="openLightbox($event)"
        ></app-chat-thread>
        <app-new-conversation *ngIf="activeView === 'new-conversation'"></app-new-conversation>
        <app-group-manager *ngIf="activeView === 'group-manager'"></app-group-manager>
        <app-ticket-chat *ngIf="activeView === 'ticket'" (lightboxOpen)="openLightbox($event)"></app-ticket-chat>
      </div>

      <div *ngIf="toast" class="messaging-toast" [class.success]="toast.type === 'success'" [class.error]="toast.type === 'error'">
        <mat-icon>{{ toast.type === 'error' ? 'error' : toast.type === 'success' ? 'check_circle' : 'info' }}</mat-icon>
        <span>{{ toast.message }}</span>
      </div>

      <!-- Resize corner (floating mode only) -->
      <div *ngIf="isFloating" class="float-resize-corner" (mousedown)="onFloatResizeStart($event)"></div>
    </div>

    <!-- ── Lightbox: sibling of .sidebar so position:fixed is relative to viewport ── -->
    <div
      *ngIf="lightboxUrl"
      class="lb-overlay"
      [class.lb-detached]="lightboxDetached"
      [style.left.px]="lightboxDetached ? lightboxX : null"
      [style.top.px]="lightboxDetached ? lightboxY : null"
      [style.width.px]="lightboxDetached ? lightboxW : null"
      [style.height.px]="lightboxDetached ? lightboxH : null"
      (click)="onLightboxBackdropClick($event)"
    >
      <div *ngIf="lightboxDetached" class="lb-drag-bar" (mousedown)="onLbDragStart($event)">
        <span class="lb-drag-title">Image viewer</span>
        <div class="lb-drag-actions">
          <button type="button" class="lb-action-btn"
            (click)="$event.stopPropagation(); lightboxDetached = false" title="Fullscreen">
            <mat-icon>fullscreen</mat-icon>
          </button>
          <button type="button" class="lb-action-btn"
            (click)="$event.stopPropagation(); lightboxUrl = null; lightboxDetached = false" title="Close">
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>
      <img [src]="lightboxUrl" class="lb-img" [class.lb-img-detached]="lightboxDetached"
           (click)="$event.stopPropagation()" />
      <ng-container *ngIf="!lightboxDetached">
        <button class="lb-close" (click)="lightboxUrl = null"><mat-icon>close</mat-icon></button>
        <button class="lb-detach-btn" (click)="detachLightbox()" title="Detach to floating window">
          <mat-icon>picture_in_picture</mat-icon>
        </button>
      </ng-container>
      <div *ngIf="lightboxDetached" class="lb-resize-corner" (mousedown)="onLbResizeStart($event)"></div>
    </div>
  `, styles: [".sidebar{position:fixed;top:0;bottom:0;width:400px;background:#041322;z-index:9999;display:flex;flex-direction:column;box-shadow:0 0 40px #0009;transition:transform .3s cubic-bezier(.4,0,.2,1);container-type:inline-size;overscroll-behavior:none}.sidebar,.sidebar *{overscroll-behavior:contain}.sidebar.side-right{right:0;transform:translate(100%)}.sidebar.side-left{left:0;transform:translate(-100%)}.sidebar.open.side-right,.sidebar.open.side-left{transform:translate(0)}.resize-handle{position:absolute;top:0;bottom:0;width:5px;cursor:ew-resize;z-index:1;transition:background .15s}.resize-handle:hover,.resize-handle:active{background:#ffffff26}.resize-handle.handle-left{left:0}.resize-handle.handle-right{right:0}.sidebar-header{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 8px 14px;border-bottom:1px solid rgba(255,255,255,.15);flex-shrink:0;position:relative;z-index:2;min-height:48px}.header-left{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 auto}.header-title{font-size:clamp(11px,5cqw,16px);font-weight:700;color:#fff;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.header-actions{display:flex;align-items:center;gap:0;flex-shrink:0}.btn-spacer{width:12px}.hdr-btn{width:32px;height:32px;min-width:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:6px!important;transition:background .15s,box-shadow .15s;--mdc-icon-button-state-layer-size: 32px}.hdr-btn .mat-mdc-button-touch-target{width:32px;height:32px}.hdr-btn:hover{background:#ffffff26!important;box-shadow:0 2px 8px #0003}.hdr-btn mat-icon{font-size:20px;color:#ffffffd9}@container (max-width: 330px){.sidebar-header{padding:8px 6px 8px 10px}.header-title{display:none}.header-left{flex:0 0 auto;gap:0}.btn-spacer{width:4px}.hdr-btn{width:28px;height:28px;min-width:28px;--mdc-icon-button-state-layer-size: 28px}.hdr-btn mat-icon{font-size:18px}}.sidebar-content{flex:1;overflow:hidden;overscroll-behavior:contain;min-height:0}.messaging-toast{position:absolute;left:16px;right:16px;bottom:16px;z-index:5;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;background:#192a3ff5;border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 26px #00000059;color:#fff;font-size:13px;pointer-events:none}.messaging-toast.success{background:#14532df5;border-color:#22c55e66}.messaging-toast.error{background:#7f1d1df5;border-color:#f8717173}.messaging-toast mat-icon{font-size:18px;width:18px;height:18px}.status-dot{width:8px;height:8px;border-radius:50%;background:#fff6;flex-shrink:0}.status-dot.connected{background:#22c55e;box-shadow:0 0 0 3px #22c55e2e}.status-dot.connecting{background:#f59e0b;animation:blink 1s infinite}.status-dot.disconnected{background:#ef4444;box-shadow:0 0 0 3px #ef444424}@keyframes blink{50%{opacity:.3}}.sidebar.floating{position:fixed!important;right:unset!important;left:80px;top:80px;transform:none!important;border-radius:12px;overflow:hidden;resize:none;min-width:280px;min-height:320px}.sidebar.floating:not(.open){display:none}.drag-handle{cursor:grab;-webkit-user-select:none;user-select:none}.drag-handle:active{cursor:grabbing}.float-resize-corner{position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,rgba(255,255,255,.25) 50%);border-bottom-right-radius:12px}@media (max-width: 480px){.sidebar{width:100%!important}.resize-handle{display:none}}.lb-overlay{position:fixed;inset:0;background:#000000e0;display:flex;align-items:center;justify-content:center;z-index:99999;cursor:pointer}.lb-overlay.lb-detached{inset:unset;background:#0c1f35;border:1px solid rgba(255,255,255,.18);border-radius:12px;box-shadow:0 12px 48px #000000b3;display:flex;flex-direction:column;overflow:hidden;cursor:default;min-width:240px;min-height:200px}.lb-drag-bar{display:flex;align-items:center;justify-content:space-between;padding:6px 8px 6px 12px;background:#041322;border-bottom:1px solid rgba(255,255,255,.12);cursor:grab;flex-shrink:0;-webkit-user-select:none;user-select:none}.lb-drag-bar:active{cursor:grabbing}.lb-drag-title{font-size:12px;color:#fff9;letter-spacing:.4px}.lb-drag-actions{display:flex;gap:2px}.lb-action-btn{background:transparent;border:none;border-radius:6px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#ffffffb3;transition:background .15s}.lb-action-btn:hover{background:#ffffff26}.lb-action-btn mat-icon{font-size:16px;width:16px;height:16px}.lb-img{max-width:92vw;max-height:92vh;border-radius:8px;box-shadow:0 8px 40px #0009;cursor:default}.lb-img.lb-img-detached{max-width:100%;max-height:100%;border-radius:0;box-shadow:none;object-fit:contain;flex:1}.lb-close{position:absolute;top:16px;right:16px;background:#ffffff26;border:none;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#fff;transition:background .15s}.lb-close:hover{background:#ffffff4d}.lb-detach-btn{position:absolute;top:16px;right:60px;background:#ffffff26;border:none;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#fff;transition:background .15s}.lb-detach-btn:hover{background:#ffffff4d}.lb-resize-corner{position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,rgba(255,255,255,.2) 50%);border-bottom-right-radius:12px}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }] });

class MessagingOverlayComponent {
    store;
    auth;
    ticketNotifications;
    isAuthenticated = false;
    constructor(store, auth, ticketNotifications) {
        this.store = store;
        this.auth = auth;
        this.ticketNotifications = ticketNotifications;
    }
    ngOnInit() {
        this.initializeMessagingAuth();
        if (this.auth.isAuthenticated()) {
            this.isAuthenticated = true;
            this.store.initialize();
            this.ticketNotifications.startListening();
        }
        this.auth.session$.subscribe(() => {
            this.isAuthenticated = this.auth.isAuthenticated();
            if (this.isAuthenticated) {
                this.store.initialize();
                this.ticketNotifications.startListening();
            }
            else {
                this.ticketNotifications.stopListening();
            }
        });
    }
    initializeMessagingAuth() {
        // Check if messaging already authenticated
        if (this.auth.isAuthenticated())
            return;
        // Get session from localStorage (host app session)
        const sessionData = localStorage.getItem('session');
        if (!sessionData) {
            return;
        }
        try {
            const parsed = JSON.parse(sessionData);
            const sessionId = parsed.session_id || parsed.sessionId;
            const email = parsed.email || parsed.user_email;
            const userName = parsed.user_name || parsed.name;
            if (!sessionId || !email) {
                return;
            }
            // Create contact from session data
            const tempContactId = email.split('@')[0];
            const contact = {
                contact_id: tempContactId,
                user_gid: sessionId,
                username: userName || tempContactId,
                first_name: userName?.split(' ')[0],
                last_name: userName?.split(' ').slice(1).join(' '),
                email: email,
                company_name: 'CES',
                is_active: true
            };
            // Set messaging session
            this.auth.setSession(sessionId, contact);
        }
        catch {
        }
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingOverlayComponent, deps: [{ token: MessagingStoreService }, { token: AuthService }, { token: TicketNotificationService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: MessagingOverlayComponent, isStandalone: true, selector: "app-messaging-overlay", ngImport: i0, template: `
    <ng-container *ngIf="isAuthenticated">
      <app-floating-button></app-floating-button>
      <app-chat-panel></app-chat-panel>
    </ng-container>
  `, isInline: true, styles: [":host{position:relative;z-index:1000}.cdk-overlay-container{z-index:10000!important}.mat-mdc-tooltip{z-index:10001!important}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "component", type: FloatingButtonComponent, selector: "app-floating-button" }, { kind: "component", type: ChatPanelComponent, selector: "app-chat-panel" }], encapsulation: i0.ViewEncapsulation.None });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessagingOverlayComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-messaging-overlay', standalone: true, imports: [CommonModule, FloatingButtonComponent, ChatPanelComponent], template: `
    <ng-container *ngIf="isAuthenticated">
      <app-floating-button></app-floating-button>
      <app-chat-panel></app-chat-panel>
    </ng-container>
  `, encapsulation: ViewEncapsulation.None, styles: [":host{position:relative;z-index:1000}.cdk-overlay-container{z-index:10000!important}.mat-mdc-tooltip{z-index:10001!important}\n"] }]
        }], ctorParameters: () => [{ type: MessagingStoreService }, { type: AuthService }, { type: TicketNotificationService }] });

class ThreadViewerComponent {
    api;
    auth;
    parentMessage;
    conversationId;
    close = new EventEmitter();
    replies = [];
    replyText = '';
    loading = false;
    isFollowing = true;
    constructor(api, auth) {
        this.api = api;
        this.auth = auth;
    }
    ngOnInit() {
        this.loadThread();
    }
    loadThread() {
        if (!this.parentMessage)
            return;
        this.loading = true;
        this.api.getThreadMessages(this.parentMessage.message_id, this.auth.contactId).subscribe({
            next: (messages) => {
                this.replies = messages;
                this.loading = false;
            },
            error: () => {
                this.loading = false;
            }
        });
    }
    sendReply() {
        if (!this.replyText.trim())
            return;
        this.api.sendThreadReply(this.parentMessage.message_id, this.auth.contactId, this.replyText).subscribe({
            next: () => {
                this.replyText = '';
                this.loadThread();
            },
            error: () => { }
        });
    }
    toggleFollow() {
        this.isFollowing = !this.isFollowing;
    }
    onClose() {
        this.close.emit();
    }
    formatTime(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        if (hours < 24) {
            return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        }
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ThreadViewerComponent, deps: [{ token: MessagingApiService }, { token: AuthService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: ThreadViewerComponent, isStandalone: true, selector: "app-thread-viewer", inputs: { parentMessage: "parentMessage", conversationId: "conversationId" }, outputs: { close: "close" }, ngImport: i0, template: `
    <div class="thread-viewer">
      <div class="thread-header">
        <button mat-icon-button (click)="onClose()">
          <mat-icon>close</mat-icon>
        </button>
        <h3>Thread</h3>
        <button mat-icon-button (click)="toggleFollow()">
          <mat-icon>{{ isFollowing ? 'notifications_active' : 'notifications_off' }}</mat-icon>
        </button>
      </div>

      <div class="parent-message" *ngIf="parentMessage">
        <div class="message-header">
          <strong>{{ parentMessage.sender_name || 'Unknown' }}</strong>
          <span class="timestamp">{{ formatTime(parentMessage.created_at) }}</span>
        </div>
        <div class="message-content">{{ parentMessage.content }}</div>
        <div class="reply-count">{{ replies.length }} {{ replies.length === 1 ? 'reply' : 'replies' }}</div>
      </div>

      <div class="thread-messages" *ngIf="!loading">
        <div *ngFor="let msg of replies" class="thread-message">
          <div class="message-header">
            <strong>{{ msg.sender_name || 'Unknown' }}</strong>
            <span class="timestamp">{{ formatTime(msg.created_at) }}</span>
          </div>
          <div class="message-content">{{ msg.content }}</div>
        </div>
      </div>

      <div class="loading" *ngIf="loading">
        <mat-spinner diameter="30"></mat-spinner>
      </div>

      <div class="thread-input">
        <input 
          type="text" 
          [(ngModel)]="replyText" 
          (keyup.enter)="sendReply()"
          placeholder="Reply in thread..."
        />
        <button mat-icon-button (click)="sendReply()" [disabled]="!replyText.trim()">
          <mat-icon>send</mat-icon>
        </button>
      </div>
    </div>
  `, isInline: true, styles: [".thread-viewer{display:flex;flex-direction:column;height:100%;background:#fff}.thread-header{display:flex;align-items:center;padding:12px;border-bottom:1px solid #e0e0e0;gap:8px}.thread-header h3{flex:1;margin:0;font-size:16px;font-weight:500}.parent-message{padding:16px;background:#f5f5f5;border-bottom:2px solid #1976d2}.message-header{display:flex;justify-content:space-between;margin-bottom:4px;font-size:14px}.timestamp{color:#666;font-size:12px}.message-content{margin:8px 0;line-height:1.4}.reply-count{font-size:12px;color:#1976d2;margin-top:8px}.thread-messages{flex:1;overflow-y:auto;padding:16px}.thread-message{margin-bottom:16px;padding:12px;background:#fafafa;border-radius:8px}.loading{display:flex;justify-content:center;align-items:center;flex:1}.thread-input{display:flex;padding:12px;border-top:1px solid #e0e0e0;gap:8px}.thread-input input{flex:1;padding:8px 12px;border:1px solid #ddd;border-radius:20px;outline:none}.thread-input input:focus{border-color:#1976d2}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatProgressSpinnerModule }, { kind: "component", type: i9.MatProgressSpinner, selector: "mat-progress-spinner, mat-spinner", inputs: ["color", "mode", "value", "diameter", "strokeWidth"], exportAs: ["matProgressSpinner"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ThreadViewerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-thread-viewer', standalone: true, imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule], template: `
    <div class="thread-viewer">
      <div class="thread-header">
        <button mat-icon-button (click)="onClose()">
          <mat-icon>close</mat-icon>
        </button>
        <h3>Thread</h3>
        <button mat-icon-button (click)="toggleFollow()">
          <mat-icon>{{ isFollowing ? 'notifications_active' : 'notifications_off' }}</mat-icon>
        </button>
      </div>

      <div class="parent-message" *ngIf="parentMessage">
        <div class="message-header">
          <strong>{{ parentMessage.sender_name || 'Unknown' }}</strong>
          <span class="timestamp">{{ formatTime(parentMessage.created_at) }}</span>
        </div>
        <div class="message-content">{{ parentMessage.content }}</div>
        <div class="reply-count">{{ replies.length }} {{ replies.length === 1 ? 'reply' : 'replies' }}</div>
      </div>

      <div class="thread-messages" *ngIf="!loading">
        <div *ngFor="let msg of replies" class="thread-message">
          <div class="message-header">
            <strong>{{ msg.sender_name || 'Unknown' }}</strong>
            <span class="timestamp">{{ formatTime(msg.created_at) }}</span>
          </div>
          <div class="message-content">{{ msg.content }}</div>
        </div>
      </div>

      <div class="loading" *ngIf="loading">
        <mat-spinner diameter="30"></mat-spinner>
      </div>

      <div class="thread-input">
        <input 
          type="text" 
          [(ngModel)]="replyText" 
          (keyup.enter)="sendReply()"
          placeholder="Reply in thread..."
        />
        <button mat-icon-button (click)="sendReply()" [disabled]="!replyText.trim()">
          <mat-icon>send</mat-icon>
        </button>
      </div>
    </div>
  `, styles: [".thread-viewer{display:flex;flex-direction:column;height:100%;background:#fff}.thread-header{display:flex;align-items:center;padding:12px;border-bottom:1px solid #e0e0e0;gap:8px}.thread-header h3{flex:1;margin:0;font-size:16px;font-weight:500}.parent-message{padding:16px;background:#f5f5f5;border-bottom:2px solid #1976d2}.message-header{display:flex;justify-content:space-between;margin-bottom:4px;font-size:14px}.timestamp{color:#666;font-size:12px}.message-content{margin:8px 0;line-height:1.4}.reply-count{font-size:12px;color:#1976d2;margin-top:8px}.thread-messages{flex:1;overflow-y:auto;padding:16px}.thread-message{margin-bottom:16px;padding:12px;background:#fafafa;border-radius:8px}.loading{display:flex;justify-content:center;align-items:center;flex:1}.thread-input{display:flex;padding:12px;border-top:1px solid #e0e0e0;gap:8px}.thread-input input{flex:1;padding:8px 12px;border:1px solid #ddd;border-radius:20px;outline:none}.thread-input input:focus{border-color:#1976d2}\n"] }]
        }], ctorParameters: () => [{ type: MessagingApiService }, { type: AuthService }], propDecorators: { parentMessage: [{
                type: Input
            }], conversationId: [{
                type: Input
            }], close: [{
                type: Output
            }] } });

class ReactionPickerComponent {
    show = false;
    align = 'left';
    emojiSelected = new EventEmitter();
    emojis = ['👍', '❤️', '😂', '😮', '😢', '🎉', '🔥', '👏'];
    selectEmoji(emoji) {
        this.emojiSelected.emit(emoji);
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ReactionPickerComponent, deps: [], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: ReactionPickerComponent, isStandalone: true, selector: "app-reaction-picker", inputs: { show: "show", align: "align" }, outputs: { emojiSelected: "emojiSelected" }, ngImport: i0, template: `
    <div class="reaction-picker" *ngIf="show" [class.align-right]="align === 'right'">
      <button 
        *ngFor="let emoji of emojis" 
        mat-icon-button 
        (click)="selectEmoji(emoji)"
        [matTooltip]="emoji"
        class="emoji-btn"
      >
        {{ emoji }}
      </button>
    </div>
  `, isInline: true, styles: [".reaction-picker{display:flex;gap:2px;align-items:center;justify-content:center;padding:5px 6px;background:linear-gradient(180deg,#1f4bd8,#173396);border:1px solid rgba(255,255,255,.24);border-radius:10px;box-shadow:0 6px 14px #00000038;position:absolute;z-index:1000;bottom:100%;left:0;margin-bottom:3px;white-space:nowrap;overflow:visible}.reaction-picker.align-right{left:auto;right:0}.emoji-btn{font-size:16px;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;line-height:1;border-radius:7px;transition:transform .2s}.emoji-btn:hover{transform:scale(1.12);background:#ffffff2e}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: ReactionPickerComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-reaction-picker', standalone: true, imports: [CommonModule, MatIconModule, MatButtonModule, MatTooltipModule], template: `
    <div class="reaction-picker" *ngIf="show" [class.align-right]="align === 'right'">
      <button 
        *ngFor="let emoji of emojis" 
        mat-icon-button 
        (click)="selectEmoji(emoji)"
        [matTooltip]="emoji"
        class="emoji-btn"
      >
        {{ emoji }}
      </button>
    </div>
  `, styles: [".reaction-picker{display:flex;gap:2px;align-items:center;justify-content:center;padding:5px 6px;background:linear-gradient(180deg,#1f4bd8,#173396);border:1px solid rgba(255,255,255,.24);border-radius:10px;box-shadow:0 6px 14px #00000038;position:absolute;z-index:1000;bottom:100%;left:0;margin-bottom:3px;white-space:nowrap;overflow:visible}.reaction-picker.align-right{left:auto;right:0}.emoji-btn{font-size:16px;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;line-height:1;border-radius:7px;transition:transform .2s}.emoji-btn:hover{transform:scale(1.12);background:#ffffff2e}\n"] }]
        }], propDecorators: { show: [{
                type: Input
            }], align: [{
                type: Input
            }], emojiSelected: [{
                type: Output
            }] } });

class MessageActionsComponent {
    message;
    currentUserId;
    canPin = false;
    reply = new EventEmitter();
    react = new EventEmitter();
    edit = new EventEmitter();
    delete = new EventEmitter();
    pin = new EventEmitter();
    copy = new EventEmitter();
    get canEdit() {
        return (this.message.sender_id === this.currentUserId &&
            this.message.message_type === 'TEXT' &&
            !this.isDeleted &&
            !String(this.message.message_id || '').startsWith('temp-'));
    }
    get canDelete() {
        return ((this.message.sender_id === this.currentUserId || this.canPin) &&
            !this.isDeleted &&
            !String(this.message.message_id || '').startsWith('temp-'));
    }
    get isDeleted() {
        return Boolean(this.message.is_deleted || this.message.deleted_at || this.message.content === '[deleted]');
    }
    onReply() {
        this.reply.emit(this.message);
    }
    onReact() {
        this.react.emit(this.message);
    }
    onEdit() {
        this.edit.emit(this.message);
    }
    onDelete() {
        if (confirm('Delete this message?')) {
            this.delete.emit(this.message);
        }
    }
    onPin() {
        this.pin.emit(this.message);
    }
    onCopy() {
        if (this.message.content) {
            navigator.clipboard.writeText(this.message.content);
        }
        this.copy.emit(this.message);
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessageActionsComponent, deps: [], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: MessageActionsComponent, isStandalone: true, selector: "app-message-actions", inputs: { message: "message", currentUserId: "currentUserId", canPin: "canPin" }, outputs: { reply: "reply", react: "react", edit: "edit", delete: "delete", pin: "pin", copy: "copy" }, ngImport: i0, template: `
    <div class="message-actions">
      <button mat-icon-button [matMenuTriggerFor]="menu" class="more-btn">
        <mat-icon>more_vert</mat-icon>
      </button>
      
      <mat-menu #menu="matMenu">
        <button mat-menu-item (click)="onReply()">
          <mat-icon>reply</mat-icon>
          <span>Reply in thread</span>
        </button>
        
        <button mat-menu-item (click)="onReact()">
          <mat-icon>add_reaction</mat-icon>
          <span>Add reaction</span>
        </button>
        
        <button mat-menu-item *ngIf="canEdit" (click)="onEdit()">
          <mat-icon>edit</mat-icon>
          <span>Edit message</span>
        </button>
        
        <button mat-menu-item (click)="onPin()">
          <mat-icon>{{ message.is_pinned ? 'push_pin' : 'push_pin' }}</mat-icon>
          <span>{{ message.is_pinned ? 'Unpin' : 'Pin' }} message</span>
        </button>
        
        <button mat-menu-item (click)="onCopy()">
          <mat-icon>content_copy</mat-icon>
          <span>Copy text</span>
        </button>
        
        <button mat-menu-item *ngIf="canDelete" (click)="onDelete()" class="delete-action">
          <mat-icon>delete</mat-icon>
          <span>Delete message</span>
        </button>
      </mat-menu>
    </div>
  `, isInline: true, styles: [".message-actions{opacity:0;transition:opacity .2s}:host:hover .message-actions,.message-actions:focus-within{opacity:1}.more-btn{width:28px;height:28px;line-height:28px}.more-btn mat-icon{font-size:18px;width:18px;height:18px}.delete-action{color:#d32f2f}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatMenuModule }, { kind: "component", type: i4$1.MatMenu, selector: "mat-menu", inputs: ["backdropClass", "aria-label", "aria-labelledby", "aria-describedby", "xPosition", "yPosition", "overlapTrigger", "hasBackdrop", "class", "classList"], outputs: ["closed", "close"], exportAs: ["matMenu"] }, { kind: "component", type: i4$1.MatMenuItem, selector: "[mat-menu-item]", inputs: ["role", "disabled", "disableRipple"], exportAs: ["matMenuItem"] }, { kind: "directive", type: i4$1.MatMenuTrigger, selector: "[mat-menu-trigger-for], [matMenuTriggerFor]", inputs: ["mat-menu-trigger-for", "matMenuTriggerFor", "matMenuTriggerData", "matMenuTriggerRestoreFocus"], outputs: ["menuOpened", "onMenuOpen", "menuClosed", "onMenuClose"], exportAs: ["matMenuTrigger"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MessageActionsComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-message-actions', standalone: true, imports: [CommonModule, MatIconModule, MatButtonModule, MatMenuModule], template: `
    <div class="message-actions">
      <button mat-icon-button [matMenuTriggerFor]="menu" class="more-btn">
        <mat-icon>more_vert</mat-icon>
      </button>
      
      <mat-menu #menu="matMenu">
        <button mat-menu-item (click)="onReply()">
          <mat-icon>reply</mat-icon>
          <span>Reply in thread</span>
        </button>
        
        <button mat-menu-item (click)="onReact()">
          <mat-icon>add_reaction</mat-icon>
          <span>Add reaction</span>
        </button>
        
        <button mat-menu-item *ngIf="canEdit" (click)="onEdit()">
          <mat-icon>edit</mat-icon>
          <span>Edit message</span>
        </button>
        
        <button mat-menu-item (click)="onPin()">
          <mat-icon>{{ message.is_pinned ? 'push_pin' : 'push_pin' }}</mat-icon>
          <span>{{ message.is_pinned ? 'Unpin' : 'Pin' }} message</span>
        </button>
        
        <button mat-menu-item (click)="onCopy()">
          <mat-icon>content_copy</mat-icon>
          <span>Copy text</span>
        </button>
        
        <button mat-menu-item *ngIf="canDelete" (click)="onDelete()" class="delete-action">
          <mat-icon>delete</mat-icon>
          <span>Delete message</span>
        </button>
      </mat-menu>
    </div>
  `, styles: [".message-actions{opacity:0;transition:opacity .2s}:host:hover .message-actions,.message-actions:focus-within{opacity:1}.more-btn{width:28px;height:28px;line-height:28px}.more-btn mat-icon{font-size:18px;width:18px;height:18px}.delete-action{color:#d32f2f}\n"] }]
        }], propDecorators: { message: [{
                type: Input
            }], currentUserId: [{
                type: Input
            }], canPin: [{
                type: Input
            }], reply: [{
                type: Output
            }], react: [{
                type: Output
            }], edit: [{
                type: Output
            }], delete: [{
                type: Output
            }], pin: [{
                type: Output
            }], copy: [{
                type: Output
            }] } });

class PresenceIndicatorComponent {
    status = 'offline';
    lastSeen;
    customStatus;
    getTooltip() {
        if (this.customStatus)
            return this.customStatus;
        switch (this.status) {
            case 'online': return 'Online';
            case 'away': return 'Away';
            case 'busy': return 'Busy';
            case 'offline':
                if (this.lastSeen) {
                    return `Last seen ${this.formatLastSeen(this.lastSeen)}`;
                }
                return 'Offline';
            default: return '';
        }
    }
    formatLastSeen(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const minutes = Math.floor(diff / (1000 * 60));
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);
        if (minutes < 1)
            return 'just now';
        if (minutes < 60)
            return `${minutes}m ago`;
        if (hours < 24)
            return `${hours}h ago`;
        if (days < 7)
            return `${days}d ago`;
        return date.toLocaleDateString();
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: PresenceIndicatorComponent, deps: [], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: PresenceIndicatorComponent, isStandalone: true, selector: "app-presence-indicator", inputs: { status: "status", lastSeen: "lastSeen", customStatus: "customStatus" }, ngImport: i0, template: `
    <div 
      class="presence-indicator" 
      [class.online]="status === 'online'"
      [class.away]="status === 'away'"
      [class.busy]="status === 'busy'"
      [class.offline]="status === 'offline'"
      [matTooltip]="getTooltip()"
    ></div>
  `, isInline: true, styles: [".presence-indicator{width:10px;height:10px;border-radius:50%;border:2px solid white;position:absolute;bottom:0;right:0}.presence-indicator.online{background-color:#4caf50}.presence-indicator.away{background-color:#ff9800}.presence-indicator.busy{background-color:#f44336}.presence-indicator.offline{background-color:#9e9e9e}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "ngmodule", type: MatTooltipModule }, { kind: "directive", type: i8.MatTooltip, selector: "[matTooltip]", inputs: ["matTooltipPosition", "matTooltipPositionAtOrigin", "matTooltipDisabled", "matTooltipShowDelay", "matTooltipHideDelay", "matTooltipTouchGestures", "matTooltip", "matTooltipClass"], exportAs: ["matTooltip"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: PresenceIndicatorComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-presence-indicator', standalone: true, imports: [CommonModule, MatTooltipModule], template: `
    <div 
      class="presence-indicator" 
      [class.online]="status === 'online'"
      [class.away]="status === 'away'"
      [class.busy]="status === 'busy'"
      [class.offline]="status === 'offline'"
      [matTooltip]="getTooltip()"
    ></div>
  `, styles: [".presence-indicator{width:10px;height:10px;border-radius:50%;border:2px solid white;position:absolute;bottom:0;right:0}.presence-indicator.online{background-color:#4caf50}.presence-indicator.away{background-color:#ff9800}.presence-indicator.busy{background-color:#f44336}.presence-indicator.offline{background-color:#9e9e9e}\n"] }]
        }], propDecorators: { status: [{
                type: Input
            }], lastSeen: [{
                type: Input
            }], customStatus: [{
                type: Input
            }] } });

class TypingIndicatorComponent {
    typingUsers = [];
    get isTyping() {
        return this.typingUsers.length > 0;
    }
    get typingText() {
        if (this.typingUsers.length === 0)
            return '';
        if (this.typingUsers.length === 1)
            return `${this.typingUsers[0]} is typing`;
        if (this.typingUsers.length === 2)
            return `${this.typingUsers[0]} and ${this.typingUsers[1]} are typing`;
        return `${this.typingUsers.length} people are typing`;
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TypingIndicatorComponent, deps: [], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: TypingIndicatorComponent, isStandalone: true, selector: "app-typing-indicator", inputs: { typingUsers: "typingUsers" }, ngImport: i0, template: `
    <div class="typing-indicator" *ngIf="isTyping">
      <span class="typing-text">{{ typingText }}</span>
      <span class="dots">
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
      </span>
    </div>
  `, isInline: true, styles: [".typing-indicator{display:flex;align-items:center;padding:8px 16px;font-size:13px;color:#666;gap:8px}.typing-text{font-style:italic}.dots{display:flex;gap:4px}.dot{width:4px;height:4px;background-color:#666;border-radius:50%;animation:typing 1.4s infinite}.dot:nth-child(2){animation-delay:.2s}.dot:nth-child(3){animation-delay:.4s}@keyframes typing{0%,60%,to{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-4px)}}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: TypingIndicatorComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-typing-indicator', standalone: true, imports: [CommonModule], template: `
    <div class="typing-indicator" *ngIf="isTyping">
      <span class="typing-text">{{ typingText }}</span>
      <span class="dots">
        <span class="dot"></span>
        <span class="dot"></span>
        <span class="dot"></span>
      </span>
    </div>
  `, styles: [".typing-indicator{display:flex;align-items:center;padding:8px 16px;font-size:13px;color:#666;gap:8px}.typing-text{font-style:italic}.dots{display:flex;gap:4px}.dot{width:4px;height:4px;background-color:#666;border-radius:50%;animation:typing 1.4s infinite}.dot:nth-child(2){animation-delay:.2s}.dot:nth-child(3){animation-delay:.4s}@keyframes typing{0%,60%,to{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-4px)}}\n"] }]
        }], propDecorators: { typingUsers: [{
                type: Input
            }] } });

class SearchPanelComponent {
    api;
    auth;
    close = new EventEmitter();
    messageSelected = new EventEmitter();
    query = '';
    filters = {};
    showFilters = false;
    results = [];
    loading = false;
    searchSubject = new Subject();
    constructor(api, auth) {
        this.api = api;
        this.auth = auth;
        this.searchSubject.pipe(debounceTime(300)).subscribe(() => {
            this.performSearch();
        });
    }
    onQueryChange() {
        this.searchSubject.next(this.query);
    }
    performSearch() {
        if (!this.query.trim()) {
            this.results = [];
            return;
        }
        const contactId = this.auth.contactId;
        if (!contactId) {
            this.loading = false;
            return;
        }
        this.loading = true;
        const conversationId = this.filters.conversation_id?.toString();
        this.api.searchMessages(contactId, this.query, conversationId).subscribe({
            next: (messages) => {
                this.results = messages;
                this.loading = false;
            },
            error: () => {
                this.loading = false;
            }
        });
    }
    clearSearch() {
        this.query = '';
        this.results = [];
    }
    selectMessage(msg) {
        this.messageSelected.emit(msg);
    }
    onClose() {
        this.close.emit();
    }
    formatDate(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }
    highlightQuery(text) {
        if (!this.query)
            return text;
        const regex = new RegExp(`(${this.query})`, 'gi');
        return text.replace(regex, '<mark>$1</mark>');
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: SearchPanelComponent, deps: [{ token: MessagingApiService }, { token: AuthService }], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: SearchPanelComponent, isStandalone: true, selector: "app-search-panel", outputs: { close: "close", messageSelected: "messageSelected" }, ngImport: i0, template: `
    <div class="search-panel">
      <div class="search-header">
        <h3>Search Messages</h3>
        <button mat-icon-button (click)="onClose()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="search-input-container">
        <mat-form-field appearance="outline" class="search-field">
          <mat-icon matPrefix>search</mat-icon>
          <input 
            matInput 
            [(ngModel)]="query" 
            (ngModelChange)="onQueryChange()"
            placeholder="Search messages..."
          />
          <button mat-icon-button matSuffix *ngIf="query" (click)="clearSearch()">
            <mat-icon>clear</mat-icon>
          </button>
        </mat-form-field>

        <button mat-button (click)="showFilters = !showFilters">
          <mat-icon>filter_list</mat-icon>
          Filters
        </button>
      </div>

      <div class="filters" *ngIf="showFilters">
        <mat-form-field appearance="outline">
          <mat-label>From User</mat-label>
          <input matInput [(ngModel)]="filters.user_id" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Date From</mat-label>
          <input matInput [matDatepicker]="pickerFrom" [(ngModel)]="filters.date_from" />
          <mat-datepicker-toggle matSuffix [for]="pickerFrom"></mat-datepicker-toggle>
          <mat-datepicker #pickerFrom></mat-datepicker>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Date To</mat-label>
          <input matInput [matDatepicker]="pickerTo" [(ngModel)]="filters.date_to" />
          <mat-datepicker-toggle matSuffix [for]="pickerTo"></mat-datepicker-toggle>
          <mat-datepicker #pickerTo></mat-datepicker>
        </mat-form-field>
      </div>

      <div class="search-results">
        <div *ngIf="loading" class="loading">
          <mat-spinner diameter="40"></mat-spinner>
        </div>

        <div *ngIf="!loading && results.length === 0 && query" class="no-results">
          No messages found
        </div>

        <div *ngFor="let msg of results" class="result-item" (click)="selectMessage(msg)">
          <div class="result-header">
            <strong>{{ msg.sender_name || 'Unknown' }}</strong>
            <span class="timestamp">{{ formatDate(msg.created_at) }}</span>
          </div>
          <div class="result-content" [innerHTML]="highlightQuery(msg.content || '')"></div>
        </div>
      </div>
    </div>
  `, isInline: true, styles: [".search-panel{display:flex;flex-direction:column;height:100%;background:#fff}.search-header{display:flex;justify-content:space-between;align-items:center;padding:16px;border-bottom:1px solid #e0e0e0}.search-header h3{margin:0;font-size:18px;font-weight:500}.search-input-container{padding:16px;border-bottom:1px solid #e0e0e0}.search-field{width:100%;margin-bottom:8px}.filters{padding:16px;background:#f5f5f5;display:flex;flex-direction:column;gap:12px}.search-results{flex:1;overflow-y:auto;padding:16px}.loading{display:flex;justify-content:center;padding:32px}.no-results{text-align:center;color:#666;padding:32px}.result-item{padding:12px;border-bottom:1px solid #e0e0e0;cursor:pointer;transition:background .2s}.result-item:hover{background:#f5f5f5}.result-header{display:flex;justify-content:space-between;margin-bottom:4px;font-size:14px}.timestamp{color:#666;font-size:12px}.result-content{font-size:14px;color:#333;line-height:1.4}.result-content ::ng-deep mark{background-color:#ffeb3b;padding:2px 4px;border-radius:2px}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }, { kind: "ngmodule", type: MatIconModule }, { kind: "component", type: i5.MatIcon, selector: "mat-icon", inputs: ["color", "inline", "svgIcon", "fontSet", "fontIcon"], exportAs: ["matIcon"] }, { kind: "ngmodule", type: MatButtonModule }, { kind: "component", type: i6.MatButton, selector: "    button[mat-button], button[mat-raised-button], button[mat-flat-button],    button[mat-stroked-button]  ", exportAs: ["matButton"] }, { kind: "component", type: i6.MatIconButton, selector: "button[mat-icon-button]", exportAs: ["matButton"] }, { kind: "ngmodule", type: MatInputModule }, { kind: "directive", type: i7$1.MatInput, selector: "input[matInput], textarea[matInput], select[matNativeControl],      input[matNativeControl], textarea[matNativeControl]", inputs: ["disabled", "id", "placeholder", "name", "required", "type", "errorStateMatcher", "aria-describedby", "value", "readonly"], exportAs: ["matInput"] }, { kind: "component", type: i8$1.MatFormField, selector: "mat-form-field", inputs: ["hideRequiredMarker", "color", "floatLabel", "appearance", "subscriptSizing", "hintLabel"], exportAs: ["matFormField"] }, { kind: "directive", type: i8$1.MatLabel, selector: "mat-label" }, { kind: "directive", type: i8$1.MatPrefix, selector: "[matPrefix], [matIconPrefix], [matTextPrefix]", inputs: ["matTextPrefix"] }, { kind: "directive", type: i8$1.MatSuffix, selector: "[matSuffix], [matIconSuffix], [matTextSuffix]", inputs: ["matTextSuffix"] }, { kind: "ngmodule", type: MatFormFieldModule }, { kind: "ngmodule", type: MatProgressSpinnerModule }, { kind: "component", type: i9.MatProgressSpinner, selector: "mat-progress-spinner, mat-spinner", inputs: ["color", "mode", "value", "diameter", "strokeWidth"], exportAs: ["matProgressSpinner"] }, { kind: "ngmodule", type: MatDatepickerModule }, { kind: "component", type: i10.MatDatepicker, selector: "mat-datepicker", exportAs: ["matDatepicker"] }, { kind: "directive", type: i10.MatDatepickerInput, selector: "input[matDatepicker]", inputs: ["matDatepicker", "min", "max", "matDatepickerFilter"], exportAs: ["matDatepickerInput"] }, { kind: "component", type: i10.MatDatepickerToggle, selector: "mat-datepicker-toggle", inputs: ["for", "tabIndex", "aria-label", "disabled", "disableRipple"], exportAs: ["matDatepickerToggle"] }, { kind: "ngmodule", type: MatNativeDateModule }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: SearchPanelComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-search-panel', standalone: true, imports: [
                        CommonModule,
                        FormsModule,
                        MatIconModule,
                        MatButtonModule,
                        MatInputModule,
                        MatFormFieldModule,
                        MatProgressSpinnerModule,
                        MatDatepickerModule,
                        MatNativeDateModule
                    ], template: `
    <div class="search-panel">
      <div class="search-header">
        <h3>Search Messages</h3>
        <button mat-icon-button (click)="onClose()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <div class="search-input-container">
        <mat-form-field appearance="outline" class="search-field">
          <mat-icon matPrefix>search</mat-icon>
          <input 
            matInput 
            [(ngModel)]="query" 
            (ngModelChange)="onQueryChange()"
            placeholder="Search messages..."
          />
          <button mat-icon-button matSuffix *ngIf="query" (click)="clearSearch()">
            <mat-icon>clear</mat-icon>
          </button>
        </mat-form-field>

        <button mat-button (click)="showFilters = !showFilters">
          <mat-icon>filter_list</mat-icon>
          Filters
        </button>
      </div>

      <div class="filters" *ngIf="showFilters">
        <mat-form-field appearance="outline">
          <mat-label>From User</mat-label>
          <input matInput [(ngModel)]="filters.user_id" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Date From</mat-label>
          <input matInput [matDatepicker]="pickerFrom" [(ngModel)]="filters.date_from" />
          <mat-datepicker-toggle matSuffix [for]="pickerFrom"></mat-datepicker-toggle>
          <mat-datepicker #pickerFrom></mat-datepicker>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Date To</mat-label>
          <input matInput [matDatepicker]="pickerTo" [(ngModel)]="filters.date_to" />
          <mat-datepicker-toggle matSuffix [for]="pickerTo"></mat-datepicker-toggle>
          <mat-datepicker #pickerTo></mat-datepicker>
        </mat-form-field>
      </div>

      <div class="search-results">
        <div *ngIf="loading" class="loading">
          <mat-spinner diameter="40"></mat-spinner>
        </div>

        <div *ngIf="!loading && results.length === 0 && query" class="no-results">
          No messages found
        </div>

        <div *ngFor="let msg of results" class="result-item" (click)="selectMessage(msg)">
          <div class="result-header">
            <strong>{{ msg.sender_name || 'Unknown' }}</strong>
            <span class="timestamp">{{ formatDate(msg.created_at) }}</span>
          </div>
          <div class="result-content" [innerHTML]="highlightQuery(msg.content || '')"></div>
        </div>
      </div>
    </div>
  `, styles: [".search-panel{display:flex;flex-direction:column;height:100%;background:#fff}.search-header{display:flex;justify-content:space-between;align-items:center;padding:16px;border-bottom:1px solid #e0e0e0}.search-header h3{margin:0;font-size:18px;font-weight:500}.search-input-container{padding:16px;border-bottom:1px solid #e0e0e0}.search-field{width:100%;margin-bottom:8px}.filters{padding:16px;background:#f5f5f5;display:flex;flex-direction:column;gap:12px}.search-results{flex:1;overflow-y:auto;padding:16px}.loading{display:flex;justify-content:center;padding:32px}.no-results{text-align:center;color:#666;padding:32px}.result-item{padding:12px;border-bottom:1px solid #e0e0e0;cursor:pointer;transition:background .2s}.result-item:hover{background:#f5f5f5}.result-header{display:flex;justify-content:space-between;margin-bottom:4px;font-size:14px}.timestamp{color:#666;font-size:12px}.result-content{font-size:14px;color:#333;line-height:1.4}.result-content ::ng-deep mark{background-color:#ffeb3b;padding:2px 4px;border-radius:2px}\n"] }]
        }], ctorParameters: () => [{ type: MessagingApiService }, { type: AuthService }], propDecorators: { close: [{
                type: Output
            }], messageSelected: [{
                type: Output
            }] } });

class MentionInputComponent {
    placeholder = 'Type a message...';
    contacts = [];
    textChange = new EventEmitter();
    mention = new EventEmitter();
    textInput;
    text = '';
    showSuggestions = false;
    filteredContacts = [];
    selectedIndex = 0;
    mentionStart = -1;
    mentionQuery = '';
    onTextChange() {
        this.textChange.emit(this.text);
        this.checkForMention();
    }
    checkForMention() {
        const cursorPos = this.textInput.nativeElement.selectionStart;
        const textBeforeCursor = this.text.substring(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf('@');
        if (lastAtIndex === -1) {
            this.showSuggestions = false;
            return;
        }
        const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1);
        if (/\s/.test(textAfterAt)) {
            this.showSuggestions = false;
            return;
        }
        this.mentionStart = lastAtIndex;
        this.mentionQuery = textAfterAt.toLowerCase();
        this.filterContacts();
        this.showSuggestions = this.filteredContacts.length > 0;
        this.selectedIndex = 0;
    }
    filterContacts() {
        if (!this.mentionQuery) {
            this.filteredContacts = this.contacts.slice(0, 5);
            return;
        }
        this.filteredContacts = this.contacts.filter(c => {
            const name = (c.username || c.first_name || c.email).toLowerCase();
            return name.includes(this.mentionQuery);
        }).slice(0, 5);
    }
    selectContact(contact) {
        const displayName = contact.username || contact.first_name || contact.email;
        const before = this.text.substring(0, this.mentionStart);
        const after = this.text.substring(this.textInput.nativeElement.selectionStart);
        this.text = `${before}@${displayName} ${after}`;
        this.showSuggestions = false;
        this.mention.emit(contact);
        this.textChange.emit(this.text);
        setTimeout(() => {
            const newPos = this.mentionStart + displayName.length + 2;
            this.textInput.nativeElement.setSelectionRange(newPos, newPos);
            this.textInput.nativeElement.focus();
        });
    }
    onKeyDown(event) {
        if (!this.showSuggestions)
            return;
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                this.selectedIndex = Math.min(this.selectedIndex + 1, this.filteredContacts.length - 1);
                break;
            case 'ArrowUp':
                event.preventDefault();
                this.selectedIndex = Math.max(this.selectedIndex - 1, 0);
                break;
            case 'Enter':
                if (this.filteredContacts[this.selectedIndex]) {
                    event.preventDefault();
                    this.selectContact(this.filteredContacts[this.selectedIndex]);
                }
                break;
            case 'Escape':
                this.showSuggestions = false;
                break;
        }
    }
    getText() {
        return this.text;
    }
    setText(value) {
        this.text = value;
    }
    clear() {
        this.text = '';
        this.showSuggestions = false;
    }
    static ɵfac = i0.ɵɵngDeclareFactory({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MentionInputComponent, deps: [], target: i0.ɵɵFactoryTarget.Component });
    static ɵcmp = i0.ɵɵngDeclareComponent({ minVersion: "14.0.0", version: "17.3.12", type: MentionInputComponent, isStandalone: true, selector: "app-mention-input", inputs: { placeholder: "placeholder", contacts: "contacts" }, outputs: { textChange: "textChange", mention: "mention" }, viewQueries: [{ propertyName: "textInput", first: true, predicate: ["textInput"], descendants: true }], ngImport: i0, template: `
    <div class="mention-input-container">
      <textarea
        #textInput
        [(ngModel)]="text"
        (ngModelChange)="onTextChange()"
        (keydown)="onKeyDown($event)"
        [placeholder]="placeholder"
        rows="1"
      ></textarea>

      <div class="mention-suggestions" *ngIf="showSuggestions">
        <div 
          *ngFor="let contact of filteredContacts; let i = index"
          class="suggestion-item"
          [class.selected]="i === selectedIndex"
          (click)="selectContact(contact)"
          (mouseenter)="selectedIndex = i"
        >
          <strong>{{ contact.username || contact.first_name || contact.email }}</strong>
          <span class="email">{{ contact.email }}</span>
        </div>
      </div>
    </div>
  `, isInline: true, styles: [".mention-input-container{position:relative;width:100%}textarea{width:100%;padding:8px 12px;border:1px solid #ddd;border-radius:4px;resize:vertical;font-family:inherit;font-size:14px;outline:none}textarea:focus{border-color:#1976d2}.mention-suggestions{position:absolute;bottom:100%;left:0;right:0;background:#fff;border:1px solid #ddd;border-radius:4px;box-shadow:0 2px 8px #00000026;max-height:200px;overflow-y:auto;margin-bottom:4px;z-index:1000}.suggestion-item{padding:8px 12px;cursor:pointer;display:flex;flex-direction:column;gap:2px}.suggestion-item:hover,.suggestion-item.selected{background:#f5f5f5}.suggestion-item strong{font-size:14px}.suggestion-item .email{font-size:12px;color:#666}\n"], dependencies: [{ kind: "ngmodule", type: CommonModule }, { kind: "directive", type: i3.NgForOf, selector: "[ngFor][ngForOf]", inputs: ["ngForOf", "ngForTrackBy", "ngForTemplate"] }, { kind: "directive", type: i3.NgIf, selector: "[ngIf]", inputs: ["ngIf", "ngIfThen", "ngIfElse"] }, { kind: "ngmodule", type: FormsModule }, { kind: "directive", type: i4.DefaultValueAccessor, selector: "input:not([type=checkbox])[formControlName],textarea[formControlName],input:not([type=checkbox])[formControl],textarea[formControl],input:not([type=checkbox])[ngModel],textarea[ngModel],[ngDefaultControl]" }, { kind: "directive", type: i4.NgControlStatus, selector: "[formControlName],[ngModel],[formControl]" }, { kind: "directive", type: i4.NgModel, selector: "[ngModel]:not([formControlName]):not([formControl])", inputs: ["name", "disabled", "ngModel", "ngModelOptions"], outputs: ["ngModelChange"], exportAs: ["ngModel"] }] });
}
i0.ɵɵngDeclareClassMetadata({ minVersion: "12.0.0", version: "17.3.12", ngImport: i0, type: MentionInputComponent, decorators: [{
            type: Component,
            args: [{ selector: 'app-mention-input', standalone: true, imports: [CommonModule, FormsModule], template: `
    <div class="mention-input-container">
      <textarea
        #textInput
        [(ngModel)]="text"
        (ngModelChange)="onTextChange()"
        (keydown)="onKeyDown($event)"
        [placeholder]="placeholder"
        rows="1"
      ></textarea>

      <div class="mention-suggestions" *ngIf="showSuggestions">
        <div 
          *ngFor="let contact of filteredContacts; let i = index"
          class="suggestion-item"
          [class.selected]="i === selectedIndex"
          (click)="selectContact(contact)"
          (mouseenter)="selectedIndex = i"
        >
          <strong>{{ contact.username || contact.first_name || contact.email }}</strong>
          <span class="email">{{ contact.email }}</span>
        </div>
      </div>
    </div>
  `, styles: [".mention-input-container{position:relative;width:100%}textarea{width:100%;padding:8px 12px;border:1px solid #ddd;border-radius:4px;resize:vertical;font-family:inherit;font-size:14px;outline:none}textarea:focus{border-color:#1976d2}.mention-suggestions{position:absolute;bottom:100%;left:0;right:0;background:#fff;border:1px solid #ddd;border-radius:4px;box-shadow:0 2px 8px #00000026;max-height:200px;overflow-y:auto;margin-bottom:4px;z-index:1000}.suggestion-item{padding:8px 12px;cursor:pointer;display:flex;flex-direction:column;gap:2px}.suggestion-item:hover,.suggestion-item.selected{background:#f5f5f5}.suggestion-item strong{font-size:14px}.suggestion-item .email{font-size:12px;color:#666}\n"] }]
        }], propDecorators: { placeholder: [{
                type: Input
            }], contacts: [{
                type: Input
            }], textChange: [{
                type: Output
            }], mention: [{
                type: Output
            }], textInput: [{
                type: ViewChild,
                args: ['textInput']
            }] } });

// ── Configuration ──

/**
 * Generated bundle index. Do not edit.
 */

export { AuthService, ChatPanelComponent, ChatThreadComponent, FloatingButtonComponent, GroupManagerComponent, InboxListComponent, MESSAGING_CONFIG, MentionInputComponent, MessageActionsComponent, MessageInputComponent, MessagingApiService, MessagingAuthBridgeService, MessagingFileService, MessagingOverlayComponent, MessagingStoreService, MessagingWebSocketService, NewConversationComponent, PresenceIndicatorComponent, ReactionPickerComponent, SearchPanelComponent, ThreadViewerComponent, TicketNotificationService, TypingIndicatorComponent, createContactFromUser, getContactDisplayName, getMessageSenderName, isProjectConversation };
//# sourceMappingURL=coreline-engineering-solutions-messaging.mjs.map
