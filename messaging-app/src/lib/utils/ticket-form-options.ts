export interface TicketDomainOption {
  id: string;
  name: string;
  is_active?: boolean;
  category?: string | null;
}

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
export function detailsForType(typeName: string, details: TicketDomainOption[]): TicketDomainOption[] {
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
  if (byCategory.length) return byCategory;

  const names = key === 'bug'
    ? BUG_DETAILS
    : key === 'request' || key === 'suggestion'
      ? REQUEST_DETAILS
      : null;
  if (names) {
    const named = active.filter((item) => names.has(item.name));
    if (named.length) return named;
  }

  return active;
}
