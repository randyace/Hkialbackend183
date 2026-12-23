import type { InvoiceHistoryEntry } from './BookingInvoiceDialog';
import {
  appendComplimentaryGuestInvoiceLines,
  type ComplimentaryGuestInvoiceContext,
  type InvoiceBreakdownLine,
} from './invoiceDocumentModel';

/** Stable React key / testid for the synthetic master booking invoice. */
export const VIRTUAL_MAIN_INVOICE_KEY = 'virtual-main-invoice';

/** Stable React key for a synthetic prior-paid receipt on legacy zero-invoice bookings. */
export const VIRTUAL_PRIOR_PAID_INVOICE_KEY = 'virtual-prior-paid-invoice';

/** Sentinel numeric id — never collides with auto-increment DB ids. */
export const VIRTUAL_MAIN_INVOICE_ID = -1;

/** Sentinel numeric id for a synthetic prior-paid receipt when 0 DB invoice rows exist. */
export const VIRTUAL_PRIOR_PAID_INVOICE_ID = -2;

export function invoiceRowKey(entry: InvoiceHistoryEntry): string {
  if (!entry.isVirtual) return String(entry.id);
  return entry.id === VIRTUAL_PRIOR_PAID_INVOICE_ID
    ? VIRTUAL_PRIOR_PAID_INVOICE_KEY
    : VIRTUAL_MAIN_INVOICE_KEY;
}

export function isBookingFeeInvoice(entry: InvoiceHistoryEntry): boolean {
  return entry.invoiceType !== 'pos_fnb';
}

export function hasActiveBookingFeeInvoice(invoices: InvoiceHistoryEntry[]): boolean {
  return invoices.some(
    (entry) =>
      isBookingFeeInvoice(entry)
      && entry.status !== 'Voided'
      && entry.status !== 'NonPaid'
      && !entry.isVirtual,
  );
}

export function hasUnpaidBookingFeeInvoice(invoices: InvoiceHistoryEntry[]): boolean {
  return invoices.some(
    (entry) =>
      isBookingFeeInvoice(entry)
      && !entry.isVirtual
      && !SETTLED_INVOICE_STATUSES.has(String(entry.status ?? '')),
  );
}

export interface MasterInvoiceSource {
  bookingNo: string;
  totalAmount: number;
  amountCollected?: number | null;
  balanceDue?: number | null;
  hasOpenEditChangeRequest?: boolean;
  priceBreakdown?: InvoiceBreakdownLine[];
  paymentStatus?: string | null;
  complimentaryGuests?: ComplimentaryGuestInvoiceContext;
}

const SETTLED_INVOICE_STATUSES = new Set(['Paid', 'Voided', 'Refunded', 'NonPaid']);

/** Persisted invoice that is still collectible (must not be painted Paid from booking). */
export function hasUnpaidPersistedInvoice(invoices: InvoiceHistoryEntry[]): boolean {
  return invoices.some(
    (entry) => !entry.isVirtual && !SETTLED_INVOICE_STATUSES.has(String(entry.status ?? '')),
  );
}

/**
 * Ensure Manage Invoices always lists the main Booking Fee at index 0.
 * When no non-voided persisted booking invoice exists (Pending / unpaid),
 * inject a virtual master invoice built from the booking payable total.
 *
 * Virtual status must NOT inherit booking.paymentStatus when any sibling
 * invoice is still unpaid — that caused cross-contamination (one Paid invoice
 * made the unpaid booking-fee draft show green Paid).
 */
