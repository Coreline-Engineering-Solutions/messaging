export interface TicketDomainOption {
    id: string;
    name: string;
    is_active?: boolean;
    category?: string | null;
}
/**
 * Type-detail options for one ticket type.
 * Prefers domain.ticket_type_detail.category, then the ticket-system seed names.
 */
export declare function detailsForType(typeName: string, details: TicketDomainOption[]): TicketDomainOption[];
