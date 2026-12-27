import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Link2,
  Loader2,
  Mail,
  FileText,
  QrCode,
  Save,
  XOctagon,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Switch } from '../ui/switch';
import { toast } from 'sonner@2.0.3';
import type { InvoiceHistoryEntry } from './BookingInvoiceDialog';
import { InvoiceDocumentPreview } from './InvoiceDocumentPreview';
import { buildVipPassengerSummary } from './invoiceDocumentModel';
import {
  canIssueVirtualBookingInvoice,
  invoiceRowKey,
  virtualInvoiceSendTooltip,
} from './manageInvoicesList';
import { PaymentQrModal } from '../../../../../ui/PaymentQrModal';

export type InvoiceActionModalMode = 'invoice' | 'receipt';

/** Staff Copy/Generate must never surface the customer SPA `/payment/pay?...` wrapper. */
function staffFacingPaymentLinkUrl(
  ...candidates: Array<string | null | undefined>
): string | null {
  for (const candidate of candidates) {
    const url = typeof candidate === 'string' ? candidate.trim() : '';
    if (!url || url.includes('/payment/pay')) {
      continue;
    }
    return url;
  }
  return null;
}

/** Cookie session flag used by Admin SPA after Bearer tokens were removed. */
const STAFF_AUTH_SESSION_KEY = 'auth_session';

function hasStaffCookieSession(): boolean {
  return typeof window !== 'undefined'
    && localStorage.getItem(STAFF_AUTH_SESSION_KEY) === '1';
}

function isStaffSignedIn(bearer: string | null | undefined): boolean {
  return (typeof bearer === 'string' && bearer.trim() !== '') || hasStaffCookieSession();
}

function readXsrfToken(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  if (!match?.[1]) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/** Cookie-auth fetch for Manage Invoices (Bearer optional for legacy/tests). */
function staffFetchInit(
  bearer: string | null | undefined,
  init: RequestInit = {},
): RequestInit {
  const headers = new Headers(init.headers);
  if (typeof bearer === 'string' && bearer.trim() !== '') {
    headers.set('Authorization', `Bearer ${bearer.trim()}`);
  }
  const method = (init.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const xsrf = readXsrfToken();
    if (xsrf) {
      headers.set('X-XSRF-TOKEN', xsrf);
    }
  }
  return {
    ...init,
    credentials: 'include',
    headers,
  };
}

async function ensureStaffCsrfCookie(apiBaseUrl: string): Promise<void> {
  if (readXsrfToken()) {
    return;
  }
  const origin = apiBaseUrl.replace(/\/api\/?$/i, '').replace(/\/$/, '') || window.location.origin;
  await fetch(`${origin}/sanctum/csrf-cookie`, {
    method: 'GET',
    credentials: 'include',
  });
}

export interface InvoiceBillingDetails {
  billingName: string;
  billingCompany: string;
  billingEmail: string;
  billingPhone: string;
  billingAddress: string;
  /** Persist with `advanced_details.billing.showBillingInfo`. */
  showBillingInfo: boolean;
  /** Customer-facing invoice remarks → `advanced_details.invoice_remarks`. */
  invoiceRemarks: string;
}

export interface InvoiceActionBookingContext {
  bookingNo: string;
  guestName?: string;
  accountNo: string;
  dateTime: string;
  flightNo: string;
  flightOrigin?: string | null;
  flightDestination?: string | null;
  /** @deprecated Prefer invoiceRemarks — was wrongly mapped from notes/memo. */
  serviceRemarks?: string | null;
  paymentStatus?: string | null;
  /** Wire or display status — first-issue send requires Approved/Confirmed. */
  status?: string | null;
  balanceDue?: number | null;
  hasOpenEditChangeRequest?: boolean;
  billingName?: string | null;
  billingCompany?: string | null;
  billingEmail?: string | null;
  billingPhone?: string | null;
  billingAddress?: string | null;
  showBillingInfo?: boolean | null;
  invoiceRemarks?: string | null;
  /** Booking contact person email — optional CC on Send. */
  contactEmail?: string | null;
  passengers?: Array<{
    title?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  }>;
}

export type InvoiceSendEmailOptions = {
  additional_email?: string;
  cc_contact?: boolean;
};

export interface InvoiceActionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: number;
  bookingNo?: string;
  /** Booking fields needed for the Service Summary document preview. */
  booking?: InvoiceActionBookingContext;
  /**
   * Pre-built document list from the parent:
   * - invoice mode → full billing history (paid + unpaid, incl. virtual master when unpaid)
   * - receipt mode → Paid invoices only
   */
  invoices: InvoiceHistoryEntry[];
  /** Controls list title / empty copy / back label. */
  mode?: InvoiceActionModalMode;
  apiBaseUrl?: string;
  authToken?: string;
  /** Fired after a successful resend so the parent can refresh booking state. */
  onInvoiceSent?: (response: { invoice_no: string; data: Record<string, unknown> }) => void;
  /**
   * First-issue send for the virtual Booking Fee draft.
   * Parent owns `POST /bookings/{id}/send-invoice` (invoice + Pay Now + email).
   */
  onSendInvoice?: (opts?: InvoiceSendEmailOptions) => Promise<unknown>;
  /**
   * Persist invoice Bill-To fields (`advanced_details.billing`) via a
   * targeted booking update. Shared by Manage Invoices and Manage Receipts.
   */
  onSaveBillingDetails?: (details: InvoiceBillingDetails) => Promise<void>;
  /**
   * Controls whether Send / Generate Link / Revoke Link actions are shown.
   * Defaults to true so standalone previews and existing tests keep working.
   */
  canSendInvoiceActions?: boolean;
}

type BusyAction = 'pdf' | 'excel' | 'send' | 'generate-link' | 'revoke-link';
type ViewMode = 'list' | 'preview';

const VIRTUAL_SEND_TOOLTIP =
  'This draft is not yet a persisted invoice.';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined'
    && typeof navigator.clipboard?.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand.
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatInvoiceTypeLabel(invoiceType: string): string {
  if (invoiceType === 'pos_fnb') {
    return 'Food & Beverage';
  }
  return 'Booking Fee';
}