export function buildManageInvoicesList(
  persisted: InvoiceHistoryEntry[],
  master: MasterInvoiceSource,
): InvoiceHistoryEntry[] {
  const rawRows = Array.isArray(persisted) ? persisted : [];
  const rows = master.complimentaryGuests
    ? rawRows.map((entry) => (
      isBookingFeeInvoice(entry)
        ? {
            ...entry,
            priceBreakdown: appendComplimentaryGuestInvoiceLines(
              entry.priceBreakdown,
              master.complimentaryGuests,
            ),
          }
        : entry
    ))
    : rawRows;
  const baseTotal = Number.isFinite(master.totalAmount) ? master.totalAmount : 0;
  const paidBookingInvoices = rows.filter(
    (entry) => isBookingFeeInvoice(entry) && !entry.isVirtual && entry.status === 'Paid',
  );
  const sumPaidInvoices = Math.round(
    paidBookingInvoices.reduce((acc, inv) => acc + (Number(inv.totalAmount) || 0), 0) * 100,
  ) / 100;
  const explicitCollected = typeof master.amountCollected === 'number' && Number.isFinite(master.amountCollected)
    ? Math.max(0, Math.round(master.amountCollected * 100) / 100)
    : null;
  const effectiveCollected = explicitCollected != null && explicitCollected > 0.009
    ? explicitCollected
    : sumPaidInvoices;
  const explicitBalanceDue = typeof master.balanceDue === 'number' && Number.isFinite(master.balanceDue)
    ? Math.max(0, Math.round(master.balanceDue * 100) / 100)
    : null;
  const computedRemaining = Math.max(0, Math.round((baseTotal - effectiveCollected) * 100) / 100);
  const remainingDue = explicitBalanceDue ?? computedRemaining;

  // If a non-voided persisted booking-fee invoice already exists:
  // - Return `rows` as-is whenever an unpaid booking-fee invoice is already open,
  //   OR no unpaid balance remains (`remainingDue <= 0.009`),
  //   OR an edit Change Request is still awaiting approval (Rule 2: wait for approval).
  // - Otherwise (earlier invoice(s) are `Paid` AND `remainingDue > 0.009` with no open CR,
  //   e.g. Supervisor approved an upward edit with `Auto-Send Invoice = No`), inject a
  //   virtual Balance Due draft row so staff can preview/issue/send the remainder invoice!
  if (hasActiveBookingFeeInvoice(rows)) {
    if (
      hasUnpaidBookingFeeInvoice(rows)
      || remainingDue <= 0.009
      || Boolean(master.hasOpenEditChangeRequest)
    ) {
      return rows;
    }

    const baseLines = appendComplimentaryGuestInvoiceLines(
      Array.isArray(master.priceBreakdown) ? master.priceBreakdown : [],
      master.complimentaryGuests,
    ).filter((line) => String(line.key ?? '') !== 'previous_payment_deduction');

    const deductionLines: InvoiceBreakdownLine[] = [];
    let accounted = 0;
    for (const paidInv of [...paidBookingInvoices].reverse()) {
      const amt = Math.round((Number(paidInv.totalAmount) || 0) * 100) / 100;
      if (amt <= 0.009) continue;
      deductionLines.push({
        key: 'previous_payment_deduction',
        label: paidInv.invoiceNo
          ? `Less: Previously Paid (${paidInv.invoiceNo})`
          : 'Less: Previously Paid',
        qty: 1,
        unit_price: -amt,
        subtotal: -amt,
      });
      accounted = Math.round((accounted + amt) * 100) / 100;
    }
    const unaccounted = Math.round((effectiveCollected - accounted) * 100) / 100;
    if (unaccounted > 0.009) {
      deductionLines.push({
        key: 'previous_payment_deduction',
        label: 'Less: Previously Paid',
        qty: 1,
        unit_price: -unaccounted,
        subtotal: -unaccounted,
      });
    }

    const balanceVirtual: InvoiceHistoryEntry = {
      id: VIRTUAL_MAIN_INVOICE_ID,
      invoiceNo: 'Booking Fee (Balance Due)',
      invoiceType: 'booking',
      status: 'Pending',
      totalAmount: remainingDue,
      subtotal: baseTotal,
      discountAmount: 0,
      priceBreakdown: [...baseLines, ...deductionLines],
      sentAt: null,
      createdAt: null,
      posOrderId: null,
      isVirtual: true,
    };

    return [balanceVirtual, ...rows];
  }

  // Legacy zero-invoice bookings (`D-20260915-22942` class) that already collected
  // an earlier payment (`effectiveCollected > 0`) and now carry an additional unpaid
  // balance (`remainingDue > 0`): NEVER overwrite the prior paid receipt into a single
  // `Unpaid $10,000` row! Preserve a `Paid` receipt row for `effectiveCollected` AND
  // (once any open Edit CR is approved) prepend a separate `Pending` Balance Due row
  // for `remainingDue` (`Less: Previously Paid`).
  if (effectiveCollected > 0.009 && remainingDue > 0.009) {
    const priorPaidVirtual: InvoiceHistoryEntry = {
      id: VIRTUAL_PRIOR_PAID_INVOICE_ID,
      invoiceNo: 'Booking Fee (Paid Receipt)',
      invoiceType: 'booking',
      status: 'Paid',
      totalAmount: effectiveCollected,
      subtotal: effectiveCollected,
      discountAmount: 0,
      priceBreakdown: [
        {
          key: 'prior_paid_baseline',
          label: 'Booking Fee (Previously Paid)',
          qty: 1,
          unit_price: effectiveCollected,
          subtotal: effectiveCollected,
        },
      ],
      sentAt: null,
      createdAt: null,
      posOrderId: null,
      isVirtual: true,
    };

    if (Boolean(master.hasOpenEditChangeRequest)) {
      return [priorPaidVirtual, ...rows];
    }

    const baseLines = appendComplimentaryGuestInvoiceLines(
      Array.isArray(master.priceBreakdown) ? master.priceBreakdown : [],
      master.complimentaryGuests,
    ).filter((line) => String(line.key ?? '') !== 'previous_payment_deduction');

    const balanceVirtual: InvoiceHistoryEntry = {
      id: VIRTUAL_MAIN_INVOICE_ID,
      invoiceNo: 'Booking Fee (Balance Due)',
      invoiceType: 'booking',
      status: 'Pending',
      totalAmount: remainingDue,
      subtotal: baseTotal,
      discountAmount: 0,
      priceBreakdown: [
        ...baseLines,
        {
          key: 'previous_payment_deduction',
          label: 'Less: Previously Paid',
          qty: 1,
          unit_price: -effectiveCollected,
          subtotal: -effectiveCollected,
        },
      ],
      sentAt: null,
      createdAt: null,
      posOrderId: null,
      isVirtual: true,
    };

    return [balanceVirtual, priorPaidVirtual, ...rows];
  }

  const bookingLooksPaid = master.paymentStatus === 'Paid'
    || master.paymentStatus === 'PaymentLinkPaid';
  const paid = bookingLooksPaid && !hasUnpaidPersistedInvoice(rows) && remainingDue <= 0.009;

  const virtual: InvoiceHistoryEntry = {
    id: VIRTUAL_MAIN_INVOICE_ID,
    invoiceNo: 'Booking Fee (Main Receipt)',
    invoiceType: 'booking',
    status: paid ? 'Paid' : 'Pending',
    totalAmount: baseTotal,
    subtotal: baseTotal,
    discountAmount: 0,
    priceBreakdown: appendComplimentaryGuestInvoiceLines(
      Array.isArray(master.priceBreakdown) ? master.priceBreakdown : [],
      master.complimentaryGuests,
    ),
    sentAt: null,
    createdAt: null,
    posOrderId: null,
    isVirtual: true,
  };

  return [virtual, ...rows];
}

