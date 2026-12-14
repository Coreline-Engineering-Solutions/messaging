import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MessagingConfig } from '../messaging.config';
import { AuthService } from './auth.service';
import { InboxItem, Message, Contact, Conversation, ConversationParticipant } from '../models/messaging.models';
import * as i0 from "@angular/core";
export interface EligibleProjectUsersResponse {
    db_gid: string;
    project_gid: string;
    project_name?: string;
    users: Contact[];
}
export interface ProjectSubgroupPayload {
    name: string;
    subject?: string | null;
    participant_ids?: string[];
}
export declare class MessagingApiService {
    private http;
    private auth;
    private config;
    private base;
    private activeDbGid;
    constructor(http: HttpClient, auth: AuthService, config: MessagingConfig);
    private authOptions;
    private sessionBody;
    setActiveDbGid(dbGid: string | null | undefined): void;
    getActiveDbGid(): string | null;
    getInbox(contactId: string): Observable<InboxItem[]>;
    getMessages(conversationId: string, contactId: string, beforeMessageId?: string, limit?: number): Observable<Message[]>;
    sendMessage(conversationId: string, senderContactId: string, content: string, messageType?: 'TEXT' | 'IMAGE' | 'SYSTEM', mediaUrl?: string): Observable<any>;
    sendDirectMessage(senderContactId: string, recipientContactId: string, content: string, messageType?: 'TEXT' | 'IMAGE'): Observable<any>;
    markConversationRead(conversationId: string, contactId: string): Observable<any>;
    createConversation(creatorContactId: string, participantContactIds: string[], name?: string): Observable<Conversation>;
    getDirectConversation(contactA: string, contactB: string): Observable<any>;
    getConversationParticipants(conversationId: string): Observable<ConversationParticipant[]>;
    getVisibleContacts(contactId: string): Observable<Contact[]>;
    getEligibleProjectUsers(dbGid: string, projectGid: string): Observable<EligibleProjectUsersResponse>;
    checkContactProfile(contactId: string, updates?: any): Observable<any>;
    manageGroup(contactId: string, action: 'create' | 'add' | 'remove' | 'rename', conversationId?: string, groupName?: string, participantContactIds?: string[]): Observable<any>;
    deleteConversation(conversationId: string, contactId: string): Observable<any>;
    clearConversation(conversationId: string, contactId: string): Observable<any>;
    deleteGroup(conversationId: string, contactId: string): Observable<any>;
    setGroupAdmin(conversationId: string, contactId: string, isAdmin: boolean): Observable<any>;
    createProjectSubgroup(parentConversationId: string, payload: ProjectSubgroupPayload): Observable<any>;
    updateProjectSubgroup(conversationId: string, payload: ProjectSubgroupPayload): Observable<any>;
    uploadAttachment(file: File): Observable<any>;
    addReaction(messageId: string, contactId: string, emoji: string): Observable<any>;
    removeReaction(messageId: string, contactId: string, emoji: string): Observable<any>;
    getReactions(messageId: string): Observable<any[]>;
    getThreadMessages(parentMessageId: string, contactId: string): Observable<Message[]>;
    sendThreadReply(parentMessageId: string, senderContactId: string, content: string): Observable<any>;
    editMessage(messageId: string, contactId: string, newContent: string): Observable<any>;
    deleteMessage(messageId: string, contactId: string): Observable<any>;
    pinMessage(messageId: string, conversationId: string, contactId: string): Observable<any>;
    unpinMessage(messageId: string, contactId: string): Observable<any>;
    updatePresence(contactId: string, status: string, customStatus?: string): Observable<any>;
    getPresence(contactId: string): Observable<any>;
    searchMessages(contactId: string, query: string, conversationId?: string): Observable<Message[]>;
    updateNotificationSettings(conversationId: string, contactId: string, settings: any): Observable<any>;
    static ɵfac: i0.ɵɵFactoryDeclaration<MessagingApiService, never>;
    static ɵprov: i0.ɵɵInjectableDeclaration<MessagingApiService>;
}