function getInvoiceTypeBadgeClass(invoiceType: string): string {
  if (invoiceType === 'pos_fnb') {
    return 'bg-orange-100 text-orange-800 border-orange-200';
  }
  return 'bg-blue-100 text-blue-800 border-blue-200';
}

function paidLabel(status: string): { label: string; className: string } {
  if (status === 'Paid') {
    return { label: 'Paid', className: 'bg-green-100 text-green-800 border-green-200' };
  }
  if (status === 'Voided') {
    return { label: 'Voided', className: 'bg-gray-100 text-gray-600 border-gray-200' };
  }
  if (status === 'NonPaid') {
    return { label: 'Non-Paid', className: 'bg-orange-100 text-orange-800 border-orange-200' };
  }
  return { label: 'Unpaid', className: 'bg-amber-100 text-amber-800 border-amber-200' };
}

function documentTypeForInvoice(status: string): 'invoice' | 'receipt' {
  return status === 'Paid' ? 'receipt' : 'invoice';
}

export function InvoiceActionDialog({
  isOpen,
  onClose,
  bookingId,
  bookingNo,
  booking,
  invoices,
  mode = 'invoice',
  apiBaseUrl,
  authToken,
  onInvoiceSent,
  onSendInvoice,
  onSaveBillingDetails,
  canSendInvoiceActions = true,
}: InvoiceActionDialogProps) {
  const canEditBilling = Boolean(onSaveBillingDetails);
  const baseUrl = String(
    apiBaseUrl
      ?? (typeof window !== 'undefined' ? window.location?.origin : '')
      ?? '',
  ).replace(/\/$/, '');
  // Prefer explicit prop / legacy Bearer; cookie session alone is enough after Sanctum migration.
  const token = (typeof authToken === 'string' && authToken.trim() !== '')
    ? authToken.trim()
    : (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);
  const signedIn = isStaffSignedIn(token);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceHistoryEntry | null>(null);
  /** Row-key → payment URL overlay so Copy enables immediately after Generate (no browser navigation). */
  const [localPaymentLinks, setLocalPaymentLinks] = useState<Record<string, string | null>>({});
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrPaymentUrl, setQrPaymentUrl] = useState<string | null>(null);
  const [isRevokeDialogOpen, setIsRevokeDialogOpen] = useState(false);
  const [pendingRevokeEntry, setPendingRevokeEntry] = useState<InvoiceHistoryEntry | null>(null);
  const [billingExpanded, setBillingExpanded] = useState(true);
  const [billingSaving, setBillingSaving] = useState(false);
  const [billingName, setBillingName] = useState('');
  const [billingCompany, setBillingCompany] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [billingPhone, setBillingPhone] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [showBillingInfo, setShowBillingInfo] = useState(false);
  const [invoiceRemarks, setInvoiceRemarks] = useState('');
  const [savedBillingSnapshot, setSavedBillingSnapshot] = useState<InvoiceBillingDetails>({
    billingName: '',
    billingCompany: '',
    billingEmail: '',
    billingPhone: '',
    billingAddress: '',
    showBillingInfo: false,
    invoiceRemarks: '',
  });
  const [additionalRecipientEmail, setAdditionalRecipientEmail] = useState('');
  const [ccContactEmail, setCcContactEmail] = useState(false);

  // Parent owns virtual-master injection + Paid/pending partition.
  // Local overlay keeps freshly minted Adyen URLs available for Copy without redirecting.
  const displayInvoices = useMemo(() => {
    const base = Array.isArray(invoices) ? invoices : [];
    return base.map((entry) => {
      const key = invoiceRowKey(entry);
      const localUrl = Object.prototype.hasOwnProperty.call(localPaymentLinks, key)
        ? localPaymentLinks[key]
        : undefined;
      const staffUrl = staffFacingPaymentLinkUrl(localUrl, entry.paymentLinkUrl);
      return {
        ...entry,
        paymentLinkUrl: staffUrl,
        hasActivePaymentLink: Boolean(staffUrl),
      };
    });
  }, [invoices, localPaymentLinks]);
  const isReceiptMode = mode === 'receipt';
  const listTitle = isReceiptMode ? 'Select Receipt' : 'Select Invoice';
  const listTitleZh = isReceiptMode ? '（選擇收據）' : '（選擇發票）';
  const listNoun = isReceiptMode ? 'receipt' : 'invoice';
  const backLabel = isReceiptMode ? 'Back to Receipts' : 'Back to Invoices';
  const emptyCopy = isReceiptMode
    ? 'No paid receipts for this booking yet.'
    : 'No invoices for this booking yet.';

  useEffect(() => {
    if (!isOpen) {
      setViewMode('list');
      setSelectedInvoice(null);
      setBusyKey(null);
      setBillingSaving(false);
      setLocalPaymentLinks({});
      setIsQrModalOpen(false);
      setQrPaymentUrl(null);
      setAdditionalRecipientEmail('');
      setCcContactEmail(false);
      return;
    }
    // Hydrate Bill To once per open so typing is not clobbered by parent re-renders.
    const initialBilling: InvoiceBillingDetails = {
      billingName: (booking?.billingName ?? '').trim(),
      billingCompany: (booking?.billingCompany ?? '').trim(),
      billingEmail: (booking?.billingEmail ?? '').trim(),
      billingPhone: (booking?.billingPhone ?? '').trim(),
      billingAddress: (booking?.billingAddress ?? '').trim(),
      showBillingInfo: Boolean(booking?.showBillingInfo),
      invoiceRemarks: (booking?.invoiceRemarks ?? '').trim(),
    };
    setBillingExpanded(true);
    setBillingName(booking?.billingName ?? '');
    setBillingCompany(booking?.billingCompany ?? '');
    setBillingEmail(booking?.billingEmail ?? '');
    setBillingPhone(booking?.billingPhone ?? '');
    setBillingAddress(booking?.billingAddress ?? '');
    setShowBillingInfo(Boolean(booking?.showBillingInfo));
    setInvoiceRemarks(booking?.invoiceRemarks ?? '');
    setSavedBillingSnapshot(initialBilling);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- snapshot billing when modal opens
  }, [isOpen]);

  useEffect(() => {
    if (!selectedInvoice?.isVirtual) return;
    if (displayInvoices.some((row) => row.isVirtual)) return;
    setViewMode('list');
    setSelectedInvoice(null);
  }, [displayInvoices, selectedInvoice]);

  const busyId = (entry: InvoiceHistoryEntry, action: BusyAction) =>
    `${invoiceRowKey(entry)}:${action}`;

  const openPreview = (entry: InvoiceHistoryEntry) => {
    setSelectedInvoice(entry);
    setViewMode('preview');
  };

  const backToList = () => {
    setViewMode('list');
    setSelectedInvoice(null);
  };

  const handleClose = () => {
    setViewMode('list');
    setSelectedInvoice(null);
    onClose();
  };

  const buildCurrentBillingDetails = (): InvoiceBillingDetails => ({
    billingName: billingName.trim(),
    billingCompany: billingCompany.trim(),
    billingEmail: billingEmail.trim(),
    billingPhone: billingPhone.trim(),
    billingAddress: billingAddress.trim(),
    showBillingInfo,
    invoiceRemarks: invoiceRemarks.trim(),
  });

  const hasUnsavedBillingDetails = (): boolean => {
    const curr = buildCurrentBillingDetails();
    return (
      curr.billingName !== savedBillingSnapshot.billingName
      || curr.billingCompany !== savedBillingSnapshot.billingCompany
      || curr.billingEmail !== savedBillingSnapshot.billingEmail
      || curr.billingPhone !== savedBillingSnapshot.billingPhone
      || curr.billingAddress !== savedBillingSnapshot.billingAddress
      || curr.showBillingInfo !== savedBillingSnapshot.showBillingInfo
      || curr.invoiceRemarks !== savedBillingSnapshot.invoiceRemarks
    );
  };

  const handleSaveBillingDetails = async () => {
    if (!onSaveBillingDetails) {
      toast.error('Unable to save billing details', {
        description: 'Save handler is not wired for this page.',
      });
      return;
    }
    if (billingSaving) return;
    setBillingSaving(true);
    try {
      const current = buildCurrentBillingDetails();
      await onSaveBillingDetails(current);
      setSavedBillingSnapshot(current);
      toast.success('Billing details saved', {
        description: 'Invoice Bill To will use these values on the next PDF / send.',
      });
    } catch (err) {
      toast.error('Failed to save billing details', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBillingSaving(false);
    }
  };

  const downloadPdf = async (entry: InvoiceHistoryEntry) => {
    if (!signedIn) {
      toast.error('Not signed in. Please log in to download.');
      return;
    }
    if (busyKey) return;
    const key = busyId(entry, 'pdf');
    setBusyKey(key);
    try {
      const docType = documentTypeForInvoice(entry.status);
      const query = new URLSearchParams({ type: docType });
      // Virtual master: on-the-fly generator from booking (no invoice_id).
      if (!entry.isVirtual) {
        query.set('invoice_id', String(entry.id));
      }
      const response = await fetch(
        `${baseUrl}/bookings/${bookingId}/document.pdf?${query.toString()}`,
        staffFetchInit(token, {
          method: 'GET',
          headers: {
            Accept: 'application/pdf',
          },
        }),
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      const head = new TextDecoder('utf-8').decode(buffer.slice(0, 5));
      if (head !== '%PDF-') {
        throw new Error('Invoice endpoint returned non-PDF content');
      }
      const blob = new Blob([buffer], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const fileBase = entry.isVirtual
        ? (bookingNo || booking?.bookingNo || String(bookingId))
        : entry.invoiceNo;
      a.download = `${docType === 'receipt' ? 'Receipt' : 'Invoice'}-${fileBase}.pdf`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      toast.success('PDF downloaded', { description: entry.invoiceNo });
    } catch (err) {
      toast.error('Failed to download PDF', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const downloadExcel = async (entry: InvoiceHistoryEntry) => {
    if (!signedIn) {
      toast.error('Not signed in. Please log in to download.');
      return;
    }
    if (busyKey) return;
    const key = busyId(entry, 'excel');
    setBusyKey(key);
    try {
      const docType = documentTypeForInvoice(entry.status);
      const query = new URLSearchParams({ type: docType });
      if (!entry.isVirtual) {
        query.set('invoice_id', String(entry.id));
      }
      const response = await fetch(
        `${baseUrl}/bookings/${bookingId}/document/excel?${query.toString()}`,
        staffFetchInit(token, {
          method: 'GET',
          headers: {
            Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        }),
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('spreadsheet') && !contentType.includes('excel')) {
        throw new Error(`Unexpected content-type "${contentType}"`);
      }
      const buffer = await response.arrayBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const fileBase = entry.isVirtual
        ? (bookingNo || booking?.bookingNo || String(bookingId))
        : entry.invoiceNo;
      a.download = `${docType === 'receipt' ? 'Receipt' : 'Invoice'}-${fileBase}.xlsx`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      toast.success('Excel downloaded', { description: entry.invoiceNo });
    } catch (err) {
      toast.error('Failed to download Excel', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const issueContext = {
    status: booking?.status,
    paymentStatus: booking?.paymentStatus,
    balanceDue: booking?.balanceDue ?? null,
    hasOpenEditChangeRequest: Boolean(booking?.hasOpenEditChangeRequest),
    mode,
  };

  const canIssue = (entry: InvoiceHistoryEntry) =>
    canIssueVirtualBookingInvoice(entry, issueContext);

  const isDraftRow = (entry: InvoiceHistoryEntry) =>
    Boolean(entry.isVirtual) || entry.status === 'Draft' || entry.status === 'Pending';

  /** Paid / Voided / NonPaid / settled rows never show Generate/Copy payment actions. */
  const showPaymentLinkActions = (entry: InvoiceHistoryEntry) => {
    if (
      entry.status === 'Paid'
      || entry.status === 'Voided'
      || entry.status === 'NonPaid'
      || entry.status === 'Refunded'
    ) {
      return false;
    }
    if (Number(entry.totalAmount) <= 0) {
      return false;
    }
    return (
      Boolean(entry.isVirtual)
      || entry.status === 'Draft'
      || entry.status === 'Pending'
      || entry.status === 'Sent'
      || entry.status === 'Unpaid'
    );
  };

  const generateLinkDisabledReason = (entry: InvoiceHistoryEntry): string | null => {
    if (!showPaymentLinkActions(entry)) {
      return 'Payment link actions are only available for unpaid invoices.';
    }
    if (entry.isVirtual || entry.status === 'Draft') {
      if (entry.isVirtual && !canIssue(entry)) {
        return virtualInvoiceSendTooltip(entry, issueContext) || VIRTUAL_SEND_TOOLTIP;
      }
      return null;
    }
    return null;
  };

  const sendTitle = (entry: InvoiceHistoryEntry) => {
    if (entry.status === 'Voided') return 'Cannot send a voided invoice.';
    if (entry.status === 'NonPaid') return 'Cannot send a non-paid expired invoice.';
    if (entry.isVirtual) return virtualInvoiceSendTooltip(entry, issueContext);
    return 'Send to Customer';
  };

  const rememberPaymentLink = (entry: InvoiceHistoryEntry, url: string | null) => {
    const key = invoiceRowKey(entry);
    const trimmed = typeof url === 'string' ? url.trim() : '';
    setLocalPaymentLinks((prev) => ({
      ...prev,
      [key]: trimmed || null,
    }));
  };

  const generatePaymentLink = async (entry: InvoiceHistoryEntry) => {
    const blocked = generateLinkDisabledReason(entry);
    if (blocked) {
      toast.error(blocked);
      return;
    }
    if (!signedIn) {
      toast.error('Not signed in. Please log in to generate a payment link.');
      return;
    }
    if (busyKey) return;
    const key = busyId(entry, 'generate-link');
    setBusyKey(key);
    try {
      await ensureStaffCsrfCookie(baseUrl);
      // Virtual / Draft booking-fee row: persist invoice + mint link without emailing.
      // Never navigate the staff browser to the Adyen URL — mirror Payment History (Copy only).
      if (entry.isVirtual || entry.status === 'Draft') {
        const response = await fetch(
          `${baseUrl}/bookings/${bookingId}/send-invoice`,
          staffFetchInit(token, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ send_email: false }),
          }),
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok || !body.success) {
          throw new Error(body.message || `HTTP ${response.status}`);
        }
        const invoiceNo = typeof body.data?.invoice_no === 'string'
          ? body.data.invoice_no
          : entry.invoiceNo;
        const url = staffFacingPaymentLinkUrl(
          typeof body.data?.payment_link_url === 'string'
            ? body.data.payment_link_url
            : null,
        );
        if (!url && body.data?.payment_id) {
          toast.error('Payment link generated without a usable Adyen URL', {
            description: 'API returned a SPA landing URL instead of test.adyen.link / checkout-test.adyen.com.',
          });
        }
        rememberPaymentLink(entry, url);
        toast.success(
          url ? 'Invoice created and payment link generated' : 'Invoice created',
          { description: invoiceNo },
        );
        onInvoiceSent?.({
          invoice_no: invoiceNo,
          data: {
            ...(body.data ?? {}),
            payment_link_url: url,
            status: 'Sent',
          },
        });
        return;
      }

      const response = await fetch(
        `${baseUrl}/invoices/${entry.id}/payment-link`,
        staffFetchInit(token, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ send_email: false }),
        }),
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.success) {
        throw new Error(body.message || `HTTP ${response.status}`);
      }
      const url = staffFacingPaymentLinkUrl(
        typeof body.data?.payment_link_url === 'string'
          ? body.data.payment_link_url
          : null,
      );
      if (!url) {
        throw new Error(
          'No Adyen payment link URL was returned (SPA /payment/pay wrappers are not used for staff Copy).',
        );
      }
      rememberPaymentLink(entry, url);
      toast.success(
        body.data?.reused ? 'Payment link ready' : 'Payment link generated',
        { description: entry.invoiceNo },
      );
      onInvoiceSent?.({
        invoice_no: entry.invoiceNo,
        data: {
          payment_link_url: url,
          payment_id: body.data?.payment_id ?? null,
          reused: Boolean(body.data?.reused),
          status: entry.status === 'Sent' ? 'Sent' : entry.status,
        },
      });
    } catch (error) {
      toast.error('Failed to generate payment link', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const copyPaymentLink = async (entry: InvoiceHistoryEntry) => {
    const url = staffFacingPaymentLinkUrl(entry.paymentLinkUrl);
    if (!url) {
      toast.error('No active Adyen payment link to copy. Generate one first.');
      return;
    }
    const copied = await copyTextToClipboard(url);
    if (!copied) {
      toast.error('Clipboard copy failed', { description: url });
      return;
    }
    toast.success('Payment link copied', { description: entry.invoiceNo });
  };

  const hasActivePaymentLink = (entry: InvoiceHistoryEntry) => {
    return Boolean(staffFacingPaymentLinkUrl(entry.paymentLinkUrl));
  };

  const openRevokePaymentLinkDialog = (entry: InvoiceHistoryEntry) => {
    if (entry.isVirtual || !entry.id || entry.id <= 0) {
      toast.error('Cannot revoke a draft invoice payment link.');
      return;
    }
    if (!hasActivePaymentLink(entry)) {
      toast.error('No active payment link to revoke.');
      return;
    }
    if (!signedIn) {
      toast.error('Not signed in. Please log in to revoke a payment link.');
      return;
    }
    setPendingRevokeEntry(entry);
    setIsRevokeDialogOpen(true);
  };

  const confirmRevokePaymentLink = async () => {
    const entry = pendingRevokeEntry;
    setIsRevokeDialogOpen(false);
    setPendingRevokeEntry(null);
    if (!entry || entry.isVirtual || !entry.id || entry.id <= 0) {
      return;
    }
    if (!signedIn) {
      toast.error('Not signed in. Please log in to revoke a payment link.');
      return;
    }
    if (busyKey) return;

    const key = busyId(entry, 'revoke-link');
    setBusyKey(key);
    try {
      await ensureStaffCsrfCookie(baseUrl);
      const response = await fetch(
        `${baseUrl}/invoices/${entry.id}/revoke-payment-link`,
        staffFetchInit(token, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: '{}',
        }),
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.success) {
        throw new Error(body.message || `HTTP ${response.status}`);
      }
      toast.success(
        body.data?.voided
          ? 'Payment link revoked and invoice voided'
          : 'Payment link revoked',
        { description: entry.invoiceNo },
      );
      rememberPaymentLink(entry, null);
      onInvoiceSent?.({
        invoice_no: entry.invoiceNo,
        data: {
          ...(body.data ?? {}),
          payment_link_url: null,
          has_active_payment_link: false,
          revoked: true,
        },
      });
    } catch (error) {
      toast.error('Failed to revoke payment link', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const contactEmail = typeof booking?.contactEmail === 'string'
    ? booking.contactEmail.trim()
    : '';

  const buildSendEmailPayload = () => {
    const additional = additionalRecipientEmail.trim();
    return {
      ...(additional ? { additional_email: additional } : {}),
      ...(ccContactEmail ? { cc_contact: true } : {}),
    };
  };

  const sendRecipientHint = () => {
    const parts: string[] = ['primary account / guest'];
    if (additionalRecipientEmail.trim()) {
      parts.push(additionalRecipientEmail.trim());
    }
    if (ccContactEmail && contactEmail) {
      parts.push(`CC ${contactEmail}`);
    }
    return parts.join(' + ');
  };

  const sendToCustomer = async (entry: InvoiceHistoryEntry) => {
    const issuing = canIssue(entry);
    if (entry.isVirtual && !issuing) {
      toast.error(virtualInvoiceSendTooltip(entry, issueContext) || VIRTUAL_SEND_TOOLTIP);
      return;
    }
    if (!issuing && !signedIn) {
      toast.error('Not signed in. Please log in to send.');
      return;
    }
    if (entry.status === 'Voided' || entry.status === 'NonPaid') {
      toast.error(entry.status === 'NonPaid' ? 'Cannot send a non-paid expired invoice.' : 'Cannot send a voided invoice.');
      return;
    }
    if (ccContactEmail && !contactEmail) {
      toast.error('No booking contact email to CC. Add a contact email on the booking first.');
      return;
    }
    if (busyKey) return;
    const key = busyId(entry, 'send');
    setBusyKey(key);
    const emailOpts = buildSendEmailPayload();
    try {
      // Auto-persist any edited Bill-To / Invoice Remarks before generating &
      // emailing the PDF so staff never have to touch Save All Changes (or even
      // click Save Billing Details separately).
      if (onSaveBillingDetails && hasUnsavedBillingDetails()) {
        const currentBilling = buildCurrentBillingDetails();
        await onSaveBillingDetails(currentBilling);
        setSavedBillingSnapshot(currentBilling);
      }
      if (issuing) {
        if (onSendInvoice) {
          const result = await onSendInvoice(emailOpts);
          const data = (result && typeof result === 'object')
            ? result as Record<string, unknown>
            : {};
          const invoiceNo = typeof data.invoice_no === 'string'
            ? data.invoice_no
            : (bookingNo || booking?.bookingNo || 'Invoice');
          toast.success('Invoice emailed', {
            description: `Sent to ${sendRecipientHint()}`,
          });
          onInvoiceSent?.({ invoice_no: invoiceNo, data });
          return;
        }
        if (!signedIn) {
          toast.error('Not signed in. Please log in to send.');
          return;
        }
        await ensureStaffCsrfCookie(baseUrl);
        const response = await fetch(
          `${baseUrl}/bookings/${bookingId}/send-invoice`,
          staffFetchInit(token, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(emailOpts),
          }),
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok || !body.success) {
          throw new Error(body.message || `HTTP ${response.status}`);
        }
        const invoiceNo = body.data?.invoice_no ?? '';
        const paymentId = body.data?.payment_id ?? null;
        const paymentLinkReason = body.data?.payment_link_reason ?? null;
        toast.success('Invoice + payment link sent!', {
          description: paymentId
            ? `${invoiceNo} emailed to ${sendRecipientHint()} (PDF + Pay Now).`
            : `${invoiceNo} emailed to ${sendRecipientHint()}.${paymentLinkReason ? ` Reason: ${paymentLinkReason}` : ''}`,
        });
        onInvoiceSent?.({
          invoice_no: invoiceNo,
          data: (body.data ?? {}) as Record<string, unknown>,
        });
        return;
      }
      if (!signedIn) {
        toast.error('Not signed in. Please log in to send.');
        return;
      }
      await ensureStaffCsrfCookie(baseUrl);
      const response = await fetch(
        `${baseUrl}/bookings/${bookingId}/invoices/${entry.id}/resend`,
        staffFetchInit(token, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...emailOpts,
            ...(isReceiptMode || entry.status === 'Paid' ? { as_receipt: true } : {}),
          }),
        }),
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.success) {
        throw new Error(body.message || `HTTP ${response.status}`);
      }
      toast.success(isReceiptMode || entry.status === 'Paid' ? 'Receipt emailed' : 'Invoice emailed', {
        description: `${entry.invoiceNo} → ${sendRecipientHint()}`,
      });
      onInvoiceSent?.({
        invoice_no: entry.invoiceNo,
        data: (body.data ?? {}) as Record<string, unknown>,
      });
    } catch (error) {
      toast.error('Failed to send email', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const previewBooking = booking ?? {
    bookingNo: bookingNo ?? '',
    accountNo: '',
    dateTime: '',
    flightNo: '',
  };
  const documentLabel = selectedInvoice
    ? (documentTypeForInvoice(selectedInvoice.status) === 'receipt' ? 'Receipt' : 'Invoice')
    : 'Invoice';
  const vipSummary = buildVipPassengerSummary(previewBooking.passengers);
  const previewBusy = selectedInvoice
    ? (
      busyKey === busyId(selectedInvoice, 'pdf')
      || busyKey === busyId(selectedInvoice, 'excel')
      || busyKey === busyId(selectedInvoice, 'send')
    )
    : false;

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent
        className="!max-w-[calc(100%-2rem)] sm:!max-w-5xl w-[95vw] max-h-[85vh] overflow-y-auto"
        data-testid="invoice-action-dialog"
      >
        {viewMode === 'list' || !selectedInvoice ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-gray-700" />
                {listTitle}
                <span className="text-sm font-normal text-gray-500">{listTitleZh}</span>
              </DialogTitle>
              <DialogDescription>
                {bookingNo
                  ? `Choose a ${listNoun} for booking ${bookingNo}. Preview, download PDF/Excel, or email it to the customer.`
                  : `Choose a ${listNoun} to preview, download, or email to the customer.`}
              </DialogDescription>
            </DialogHeader>

            <div
              className="rounded-lg border border-gray-200 bg-slate-50/80 mb-4"
              data-testid="invoice-billing-details"
            >
              <div className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between px-4 py-3 ${billingExpanded ? 'border-b border-gray-200' : ''}`}>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Invoice Billing Details (發票抬頭)
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Shown on the invoice PDF Bill To. Leave blank to keep guest / account defaults.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-expanded={billingExpanded}
                    onClick={() => setBillingExpanded((open) => !open)}
                    data-testid="invoice-billing-details-toggle"
                  >
                    {billingExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span className="ml-1.5">{billingExpanded ? 'Collapse' : 'Expand'}</span>
                  </Button>
                </div>
              </div>
              {billingExpanded ? (
                <div className="px-4 pb-4 pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1.5">Bill-to name</label>
                      <input
                        type="text"
                        data-testid="input-billing-name"
                        value={billingName}
                        readOnly={!canEditBilling}
                        onChange={(e) => setBillingName(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white read-only:bg-gray-100 read-only:text-gray-600"
                        placeholder="Name on invoice"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1.5">Company</label>
                      <input
                        type="text"
                        data-testid="input-billing-company"
                        value={billingCompany}
                        readOnly={!canEditBilling}
                        onChange={(e) => setBillingCompany(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white read-only:bg-gray-100 read-only:text-gray-600"
                        placeholder="Company / organisation"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1.5">Email</label>
                      <input
                        type="email"
                        data-testid="input-billing-email"
                        value={billingEmail}
                        readOnly={!canEditBilling}
                        onChange={(e) => setBillingEmail(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white read-only:bg-gray-100 read-only:text-gray-600"
                        placeholder="billing@example.com"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1.5">Phone</label>
                      <input
                        type="text"
                        data-testid="input-billing-phone"
                        value={billingPhone}
                        readOnly={!canEditBilling}
                        onChange={(e) => setBillingPhone(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white read-only:bg-gray-100 read-only:text-gray-600"
                        placeholder="+852 0000 0000"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-gray-600 mb-1.5">Address</label>
                      <textarea
                        data-testid="input-billing-address"
                        value={billingAddress}
                        readOnly={!canEditBilling}
                        onChange={(e) => setBillingAddress(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white min-h-[72px] read-only:bg-gray-100 read-only:text-gray-600"
                        placeholder="Billing address"
                        rows={3}
                      />
                    </div>
                    {canSendInvoiceActions && (
                      <>
                        <div className="sm:col-span-2">
                          <label className="block text-xs text-gray-600 mb-1.5">
                            Additional Recipient Email
                          </label>
                          <input
                            type="email"
                            data-testid="input-additional-recipient-email"
                            value={additionalRecipientEmail}
                            onChange={(e) => setAdditionalRecipientEmail(e.target.value)}
                            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white"
                            placeholder="extra@example.com"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Optional CC beyond the primary account / guest recipient.
                          </p>
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            className="flex items-start gap-3 cursor-pointer select-none"
                            data-testid="cc-contact-email-toggle"
                          >
                            <Switch
                              checked={ccContactEmail}
                              onCheckedChange={setCcContactEmail}
                              disabled={!contactEmail}
                              aria-label="CC booking contact email"
                            />
                            <span className="text-sm text-gray-700">
                              CC Booking Contact Email
                              {contactEmail ? (
                                <span className="block text-xs text-gray-500 mt-0.5 font-mono">
                                  ({contactEmail})
                                </span>
                              ) : (
                                <span className="block text-xs text-amber-700 mt-0.5">
                                  No contact email on this booking
                                </span>
                              )}
                            </span>
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label
                      className={`flex items-center gap-3 select-none ${canEditBilling ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                      data-testid="show-billing-info-toggle"
                    >
                      <Switch
                        checked={showBillingInfo}
                        onCheckedChange={setShowBillingInfo}
                        disabled={!canEditBilling}
                        aria-label="Show billing info on document"
                      />
                      <span className="text-sm text-gray-700">
                        Show billing info on document
                        <span className="text-gray-500"> (顯示發票抬頭)</span>
                      </span>
                    </label>
                    {canEditBilling && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={billingSaving}
                        onClick={() => void handleSaveBillingDetails()}
                        data-testid="save-billing-details"
                      >
                        {billingSaving ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4 mr-2" />
                        )}
                        Save Billing Details
                      </Button>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <div
              className="rounded-lg border border-gray-200 bg-slate-50/80 mb-4"
              data-testid="invoice-remarks-section"
            >
              <div className="px-4 py-3 space-y-2">
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Invoice Remarks (發票備註)
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    These remarks will be printed explicitly on the invoice under &apos;Service Remarks&apos;.
                  </p>
                </div>
                <textarea
                  data-testid="input-invoice-remarks"
                  value={invoiceRemarks}
                  readOnly={!canEditBilling}
                  onChange={(e) => setInvoiceRemarks(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white min-h-[80px] read-only:bg-gray-100 read-only:text-gray-600"
                  placeholder="Customer-facing remarks for the invoice"
                  rows={3}
                />
              </div>
            </div>

            {displayInvoices.length === 0 ? (
              <div
                className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500"
                data-testid="invoice-action-empty"
              >
                {emptyCopy}
              </div>
            ) : (
              <ul className="space-y-3" data-testid="invoice-action-list">
                {displayInvoices.map((entry) => {
                  const rowKey = invoiceRowKey(entry);
                  const pay = paidLabel(entry.status);
                  const pdfBusy = busyKey === busyId(entry, 'pdf');
                  const excelBusy = busyKey === busyId(entry, 'excel');
                  const generateLinkBusy = busyKey === busyId(entry, 'generate-link');
                  const revokeLinkBusy = busyKey === busyId(entry, 'revoke-link');
                  const sendBusy = busyKey === busyId(entry, 'send');
                  const rowBusy = pdfBusy || excelBusy || generateLinkBusy || revokeLinkBusy || sendBusy;
                  const issuing = canIssue(entry);
                  const showLinkActions = showPaymentLinkActions(entry);
                  const activeLink = hasActivePaymentLink(entry);
                  const generateBlocked = generateLinkDisabledReason(entry);
                  const generateDisabled = rowBusy || Boolean(generateBlocked);
                  const copyUrl = staffFacingPaymentLinkUrl(entry.paymentLinkUrl) ?? '';
                  const canCopyPaymentLink = copyUrl !== '';
                  const sendDisabled = rowBusy || entry.status === 'Voided' || entry.status === 'NonPaid' || (Boolean(entry.isVirtual) && !issuing);
                  return (
                    <li
                      key={rowKey}
                      className="rounded-lg border border-gray-200 bg-white px-4 py-3.5 shadow-sm"
                      data-testid={`invoice-action-row-${rowKey}`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className={`font-semibold text-gray-900 text-sm ${entry.isVirtual ? '' : 'font-mono'}`}>
                              {entry.invoiceNo}
                            </p>
                            <Badge variant="outline" className={getInvoiceTypeBadgeClass(entry.invoiceType)}>
                              {formatInvoiceTypeLabel(entry.invoiceType)}
                            </Badge>
                            <Badge variant="outline" className={pay.className}>
                              {pay.label}
                            </Badge>
                            {entry.isVirtual ? (
                              <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200">
                                Draft
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-base font-semibold text-gray-900">
                            {entry.totalAmount > 0
                              ? `HK$${entry.totalAmount.toLocaleString(undefined, {
                                  minimumFractionDigits: 0,
                                  maximumFractionDigits: 2,
                                })}`
                              : 'Complimentary'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end shrink-0">
                          <div
                            className="flex flex-wrap items-center gap-1.5"
                            data-testid={`invoice-action-doc-group-${rowKey}`}
                          >
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={rowBusy}
                              onClick={() => openPreview(entry)}
                              data-testid={`invoice-action-preview-${rowKey}`}
                              title="Preview"
                            >
                              <Eye className="w-4 h-4 mr-1.5" />
                              Preview
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={rowBusy}
                              onClick={() => void downloadPdf(entry)}
                              data-testid={`invoice-action-pdf-${rowKey}`}
                              title={entry.isVirtual
                                ? 'Download PDF from current booking (on-the-fly)'
                                : 'Download PDF'}
                            >
                              {pdfBusy ? (
                                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4 mr-1.5" />
                              )}
                              PDF
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={rowBusy}
                              onClick={() => void downloadExcel(entry)}
                              data-testid={`invoice-action-excel-${rowKey}`}
                              title={entry.isVirtual
                                ? 'Download Excel from current booking (on-the-fly)'
                                : 'Download Excel'}
                            >
                              {excelBusy ? (
                                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                              ) : (
                                <FileSpreadsheet className="w-4 h-4 mr-1.5" />
                              )}
                              Excel
                            </Button>
                          </div>
                          {canSendInvoiceActions && !showLinkActions && (
                            <div
                              className="inline-flex items-center"
                              data-testid={`invoice-action-pay-group-${rowKey}`}
                            >
                              <Button
                                type="button"
                                variant={issuing ? 'default' : 'outline'}
                                size="sm"
                                disabled={sendDisabled}
                                onClick={() => void sendToCustomer(entry)}
                                data-testid={`invoice-action-send-${rowKey}`}
                                title={sendTitle(entry)}
                                className={issuing
                                  ? 'bg-green-600 hover:bg-green-700 text-white'
                                  : 'border-blue-200 text-blue-800 hover:bg-blue-50'}
                              >
                                {sendBusy ? (
                                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                ) : (
                                  <Mail className="w-4 h-4 mr-1.5" />
                                )}
                                {issuing ? 'Send Invoice & Payment Link' : 'Send'}
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                      {canSendInvoiceActions && showLinkActions && (
                        <div
                          className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2"
                          data-testid={`invoice-action-pay-group-${rowKey}`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeLink && !entry.isVirtual ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={rowBusy}
                                onClick={() => openRevokePaymentLinkDialog(entry)}
                                data-testid={`invoice-action-revoke-link-${rowKey}`}
                                title={entry.invoiceType === 'pos_fnb'
                                  ? 'Expire Adyen link and void this F&B invoice'
                                  : 'Expire Adyen link (invoice stays unpaid)'}
                                className="border-red-200 text-red-700 hover:bg-red-50"
                              >
                                {revokeLinkBusy ? (
                                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                ) : (
                                  <XOctagon className="w-4 h-4 mr-1.5" />
                                )}
                                Revoke Link
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={generateDisabled}
                                onClick={() => void generatePaymentLink(entry)}
                                data-testid={`invoice-action-generate-link-${rowKey}`}
                                title={generateBlocked ?? (isDraftRow(entry)
                                  ? 'Create invoice and generate payment link (no email)'
                                  : 'Generate Adyen payment link for this invoice')}
                                className="border-amber-200 text-amber-900 hover:bg-amber-50"
                              >
                                {generateLinkBusy ? (
                                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                ) : (
                                  <Link2 className="w-4 h-4 mr-1.5" />
                                )}
                                Generate Link
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={rowBusy || !canCopyPaymentLink}
                              onClick={() => void copyPaymentLink(entry)}
                              data-testid={`invoice-action-copy-link-${rowKey}`}
                              title={canCopyPaymentLink
                                ? 'Copy existing payment link'
                                : 'Generate a payment link first'}
                              className="border-amber-200 text-amber-900 hover:bg-amber-50"
                            >
                              <Copy className="w-4 h-4 mr-1.5" />
                              Copy Link
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={rowBusy || !canCopyPaymentLink}
                              onClick={() => {
                                setQrPaymentUrl(copyUrl);
                                setIsQrModalOpen(true);
                              }}
                              data-testid={`invoice-action-show-qr-${rowKey}`}
                              title={canCopyPaymentLink
                                ? 'Show QR code for face-to-face payment'
                                : 'Generate a payment link first'}
                              className="border-amber-200 text-amber-900 hover:bg-amber-50"
                            >
                              <QrCode className="w-4 h-4 mr-1.5" />
                              Show QR Code
                            </Button>
                          </div>
                          <Button
                            type="button"
                            variant={issuing ? 'default' : 'outline'}
                            size="sm"
                            disabled={sendDisabled}
                            onClick={() => void sendToCustomer(entry)}
                            data-testid={`invoice-action-send-${rowKey}`}
                            title={sendTitle(entry)}
                            className={`ml-auto ${issuing
                              ? 'bg-green-600 hover:bg-green-700 text-white'
                              : 'border-blue-200 text-blue-800 hover:bg-blue-50'}`}
                          >
                            {sendBusy ? (
                              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                            ) : (
                              <Mail className="w-4 h-4 mr-1.5" />
                            )}
                            {issuing ? 'Send Invoice & Payment Link' : 'Send'}
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <>
            <div
              className="sticky top-0 z-10 -mx-6 -mt-6 mb-4 border-b border-gray-200 bg-white px-6 py-3"
              data-testid="invoice-action-preview-header"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={backToList}
                  data-testid="invoice-action-back-to-list"
                  className="text-gray-700"
                >
                  <ArrowLeft className="w-4 h-4 mr-1.5" />
                  {backLabel}
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  <p className={`text-sm font-semibold text-gray-900 ${selectedInvoice.isVirtual ? '' : 'font-mono'}`}>
                    {selectedInvoice.invoiceNo}
                  </p>
                  <Badge variant="outline" className={getInvoiceTypeBadgeClass(selectedInvoice.invoiceType)}>
                    {formatInvoiceTypeLabel(selectedInvoice.invoiceType)}
                  </Badge>
                  <Badge variant="outline" className={paidLabel(selectedInvoice.status).className}>
                    {paidLabel(selectedInvoice.status).label}
                  </Badge>
                </div>
              </div>
            </div>

            <DialogHeader className="sr-only">
              <DialogTitle>{documentLabel} preview — {selectedInvoice.invoiceNo}</DialogTitle>
              <DialogDescription>
                {selectedInvoice.isVirtual
                  ? `Preview of current booking fee for ${previewBooking.bookingNo || bookingNo}`
                  : `Preview of persisted invoice ${selectedInvoice.invoiceNo}`}
              </DialogDescription>
            </DialogHeader>

            <div className="w-full overflow-x-auto" data-testid="invoice-action-preview">
              <InvoiceDocumentPreview
                bookingNo={previewBooking.bookingNo || bookingNo || ''}
                accountNo={previewBooking.accountNo}
                dateTime={previewBooking.dateTime}
                flightNo={previewBooking.flightNo}
                flightOrigin={previewBooking.flightOrigin}
                flightDestination={previewBooking.flightDestination}
                issueDate={selectedInvoice.sentAt ?? selectedInvoice.createdAt}
                invoiceType={selectedInvoice.invoiceType}
                invoiceNo={selectedInvoice.invoiceNo}
                totalAmount={selectedInvoice.totalAmount}
                priceBreakdown={selectedInvoice.priceBreakdown}
                vipPassengerSummary={vipSummary}
                serviceRemarks={
                  selectedInvoice.invoiceType === 'pos_fnb'
                    ? (invoiceRemarks.trim() || 'Food & Beverage')
                    : (invoiceRemarks.trim() || null)
                }
                showBillingInfo={showBillingInfo}
                billingData={{
                  name: billingName.trim() || undefined,
                  company: billingCompany.trim() || undefined,
                  address: billingAddress.trim() || undefined,
                  phone: billingPhone.trim() || undefined,
                  email: billingEmail.trim() || undefined,
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-4 border-t sticky bottom-0 bg-white">
              <Button
                type="button"
                variant="outline"
                disabled={previewBusy}
                onClick={() => void downloadPdf(selectedInvoice)}
                data-testid={`invoice-action-preview-pdf-${invoiceRowKey(selectedInvoice)}`}
              >
                {busyKey === busyId(selectedInvoice, 'pdf') ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-2" />
                )}
                Download PDF
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={previewBusy}
                onClick={() => void downloadExcel(selectedInvoice)}
                data-testid={`invoice-action-preview-excel-${invoiceRowKey(selectedInvoice)}`}
              >
                {busyKey === busyId(selectedInvoice, 'excel') ? (
                  <Loader2 className="w-4 h-4 mr-2" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                )}
                Download Excel
              </Button>
              {canSendInvoiceActions && (
                <Button
                  type="button"
                  variant={canIssue(selectedInvoice) ? 'default' : 'outline'}
                  disabled={previewBusy || selectedInvoice.status === 'Voided' || selectedInvoice.status === 'NonPaid' || (Boolean(selectedInvoice.isVirtual) && !canIssue(selectedInvoice))}
                  onClick={() => void sendToCustomer(selectedInvoice)}
                  data-testid={`invoice-action-preview-send-${invoiceRowKey(selectedInvoice)}`}
                  title={sendTitle(selectedInvoice)}
                  className={canIssue(selectedInvoice)
                    ? 'bg-green-600 hover:bg-green-700 text-white'
                    : 'border-blue-200 text-blue-800 hover:bg-blue-50'}
                >
                  {busyKey === busyId(selectedInvoice, 'send') ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Mail className="w-4 h-4 mr-2" />
                  )}
                  {canIssue(selectedInvoice)
                    ? 'Send Invoice & Payment Link'
                    : (isReceiptMode ? 'Send Receipt' : 'Send Invoice')}
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
    <PaymentQrModal
      open={isQrModalOpen}
      paymentUrl={qrPaymentUrl}
      onClose={() => {
        setIsQrModalOpen(false);
        setQrPaymentUrl(null);
      }}
      testIdPrefix="invoice-action-payment-qr"
      titleId="invoice-action-payment-qr-title"
    />
    <AlertDialog
      open={isRevokeDialogOpen}
      onOpenChange={(open) => {
        setIsRevokeDialogOpen(open);
        if (!open) {
          setPendingRevokeEntry(null);
        }
      }}
    >
      <AlertDialogContent data-testid="invoice-action-revoke-link-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke Payment Link</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to revoke this payment link? The customer will no longer be able to pay using it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="invoice-action-revoke-link-cancel">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            data-testid="invoice-action-revoke-link-confirm"
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(event) => {
              event.preventDefault();
              void confirmRevokePaymentLink();
            }}
          >
            Revoke
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