/** Paid invoices are treated as receipts in the Manage UI. */
export function isPaidReceipt(entry: InvoiceHistoryEntry): boolean {
  return entry.status === 'Paid';
}

/** Receipts = paid subset of the full invoice history list. */
export function filterPaidReceipts(entries: InvoiceHistoryEntry[]): InvoiceHistoryEntry[] {
  return (entries ?? []).filter(isPaidReceipt);
}

const APPROVED_STATUSES = new Set([
  'Approved',
  'Confirmed',
  'Checked In',
  'CheckedIn',
  'Completed',
]);
const BLOCKED_PAYMENT_STATUSES = new Set([
  'Paid',
  'Refunded',
  'Not Required',
  'NotRequired',
]);

export interface VirtualInvoiceSendContext {
  status?: string | null;
  paymentStatus?: string | null;
  balanceDue?: number | null;
  hasOpenEditChangeRequest?: boolean;
  mode?: 'invoice' | 'receipt';
}

/**
 * First-issue (not resend): virtual Booking Fee row after double approval
 * (or approved balance-due remainder on a Paid booking when balanceDue > 0).
 * Blocked while an edit Change Request is pending staff/supervisor review.
 */
export function canIssueVirtualBookingInvoice(
  entry: Pick<InvoiceHistoryEntry, 'id' | 'isVirtual' | 'invoiceType' | 'totalAmount' | 'status'>,
  context: VirtualInvoiceSendContext = {},
): boolean {
  if (context.mode === 'receipt') return false;
  if (!entry.isVirtual) return false;
  if (entry.id === VIRTUAL_PRIOR_PAID_INVOICE_ID || entry.status === 'Paid') return false;
  if (entry.invoiceType === 'pos_fnb') return false;
  if (context.hasOpenEditChangeRequest) return false;
  if (!Number.isFinite(entry.totalAmount) || entry.totalAmount <= 0.009) return false;
  if (!APPROVED_STATUSES.has(String(context.status ?? ''))) return false;
  const paymentStatus = String(context.paymentStatus ?? '');
  if (paymentStatus === 'Paid') {
    return typeof context.balanceDue === 'number' && context.balanceDue > 0.009;
  }
  if (BLOCKED_PAYMENT_STATUSES.has(paymentStatus)) return false;
  return true;
}

export function virtualInvoiceSendTooltip(
  entry: Pick<InvoiceHistoryEntry, 'id' | 'isVirtual' | 'invoiceType' | 'totalAmount' | 'status'>,
  context: VirtualInvoiceSendContext = {},
): string {
  if (canIssueVirtualBookingInvoice(entry, context)) {
    return 'Creates the booking-fee invoice, Adyen Pay Now link, and emails the customer.';
  }
  if (context.hasOpenEditChangeRequest) {
    return 'Approve or reject the pending booking change request before issuing a new invoice.';
  }
  if (!APPROVED_STATUSES.has(String(context.status ?? ''))) {
    return 'Approve the booking before sending the invoice and payment link.';
  }
  if (BLOCKED_PAYMENT_STATUSES.has(String(context.paymentStatus ?? ''))) {
    return 'This booking does not need an invoice email.';
  }
  if (!Number.isFinite(entry.totalAmount) || entry.totalAmount <= 0.009) {
    return 'No invoice to send for a complimentary booking.';
  }
  return 'This draft is not yet a persisted invoice.';
}
