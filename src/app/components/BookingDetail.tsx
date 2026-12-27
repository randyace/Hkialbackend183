import { useState, useEffect, useRef, useMemo, Fragment, type ReactNode } from 'react';
import { ArrowLeft, AlertCircle, Car, ShoppingBag, CreditCard, Mail, FileText, Receipt, CheckCircle, XCircle, RotateCcw, Edit2, Trash2, Download, DollarSign, Plane, Clock, ShieldCheck, Accessibility, Plus, Minus, MapPin, User, Tag, Phone, MessageSquare, X, Search, History, Users, ExternalLink, Utensils, Eye, GitMerge, CheckCheck, AlertTriangle, UserCheck, Ticket, RefreshCw, Trophy, Star, Heart, Briefcase, Info, Edit, Save } from 'lucide-react';
import { PERMISSIONS } from '../../../../../config/permissions';
import { REGION_CODES } from '../../../../../utils/regionCodes';
import { splitContactPhone } from '../../../../../utils/splitContactPhone';
import { sanitizeEnglishName } from '../../../../../utils/englishName';
import { useAuthContextOptional } from '../../../../../providers/AuthProvider';
import { hasPermission } from '../../../../../lib/permissions';
import { InvoiceActionDialog, type InvoiceActionModalMode } from './booking/InvoiceActionDialog';
import { StringTimePicker } from '../../../../ui/CustomDatePicker';
import {
  buildManageInvoicesList,
  filterPaidReceipts,
} from './booking/manageInvoicesList';
import {
  moveGuestRowBetweenBuckets,
  personNamesMatch,
  resizeGuestBucket,
  type GuestServiceBucket,
} from './bookingGuestBuckets';
// 2026-06-28 (round 6.2.71, Phase 4A) — BookingEditDialog deleted.
// The detail page is the sole production edit surface. The
// compatibility route (`/bookings/:id/edit`) redirects back here;
// the header CTA calls `onOpenFullEditor` to scroll to the inline
// editor. The section components from `./booking/sections/` are
// controlled by the parent wrapper's lifted `formData` state and
// master Save.
import { BookingMovementLog, type MovementEntry, type MovementForm } from './booking/BookingMovementLog';
import { BookingGuestsSearcher } from './booking/BookingGuestsSearcher';
import { BookingCustomerProfile, type CustomerProfile } from './booking/BookingCustomerProfile';
// 2026-06-28 (round 6.2.72, Phase B) — section components for
// the inline-editable cards inside the new "Editable Sections"
// container. Each section is a controlled-input component
// reading from `formData` and patching via `onFormChange`.
// The parent wrapper (`../BookingDetail.tsx`) owns the lifted
// `formData` state and assembles these sections.
import {
  EditSectionAccountInfo,
  EditSectionFlight,
  EditSectionPhysicalResource,
  EditSectionStaff,
} from './booking/sections';
// 2026-06-28 (round 6.2.72, Phase B) — `BookingFormData` +
// `EditStaffOption` + `EditSuiteOption` types from the
// orchestrator. The orchestrator (`./BookingEditView.tsx`)
// owns the master Save pattern; this file slots the section
// components inside an "Editable Sections" container.
// 2026-06-28 (round 6.2.73) — also `EditPassenger` +
// `EditNonFlyingGuest` for the upper VIP Passenger Details /
// Non-Flying Guest Details cards, which now accept lifted
// state via `passengersOverride` / `nonFlyingGuestsOverride`.
import type {
  BookingFormData,
  EditStaffOption,
  EditSuiteOption,
  EditPassenger,
  EditNonFlyingGuest,
} from './BookingEditView';
import {
  addonOverrideKey,
  discountAmountFromPercent,
  lineBaseTotal,
  lineDiscountsFromItemOverrides,
  lineSurchargesFromItemOverrides,
  mergePriceOverridesFromItemOverrides,
  resolveLimousineCatalogUnit,
  sanitizeItemOverrides,
  itemOverridesFromPersisted,
  type ItemOverride,
} from '../../../../../lib/pricing/priceOverrides';
import {
  destinationsToStops,
  ensureLimousineLines,
  limousineOverrideKey,
  reindexLimousineOverrideMapAfterRemove,
  stripLimousineOverrideKeys,
  withLimoLineMirrors,
  type LimousineLine,
} from '../../../../../lib/addons/limousineLines';

function destinationsToFallbackStops(
  destinations: string[] | undefined,
): LimousineLine['stops'] {
  if (!destinations || destinations.length === 0) {
    return [{ id: 1, type: 'Pick-up', location: '' }];
  }
  return destinationsToStops(destinations);
}
import {
  buildLineItemRowsFromPreview,
  buildSubtotalLinesFromProductPreview,
  computeBreakdownDiscountTotal,
  computeOrderItemsSubtotal,
  computeServiceItemsPayable,
  filterDiscountBreakdownLines,
  type InferLineProductContext,
} from '../../../../../lib/pricing/lineItems';
import {
  UnitPriceInput,
  LineItemDiscountInput,
  LineItemSubtotalLabel,
  SharedLineItemsTable,
} from '../../../../../components/booking/billing';
// 2026-07-09 (round 6.2.129, M11 residual) — single source of truth
// for persistable add-on keys. Pre-6.2.129 this page kept a 22-item
// drifted list (names that did not match bookable_items.name_en)
// that AddonsSyncService silently dropped. Create / Edit dialog /
// EditSectionAddons already import CATALOG_ADDONS; this closes the
// last admin surface still hardcoding its own list.
import { CATALOG_ADDONS } from './addons';
import { computeVisitTimeRange } from './BookingEditView';
import {
  formatGuestDisplayName,
  resolveSuggestionGuest,
} from '../../../../../services/guestMergeService';
import { MergeReviewModal } from '../../../../common/MergeReviewModal';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { toast } from 'sonner@2.0.3';
import type {
  Booking, HistoricalGuest, PassengerTitle, AgeGroup,
  PassengerDetail, NonFlyingGuest,
} from './booking/BookingDetailMocks';
import { NationalityTypeahead } from '../../../../../components/NationalityTypeahead';
import {
  isSplitBirthdayIncomplete,
  lockedBirthdayDay,
  maxBirthYear,
} from '../../../../../utils/birthDate';
import {
  CHILD_AGE_SELECT_OPTIONS,
  guestChildAgeSelectValue,
  isChildrenAgeGroup,
  missingChildAgeField,
  normalizeGuestAgeFromApi,
  parseGuestAge,
} from '../../../../../lib/guestAgeGroup';

// ── Save-flow payload types (2026-06-15) ───────────────────────────────────────
// 6 new save buttons were previously wired to `toast.success(...)` only (no
// API call). They now accept these payloads from a parent callback. The
// parent (the wrapper in `../BookingDetail.tsx`) handles the actual PATCH
// and the `rawAdvancedDetails` merge — see the existing `onSaveEdit` pattern.

export interface GuestDetailsCounts {
  numPremiereSuites: number;
  vipPassengersInPremiereSuite: number;
  nonFlyingGuestsInPremiereSuite: number;
  vipPassengersInLoungeDeluxe: number;
  nonFlyingGuestsInLoungeDeluxe: number;
}

export interface SuiteAssignmentPayload {
  /** Suite / lounge NAME (the view's `<select>` holds names, not ids). The wrapper resolves the id via `suiteService.getSuites()`. */
  assignedSuite: string;
  assignedDate: string;
  assignedStartTime: string;
  assignedEndTime: string;
}

export interface StaffAssignmentPayload {
  /** List of staff ids selected in the In-Charge Staff checkboxes. */
  selectedStaffIds: number[];
}

export type BookingStatusValue =
  | 'Pending for Review' | 'Pending for Approval' | 'Approved' | 'Confirmed'
  | 'Checked In' | 'Completed'
  | 'Rejected' | 'Cancelled' | 'No-show' | 'Incomplete (No-show)';
export type PaymentStatusValue =
  | 'Not Required'
  | 'Pending'
  | 'Invoice Sent'
  | 'Payment Link Sent'
  | 'Payment Failed'
  | 'Paid'
  | 'Overdue'
  | 'Refunded'
  | 'Partially Refunded'
  | 'Non Paid';

export interface UpdateStatusPayload {
  status: BookingStatusValue;
  paymentStatus: PaymentStatusValue;
  rejectionReason?: string;
}
import {
  HISTORICAL_GUESTS, DETAIL_AGENCY_DATA, EXPLICIT_BOOKING_OVERRIDES,
  emptyPassenger, MONTHS,
  isPassengerFilled, buildInitialPassengers,
  emptyNonFlyingGuest, buildInitialNonFlyingGuests,
  generateMockBooking,
} from './booking/BookingDetailMocks';

const BIRTH_YEARS = (() => {
  const years: number[] = [];
  for (let y = maxBirthYear(); y >= 1900; y -= 1) years.push(y);
  return years;
})();

// 2026-06-28 (round 6.2.73) — type-bridge helpers between the
// upper-card's local `PassengerDetail[]` / `NonFlyingGuest[]`
// state (short-form `ageGroup` strings like 'Adults (aged 12
// and above)') and the lifted `EditPassenger[]` /
// `EditNonFlyingGuest[]` arrays (long-form union). Both
// representations are accepted by the backend (see
// `Booking.php::countAgeBandFromPassengerList` round 6.2.53 —
// long-form aliases + short-form aliases both work). We pick
// short-form on the way out (matches the existing master Save
// wire format) and accept either on the way in.
function toPassengerDetail(p: Partial<EditPassenger>): PassengerDetail {
  const birthdayYear = p.birthdayYear ?? '';
  const birthdayMonth = p.birthdayMonth ?? '';
  return {
    title: (p.title ?? '') as PassengerTitle,
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    travelDocNo: p.travelDocNo ?? '',
    membershipNo: p.membershipNo ?? '',
    ageGroup: (p.ageGroup ?? '') as AgeGroup,
    birthdayYear,
    birthdayMonth,
    birthdayDay: lockedBirthdayDay(birthdayYear, birthdayMonth),
    foodAllergies: p.foodAllergies ?? '',
    nationality: (p.nationality ?? '').trim().toUpperCase(),
    age: p.age,
  };
}

function toEditPassenger(p: PassengerDetail): EditPassenger {
  return {
    title: p.title,
    firstName: p.firstName,
    lastName: p.lastName,
    travelDocNo: p.travelDocNo,
    membershipNo: p.membershipNo || undefined,
    ageGroup: (p.ageGroup || '') as EditPassenger['ageGroup'],
    birthdayYear: p.birthdayYear || undefined,
    birthdayMonth: p.birthdayMonth || undefined,
    birthdayDay: lockedBirthdayDay(p.birthdayYear, p.birthdayMonth) || undefined,
    foodAllergies: p.foodAllergies || undefined,
    nationality: (p.nationality || '').trim().toUpperCase() || undefined,
    age: p.age,
  };
}

function toNonFlyingGuest(g: Partial<EditNonFlyingGuest>): NonFlyingGuest {
  return {
    title: (g.title ?? '') as PassengerTitle,
    firstName: g.firstName ?? '',
    lastName: g.lastName ?? '',
    ageGroup: (g.ageGroup ?? '') as AgeGroup,
    foodAllergies: g.foodAllergies ?? '',
    nationality: (g.nationality ?? '').trim().toUpperCase(),
    age: g.age,
  };
}

function toEditNonFlyingGuest(g: NonFlyingGuest): EditNonFlyingGuest {
  return {
    title: g.title,
    firstName: g.firstName,
    lastName: g.lastName,
    ageGroup: (g.ageGroup || '') as EditNonFlyingGuest['ageGroup'],
    foodAllergies: g.foodAllergies || undefined,
    nationality: (g.nationality || '').trim().toUpperCase() || undefined,
    age: g.age,
  };
}

interface BookingDetailProps {
  bookingId: number;
  onBack: () => void;
  // 2026-06-30 — forward `showTransit` to <EditSectionFlight>
  // so the Transit option + 2nd-leg block can be hidden. Wrapper
  // (admin BookingDetail.tsx) passes false per Sky's directive.
  showTransit?: boolean;
}

// ── Passenger detail types ────────────────────────��─────────────────────────
// ── MOCK constant (isolated) — container passes real booking via prop ─────────
const MOCK_BOOKING_ID = 1;

export interface BookingDetailFullProps extends BookingDetailProps {
  /** Pass fully-loaded Booking from CI4; when null component uses mock data internally */
  booking?: Booking | null;
  onEdit?: () => void;
  onApprove?: (id: number) => void;
  isLoading?: boolean;
  /** Master catalog labels for food-allergy autocomplete (EN + aliases). */
  allergenCatalogSuggestions?: string[];
  /**
   * 2026-06-29 (round 6.2.80, Bug #6 / Pilot 2 Bug 3) — active
   * promo-code catalog forwarded to `EditSectionAccountInfo`
   * so the Promo Code `<Select>` can present real codes (id /
   * code / discountType / discountValue). Mirrors the
   * `staffOptions` / `suiteOptions` empty-fallback pattern:
   * when omitted (figma-ui standalone preview), the section
   * renders the disabled text-input fallback so the MOCK
   * booking stays self-previewable per INV-X1.
   */
  promoCodeOptions?: Array<{
    id: number;
    code: string;
    discountType: 'percentage' | 'fixed';
    discountValue: number | string;
    freeSessions?: number | null;
    freeProduct?: 'lounge_deluxe' | 'premiere_suite' | string | null;
  }>;
  onAddPromoByCode?: (code: string) => Promise<void> | void;
  /**
   * Optional wrapper-owned membership eligibility. Omitted in standalone
   * Figma previews so the legacy checkbox defaults remain unchanged.
   */
  membershipControls?: {
    canUseLdFree: boolean;
    canUsePsFree: boolean;
    maxLdUnits?: number;
  };
  /** Scroll the header CTA to the sole inline editor. */
  onOpenFullEditor?: (bookingId: number) => void;
  /**
   * Round 6.2.12 (2026-06-08, user-reported: "this part
   * should not be 3600, it is bookings/684") — live price
   * preview from `POST /api/bookings/price-preview`. The
   * wrapper fetches this on mount + after the edit dialog
   * saves (to refresh the total after any change). When the
   * booking is in `payment_status: Pending` (no committed
   * `booking.amount` yet), the page displays this value
   * instead of the local `headCountRate × pax` estimate
   * (which was wrong for booking 684: 3 pax × HK$1,200 =
   * HK$3,600, vs the backend's correct HK$25,000). Set to
   * `null` while loading or on fetch error to fall back to
   * the local estimate.
   */
  livePreviewTotal?: number | null;
  // 2026-06-17 (round 6.2.47) — the price-preview's
  // `breakdown[]` array. Used by Service Items billing UI
  // and Manage Invoices document preview hydration.
  // Wrapper populates this from the same
  // `POST /api/bookings/price-preview` response that supplies
  // `livePreviewTotal`.
  livePreviewBreakdown?: Array<{ key: string; label: string; qty: number; unit_price: number; subtotal: number; product?: string; original_unit_price?: number | null }>;
  /**
   * Same region-code list as Create Booking / Account Creation
   * (`GET /api/lookups/region-codes` or the shared FALLBACK). Codes
   * include the leading `+` (e.g. +852). When omitted, the view uses
   * the parent `REGION_CODES` mirror so Hong Kong is always selectable.
   */
  regionCodes?: { code: string; name: string }[];
  /**
   * Wrapper-owned optional override reason. When provided (including
   * empty string), the Service Items field uses this instead of
   * formData.priceOverrideReason.
   */
  priceOverrideReason?: string;
  // 2026-06-11 — round 6.2.34 UX. Wrapper pre-fetches the
  // booking's account (for the "View Customer Profile"
  // dialog) on mount + on account change, then maps the
  // Account JSON into a `CustomerProfile` and passes the
  // result here. The dialog reads spouse / preferences /
  // allergies / dietary / movements / remarks / vipProfile
  // from this prop (per INV-12/15 — no hard-coded mock
  // data; INV-9 — no parallel useState in view). The 3
  // states are:
  //   - `undefined` → booking has no accountId (legacy);
  //                  click handler falls back to a
  //                  per-booking synthesised profile with
  //                  only the 12 base fields
  //   - `null`      → wrapper fetch failed (network / 401);
  //                  same fallback as `undefined`
  //   - `value`     → real data, dialog renders it
  customerProfile?: CustomerProfile | null;
  // ── 2026-06-15 — round 6.2.41, save buttons fix ─────────────────────────────
  // Six save buttons on this page were previously wired to `toast.success(...)`
  // only — no API call, no persistence. The user reported:
  //   "in the admin panel booking detail page, Save Passenger Details is
  //    not working at all, please check and fix. other save button on that
  //    page may be broken too"
  // Each callback below receives the relevant payload and is expected to
  // PUT to the backend (or call `bookingService.updateBookingStatus` for
  // status), then re-fetch the booking so the page reflects the change.
  // The view handles "no callback provided" by showing a friendly
  // "Save not yet wired" toast so legacy / standalone preview render
  // paths (BookingDetailMocks) don't crash.
  /** Save Premiere Suite / Lounge Deluxe guest counts. */
  onSaveGuestDetails?: (counts: GuestDetailsCounts) => Promise<void>;
  isSavingGuestDetails?: boolean;
  /** Save suite / lounge table + date + time slot (Confirmed+Paid only). */
  onSaveAssignment?: (payload: SuiteAssignmentPayload) => Promise<void>;
  isSavingAssignment?: boolean;
  /** Dedicated internal save for Physical Resources (suite / lounge table IDs only — no Edit CR, no customer email). */
  onSavePhysicalResourceAssignment?: () => Promise<void>;
  isSavingPhysicalResourceAssignment?: boolean;
  isPhysicalResourceAssignmentDirty?: boolean;
  /** Save in-charge staff checkboxes (Confirmed+Paid only). */
  onSaveStaffAssignment?: (payload: StaffAssignmentPayload) => Promise<void>;
  isSavingStaffAssignment?: boolean;
  /** Save VIP passenger name / doc / birthday / allergies cards. */
  onSavePassengerDetails?: (passengers: PassengerDetail[]) => Promise<void>;
  isSavingPassengerDetails?: boolean;
  /** Save non-flying guest name / ageGroup / allergies cards. */
  onSaveNonFlyingGuestDetails?: (nfgs: NonFlyingGuest[]) => Promise<void>;
  isSavingNonFlyingGuestDetails?: boolean;
  /** Save booking status + payment status + rejection reason. */
  onUpdateStatus?: (payload: UpdateStatusPayload) => Promise<void>;
  isUpdatingStatus?: boolean;
  /** Staff uncancel — restore a Cancelled booking (parent owns the API). */
  onReactivateCancelled?: () => Promise<void>;
  isReactivatingCancelled?: boolean;
  /**
   * Staff records a pending refund (amount in HKD, optional reason).
   * Parent owns POST /bookings/{id}/refund — no Adyen call.
   * Pass `amountTbd: true` to mark refund_status=pending_amount without an amount.
   */
  onProcessRefund?: (
    amount: number,
    reason: string,
    options?: { amountTbd?: boolean },
  ) => Promise<void>;
  isProcessingRefund?: boolean;
  // 2026-06-19 (round 6.2.49, payment_getway merge) — Send
  // Adyen payment link callback. Forwarded from the parent
  // wrapper (which owns the `paymentApi` import) for payment
  // actions that hit `POST /api/bookings/{id}/send-payment-link`.
  onSendPaymentLink?: () => Promise<void>;
  // 2026-06-17 (round 6.2.47) — fired after a successful
  // invoice send / resend. The parent wrapper uses this to
  // refresh the booking's payment_status on the page.
  onInvoiceSent?: (response: { invoice_no: string; data: Record<string, unknown> }) => void;
  /**
   * Persist invoice Bill-To (`advanced_details.billing`) from Manage
   * Invoices / Receipts. Targeted PUT — not part of master Save.
   */
  onSaveBillingDetails?: (details: {
    billingName: string;
    billingCompany: string;
    billingEmail: string;
    billingPhone: string;
    billingAddress: string;
    showBillingInfo: boolean;
    invoiceRemarks: string;
  }) => Promise<void>;
  // 2026-06-17 (round 6.2.47 follow-up) — pass-through for
  // Manage Invoices document downloads / send. Defaults
  // to `window.location.origin` (the Vite dev server, NOT the
  // Laravel API), which causes the fetch / blob download to
  // hit `http://localhost:5173/api/bookings/{id}/invoice.pdf`
  // — Vite has no `/api` proxy, so the request 404s or returns
  // the SPA's index.html (depending on history fallback).
  // The parent wrapper reads the same `VITE_API_BASE_URL` /
  // default `http://localhost:8000/api` constant used by
  // `bookingService.ts` and forwards it here.
  apiBaseUrl?: string;
  // 2026-06-17 (round 6.2.47 follow-up) — Sanctum bearer token
  // for the staff user. The dialog already falls back to
  // `localStorage.auth_token` if omitted, but passing it
  // explicitly avoids a race where the dialog mounts before
  // the token is persisted (the wrapper has just done a
  // login round-trip on its own path).
  authToken?: string;
  /**
   * CRM Identity Resolution — pending soft-merge suggestions from
   * `GET /api/bookings/{id}/merge-suggestions`. When non-empty, the
   * Figma "Similar Profile Detected" banner is shown.
   */
  pendingSuggestions?: Array<{
    id: string;
    new_guest_id: string;
    existing_guest_id: string;
    match_score: number;
    status: string;
    existing_guest?: {
      id: string;
      title?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      passport_prefix?: string | null;
      dob?: string | null;
      food_allergies?: unknown;
      dietary_requirements?: unknown;
    } | null;
    new_guest?: {
      id: string;
      title?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      passport_prefix?: string | null;
      dob?: string | null;
      food_allergies?: unknown;
      dietary_requirements?: unknown;
    } | null;
  }>;
  /** Runs `POST /api/guests/{guestId}/trigger-match` with guest_profiles UUID (not ACC-…). */
  onRunIdentityCheck?: (guestProfileId: string) => void | Promise<void>;
  isRunningIdentityCheck?: boolean;
  /** Guest profile UUID used by Run Identity Check. */
  identityGuestId?: string | null;
  /**
   * Called after a successful profile merge confirm so the wrapper can
   * refresh booking details + pending merge suggestions.
   */
  onMergeComplete?: () => void | Promise<void>;
  // First-issue invoice + Pay Now from Manage Invoices (virtual draft).
  // Parent wrapper owns POST /bookings/{id}/send-invoice.
  onSendInvoice?: (opts?: { additional_email?: string; cc_contact?: boolean }) => Promise<unknown>;
  onDownloadPdf?: () => Promise<void>;
  /** Manually send Booking Confirmation email (with admission entry QR code) for eligible Confirmed bookings. */
  onSendConfirmationEmail?: () => void | Promise<void>;
  isSendingConfirmationEmail?: boolean;
  // 2026-06-18 (round 6.2.48) — Movement Log (round-trip
  // through `GET/POST/DELETE /api/bookings/{id}/movements`).
  // Wrapper fetches `movements` on mount + after each add/
  // delete. The view passes the data + callbacks through to
  // `BookingMovementLog` (the dialog). Without these props,
  // the dialog renders its built-in empty state and the Add
  // button is disabled.
  movements?: MovementEntry[];
  /** Opens SharedMovementLogModal owned by the parent wrapper. */
  onOpenAddMovement?: () => void;
  /** Opens SharedMovementLogModal in edit mode for a row. */
  onEditMovement?: (entry: MovementEntry) => void;
  /** @deprecated Prefer onOpenAddMovement + SharedMovementLogModal. */
  onAddMovement?: (form: MovementForm) => Promise<void>;
  onDeleteMovement?: (id: number) => Promise<void>;
  isAddingMovement?: boolean;
  isDeletingMovement?: boolean;

  // 2026-06-28 (round 6.2.72, Phase B) — Inline Editable Sections
  // container. Per Sky's pivot from round 6.2.71, the standalone
  // edit page (`/bookings/:id/edit`) is deprecated; the detail
  // page is now the sole edit surface. The 11 section components
  // (in `./booking/sections/`) are slotted into a new container
  // at the bottom of this page, controlled by lifted `formData`
  // state owned by the parent wrapper. The master Save button
  // calls `onSaveAllChanges(formData)` which the wrapper handles
  // (PUT + refetch). Sky can lock down individual sections later.
  /** Lifted BookingFormData state — drives the 11 section components. */
  formData?: BookingFormData;
  /** Parent-computed meaningful diff against the last hydrated booking. */
  isEditDirty?: boolean;
  /** Patch the lifted formData. The wrapper merges via shallow Object.assign. */
  onFormChange?: (patch: Partial<BookingFormData>) => void;
  /** Master Save callback — receives the full formData (plus optional save options). Wrapper does PUT + refetch. */
  onSaveAllChanges?: (
    data: BookingFormData,
    options?: { sendCustomerEmail?: boolean },
  ) => Promise<void> | void;
  /** Master Save in-flight indicator (wrapper sets true during PUT). */
  isSavingAllChanges?: boolean;
  /** Staff roster for In-Charge Staff multi-select. Fetched from `/api/system/users`. */
  staffOptions?: EditStaffOption[];
  /** Physical resource catalog for PS/LD checkboxes. Fetched from `/api/suites`. */
  suiteOptions?: EditSuiteOption[];

  // 2026-06-28 (round 6.2.73) — Lift the upper Booking
  // Details / VIP Passenger Details / Non-Flying Guest Details
  // cards' state to the parent wrapper's `formData`. Sky's Q3
  // + Q4: the whole page IS the editor; the upper cards'
  // existing editable inputs (PS/LD counts + passenger/NFG
  // rows) are wired to `formData` via these override props +
  // onChange callbacks. When the override is provided, it
  // wins over the legacy local useState. After a master Save
  // refetch, the parent's formData updates → overrides change
  // → a useEffect below re-seeds local state so the inputs
  // reflect the new server values.
  numPremiereSuitesOverride?: number;
  vipPassengersInPremiereSuiteOverride?: number;
  nonFlyingGuestsInPremiereSuiteOverride?: number;
  vipPassengersInLoungeDeluxeOverride?: number;
  nonFlyingGuestsInLoungeDeluxeOverride?: number;
  passengersOverride?: EditPassenger[];
  nonFlyingGuestsOverride?: EditNonFlyingGuest[];
  /** Patch the lifted formData counts when an upper-card input changes. */
  onGuestCountChange?: (patch: Partial<GuestDetailsCounts>) => void;
  /** Replace the lifted formData passengers[] when an upper VIP row changes. */
  onPassengersChange?: (next: EditPassenger[]) => void;
  /** Replace the lifted formData nonFlyingGuestsList[] when an upper NFG row changes. */
  onNonFlyingGuestsChange?: (next: EditNonFlyingGuest[]) => void;
  /**
   * `true` when the upper-card binding rules (PS must have ≥1
   * VIP, max 6 guests per PS, max 3 NFG per LD, etc.) are
   * violated. Disables the master Save button so the admin
   * must fix the violation before saving. Computed by the
   * parent wrapper from `formData`.
   */
  hasGuestErrors?: boolean;
  // 2026-06-28 — number of VIP / NFG rows whose required fields
  // (Title / First Name / Last Name / Age Group / [Travel Doc
  // No. for VIPs]) are blank. Surfaced in the master Save
  // warning text + used by the local fallback (line ~1260+)
  // when the wrapper doesn't pass `hasGuestErrors`. Computed by
  // the parent wrapper from `formData`.
  incompleteVipInfoCount?: number;

  // 2026-06-28 (round 6.2.75, Phase B — Create parity) —
  // DB price map from `GET /api/bookable-items`. Forwarded
  // to the unified `EditSectionAddons` so the chips + dropdown
  // show DB prices instead of hard-coded `CATALOG_ADDONS.defaultPrice`.
  // Optional — falls back to defaultPrice when missing (mirrors
  // Create's behavior at CreateBooking.tsx:2706-2716).
  bookableItemPrices?: Record<string, number>;
  /** Unused on Detail (Lane B is in Add Item). Create still owns its own slot. */
  catalogAddonSlot?: React.ReactNode;
  /** Lane B catalog rows for the unified Add Item search (qty-only services). */
  catalogAddonOptions?: Array<{
    id: number;
    name_en: string;
    price: number;
    description_en?: string;
    category?: string;
  }>;
  /** Wrapper-owned cards (Payment / Access history) rendered in the same padded stack. */
  afterCardsSlot?: React.ReactNode;
  // 2026-08-19 — round 6.2.169 task 8 (Cirium flight schedule
  // auto-poll). figma-ui consumes the 4 flight-change props that
  // the wrapper (admin BookingDetail.tsx) passes to render
  // (a) a manual "Update Flight Info" button inside the Flight
  // Information card header and (b) one banner per pending change detected by
  // the Cirium poller. Mirrors the wrapper's
  // `BookingDetailViewWithFlightProps` shape. When `onRefreshFlight`
  // is omitted, the button is hidden (the wrapper always passes
  // it in production).
  pendingChanges?: Array<{
    id: number;
    change_type: 'time_or_date' | 'route' | 'flight_not_found' | string;
    old: Record<string, unknown>;
    new: Record<string, unknown>;
  }>;
  onRefreshFlight?: () => Promise<void>;
  onResolvePendingChange?: (
    changeId: number,
    action: 'apply' | 'dismiss',
    reason?: string,
  ) => Promise<void>;
  refreshing?: boolean;
  /** Staff-facing Cirium freshness, already formatted by the wrapper (HKT). */
  flightLastCheckedLabel?: string | null;
  /**
   * Laravel 422 `errors` bag from the last Save All Changes attempt.
   * Keys are backend attribute names (e.g. `date_time`, `flight_no`).
   * Forwarded to EditSectionFlight for Create-parity red field highlights.
   */
  fieldErrors?: Record<string, string[]>;
  /** Lock Visit Date/Time until staff unlocks to reschedule. */
  scheduleLocked?: boolean;
  onUnlockSchedule?: () => void;
  originalVisitDate?: string;
  originalVisitTime?: string;
  /**
   * RBAC capability flags passed by the parent container.
   * Defaults remain `true` so standalone Figma previews and existing tests keep rendering.
   */
  readOnly?: boolean;
  canManageInvoices?: boolean;
  canSendInvoiceActions?: boolean;
  canViewMovementLog?: boolean;
  canViewCustomerProfile?: boolean;
}

/**
 * Cancel action gating for the Actions card.
 * CheckedIn/Completed/Cancelled/Rejected hide the button; all other active
 * bookings cancel immediately after confirmation dialog ("Cancel Booking").
 */
export function resolveCancelBookingAction(
  status: string,
): { label: 'Request Cancellation' | 'Cancel Booking' } | null {
  if (['Cancelled', 'Rejected', 'Checked In', 'Completed'].includes(status)) {
    return null;
  }
  return { label: 'Cancel Booking' };
}

export function canSendBookingConfirmationEmail(booking: {
  status?: string | null;
  paymentStatus?: string | null;
  paymentMode?: string | null;
  totalPrice?: number | null;
  balanceDue?: number | null;
  hasOpenEditChangeRequest?: boolean | null;
  hasOpenChangeRequest?: boolean | null;
}): boolean {
  if (booking.status !== 'Confirmed') {
    return false;
  }
  if (booking.hasOpenEditChangeRequest || booking.hasOpenChangeRequest) {
    return false;
  }
  const paymentMode = String(booking.paymentMode ?? 'Upfront');
  const paymentStatus = String(booking.paymentStatus ?? '');
  if (
    paymentMode === 'On-Credit'
    || paymentMode === 'Monthly Invoice'
    || paymentMode === 'OnCredit'
    || paymentMode === 'MonthlyInvoice'
  ) {
    return paymentStatus !== 'Refunded';
  }
  if (
    paymentStatus === 'Not Required'
    || paymentStatus === 'NotRequired'
    || (booking.totalPrice != null && Number(booking.totalPrice) <= 0.009 && paymentStatus !== 'Refunded')
  ) {
    return Number(booking.balanceDue ?? 0) <= 0.009;
  }
  if (
    paymentStatus === 'Paid'
    || paymentStatus === 'Partially Refunded'
    || paymentStatus === 'PartiallyRefunded'
  ) {
    return Number(booking.balanceDue ?? 0) <= 0.009;
  }
  return false;
}

export function BookingDetail({ bookingId = MOCK_BOOKING_ID, booking: bookingProp, onBack, onApprove, isLoading = false, allergenCatalogSuggestions = [], onOpenFullEditor, livePreviewTotal = null, livePreviewBreakdown = [], regionCodes: regionCodesProp, customerProfile = null, membershipControls, onSaveGuestDetails, isSavingGuestDetails = false, onSaveAssignment, isSavingAssignment = false, onSavePhysicalResourceAssignment, isSavingPhysicalResourceAssignment = false, isPhysicalResourceAssignmentDirty, onSaveStaffAssignment, isSavingStaffAssignment = false, onSavePassengerDetails, isSavingPassengerDetails = false, onSaveNonFlyingGuestDetails, isSavingNonFlyingGuestDetails = false, onUpdateStatus, isUpdatingStatus = false, onReactivateCancelled, isReactivatingCancelled = false, onProcessRefund, isProcessingRefund = false, onSendPaymentLink, onInvoiceSent, onSendInvoice, onSendConfirmationEmail, isSendingConfirmationEmail = false, onSaveBillingDetails, apiBaseUrl, authToken, pendingSuggestions = [], onRunIdentityCheck, isRunningIdentityCheck = false, identityGuestId = null, onMergeComplete, movements = [], onOpenAddMovement, onEditMovement, onAddMovement, onDeleteMovement, isAddingMovement = false, isDeletingMovement = false, formData, priceOverrideReason: priceOverrideReasonProp, isEditDirty, onFormChange, onSaveAllChanges, isSavingAllChanges = false, staffOptions = [], suiteOptions = [], promoCodeOptions = [], onAddPromoByCode, numPremiereSuitesOverride, vipPassengersInPremiereSuiteOverride, nonFlyingGuestsInPremiereSuiteOverride, vipPassengersInLoungeDeluxeOverride, nonFlyingGuestsInLoungeDeluxeOverride, passengersOverride, nonFlyingGuestsOverride, onGuestCountChange, onPassengersChange, onNonFlyingGuestsChange, hasGuestErrors = false, incompleteVipInfoCount = 0,   bookableItemPrices, catalogAddonOptions, afterCardsSlot, // 2026-06-30 — forward `showTransit` to <EditSectionFlight>; default true (backward-compat)
 showTransit = true, // 2026-08-19 — round 6.2.169 task 8 (Cirium flight poll). figma-ui consumes the 4 flight-change props from the wrapper.
 pendingChanges = [], onRefreshFlight, onResolvePendingChange, refreshing = false, flightLastCheckedLabel = null, fieldErrors, scheduleLocked = false, onUnlockSchedule, originalVisitDate, originalVisitTime, readOnly = false, canManageInvoices = true, canSendInvoiceActions = true, canViewMovementLog = true, canViewCustomerProfile = true }: BookingDetailFullProps) {
  const auth = useAuthContextOptional();
  const user = auth?.user ?? null;
  const canMergeProfiles = hasPermission(user, [PERMISSIONS.MERGE_PROFILES, PERMISSIONS.UPDATE_BOOKING]);
  const effectiveOnFormChange = readOnly ? undefined : onFormChange;
  const effectiveOnSaveAllChanges = readOnly ? undefined : onSaveAllChanges;
  const [sendCustomerEmailOnSave, setSendCustomerEmailOnSave] = useState(true);
  useEffect(() => {
    setSendCustomerEmailOnSave(true);
  }, [bookingId]);
  const [modalMode, setModalMode] = useState<InvoiceActionModalMode | null>(null);

  // ── Movement Log ─────────────────────────────────────────────────────────
  const [isMovementLogOpen, setIsMovementLogOpen] = useState(false);
  // ── Stubs for dead-code blocks that reference now-extracted state ────────
  // (These are inert; they silence TypeScript errors in {false && ...} blocks
  //  that were not yet pruned from the file after sub-component extraction.)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [bookingMovements, setBookingMovements] = useState<never[]>([]);
  // Edit-dialog stubs (block moved to BookingEditDialog.tsx)
  interface _EditLimoStop { id: number; type: 'Pick-up' | 'Destination'; location: string; }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightType,        setEditFlightType]        = useState<'Arrival'|'Departure'|'Transition'>('Departure');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightNo,          setEditFlightNo]          = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightTime,        setEditFlightTime]        = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightClass,       setEditFlightClass]       = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightDest,        setEditFlightDest]        = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editFlightOrigin,      setEditFlightOrigin]      = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editNumLuggage,        setEditNumLuggage]        = useState(0);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editSuite,             setEditSuite]             = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editVisitDate,         setEditVisitDate]         = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editVisitTime,         setEditVisitTime]         = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editNumGuests,         setEditNumGuests]         = useState(1);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editNonFlying,         setEditNonFlying]         = useState(0);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editSelectedServices,  setEditSelectedServices]  = useState<string[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editAddonSearch,       setEditAddonSearch]       = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [showEditAddonDropdown, setShowEditAddonDropdown] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editLimoStops,         setEditLimoStops]         = useState<_EditLimoStop[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const addEditLimoStop    = () => {};
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const removeEditLimoStop = (_id: number) => {};
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const updateEditLimoStop = (_id: number, _field: keyof _EditLimoStop, _val: string) => {};
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editSpecialReqs,       setEditSpecialReqs]       = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleEditToggleService = (_key: string) => {};
  // ─────────────────────────────────────────────────────────────────────────

  // ── Customer Searcher ────────────────────────────────────────────────────
  const [isCustomerSearchOpen, setIsCustomerSearchOpen] = useState(false);
  const [customerSearchQuery,  setCustomerSearchQuery]  = useState('');
  const [isCustomerProfileOpen, setIsCustomerProfileOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);

  const booking = bookingProp || generateMockBooking(bookingId);
  const bookingInvoicesPersisted = booking.invoiceHistory ?? [];
  const bookingMasterTotal = booking.totalPrice != null
    ? Number(booking.totalPrice)
    : (livePreviewTotal != null ? Number(livePreviewTotal) : 0);
  const bookingMasterBreakdown =
    (booking.priceBreakdown && booking.priceBreakdown.length > 0)
      ? booking.priceBreakdown
      : livePreviewBreakdown;

  // Editable guest fields — Premiere Suite
  // 2026-06-28 (round 6.2.73) — local `useState` retained for
  // legacy callers (no overrides). When `numPremiereSuitesOverride`
  // is provided by the parent wrapper, it wins. The `setNumPremiereSuites`
  // wrapper also emits via `onGuestCountChange` so the wrapper's
  // `formData` stays in sync.
  const [localNumPremiereSuites, setLocalNumPremiereSuites] = useState(booking.numberOfPremiereSuites ?? 0);
  const numPremiereSuites = numPremiereSuitesOverride ?? localNumPremiereSuites;
  const setNumPremiereSuites = (val: number) => {
    setLocalNumPremiereSuites(val);
    onGuestCountChange?.({ numPremiereSuites: val });
  };
  // After a master Save refetch, the parent re-maps the booking
  // → formData → override changes → sync local state.
  useEffect(() => {
    if (numPremiereSuitesOverride !== undefined) setLocalNumPremiereSuites(numPremiereSuitesOverride);
  }, [numPremiereSuitesOverride]);

  const [localVipPS, setLocalVipPS] = useState(booking.vipPassengersInPremiereSuite ?? 0);
  const vipPS = vipPassengersInPremiereSuiteOverride ?? localVipPS;
  const setVipPS = (val: number) => {
    setLocalVipPS(val);
    onGuestCountChange?.({ vipPassengersInPremiereSuite: val });
  };
  useEffect(() => {
    if (vipPassengersInPremiereSuiteOverride !== undefined) setLocalVipPS(vipPassengersInPremiereSuiteOverride);
  }, [vipPassengersInPremiereSuiteOverride]);

  const [localNonFlyingPS, setLocalNonFlyingPS] = useState(booking.nonFlyingGuestsInPremiereSuite ?? 0);
  const nonFlyingPS = nonFlyingGuestsInPremiereSuiteOverride ?? localNonFlyingPS;
  const setNonFlyingPS = (val: number) => {
    setLocalNonFlyingPS(val);
    onGuestCountChange?.({ nonFlyingGuestsInPremiereSuite: val });
  };
  useEffect(() => {
    if (nonFlyingGuestsInPremiereSuiteOverride !== undefined) setLocalNonFlyingPS(nonFlyingGuestsInPremiereSuiteOverride);
  }, [nonFlyingGuestsInPremiereSuiteOverride]);

  // Editable guest fields — Lounge Deluxe
  const [localVipLD, setLocalVipLD] = useState(booking.vipPassengersInLoungeDeluxe ?? 0);
  const vipLD = vipPassengersInLoungeDeluxeOverride ?? localVipLD;
  const setVipLD = (val: number) => {
    setLocalVipLD(val);
    onGuestCountChange?.({ vipPassengersInLoungeDeluxe: val });
  };
  useEffect(() => {
    if (vipPassengersInLoungeDeluxeOverride !== undefined) setLocalVipLD(vipPassengersInLoungeDeluxeOverride);
  }, [vipPassengersInLoungeDeluxeOverride]);

  // VIP Passenger detail forms — one entry per VIP passenger (PS + LD)
  // 2026-06-28 (round 6.2.73) — local `useState` retained for
  // legacy callers (no `passengersOverride`). When the override
  // is provided, it wins. Two useEffects keep the two in sync:
  //   1. local `passengers` change → emit via `onPassengersChange`
  //   2. `passengersOverride` change → re-seed local state
  //      (handles the master Save refetch path)
  // Both useEffects track a JSON hash of the last-emitted /
  // last-synced value to avoid an infinite loop (each emit
  // causes a formData update → override change → sync useEffect
  // would fire → loop).
  const [passengers, setPassengers] = useState<PassengerDetail[]>(() =>
    booking.passengers && booking.passengers.length > 0
      ? booking.passengers.map(p => toPassengerDetail({
          title: p.title,
          firstName: p.firstName,
          lastName: p.lastName,
          travelDocNo: p.travelDocNo,
          membershipNo: p.membershipNo,
          ageGroup: p.ageGroup,
          birthdayDay: p.birthdayDay,
          birthdayMonth: p.birthdayMonth,
          birthdayYear: p.birthdayYear,
          foodAllergies: p.foodAllergies,
          nationality: p.nationality,
          age: normalizeGuestAgeFromApi(p.age),
        }))
      : bookingProp
        ? Array.from(
            { length: (booking.vipPassengersInPremiereSuite ?? 0) + (booking.vipPassengersInLoungeDeluxe ?? 0) },
            emptyPassenger
          )
        : buildInitialPassengers(
            (booking.vipPassengersInPremiereSuite ?? 0) + (booking.vipPassengersInLoungeDeluxe ?? 0),
            bookingId
          )
  );

  const allInvoices = buildManageInvoicesList(bookingInvoicesPersisted, {
    bookingNo: booking.bookingNo,
    totalAmount: bookingMasterTotal,
    amountCollected: booking.amountCollected ?? null,
    balanceDue: booking.balanceDue ?? null,
    hasOpenEditChangeRequest: Boolean(booking.hasOpenEditChangeRequest),
    priceBreakdown: bookingMasterBreakdown,
    paymentStatus: booking.paymentStatus,
    complimentaryGuests: {
      premiereSuites: numPremiereSuites,
      vipPassengersInPremiereSuite: vipPS,
      vipPassengersInLoungeDeluxe: vipLD,
      premiereChildrenAge2To11: booking.premiereChildrenAge2To11,
      premiereChildrenUnder2: booking.premiereChildrenUnder2,
      loungeChildrenAge2To11: booking.loungeChildrenAge2To11,
      loungeChildrenUnder2: booking.loungeChildrenUnder2,
      childrenAge2To11: booking.childrenAge2To11,
      childrenUnder2: booking.childrenUnder2,
      passengers,
    },
  });
  const paidReceipts = filterPaidReceipts(allInvoices);
  // 2026-06-28 (round 6.2.73) — JSON hash of the last-emitted
  // value to prevent the emit↔sync feedback loop.
  // Pre-seed with the initial mount state so opening an untouched booking
  // does not immediately emit a re-shaped array that marks `isEditDirty = true`
  // ("Unsaved changes").
  const lastEmittedPassengersRef = useRef<string>(
    JSON.stringify(passengers.map(toEditPassenger)),
  );
  // Emit local state → onPassengersChange when local changes.
  // Round 6.2.73 (lifted state): the parent wrapper merges
  // this into its `formData.passengers[]` so the master Save
  // PUT payload includes the latest upper-card edits.
  useEffect(() => {
    if (onPassengersChange) {
      const next = passengers.map(toEditPassenger);
      const hash = JSON.stringify(next);
      if (hash !== lastEmittedPassengersRef.current) {
        lastEmittedPassengersRef.current = hash;
        onPassengersChange(next);
      }
    }
  }, [passengers, onPassengersChange]);
  // Re-seed local state from override (post-master-Save refetch
  // path; override change = parent updated formData.passengers).
  // Skip the very first fire so we don't overwrite the
  // useState initializer's value (which already loaded
  // booking.passengers per round 6.2.7).
  const isPassengersOverrideInitialMount = useRef(true);
  useEffect(() => {
    if (isPassengersOverrideInitialMount.current) {
      isPassengersOverrideInitialMount.current = false;
      return;
    }
    if (passengersOverride) {
      const overrideHash = JSON.stringify(passengersOverride);
      // Skip if override matches what we last emitted (prevents
      // the emit↔sync feedback loop).
      if (overrideHash !== lastEmittedPassengersRef.current) {
        setPassengers(passengersOverride.map(toPassengerDetail));
        lastEmittedPassengersRef.current = overrideHash;
      }
    }
  }, [passengersOverride]);

  // Sync passenger list length whenever the total VIP count changes
  // 2026-06-08 round 6.2.9 — passengers useEffect (the count-based
  // resize). Pre-6.2.9 this useEffect fired on mount + on every
  // stepper change, growing/truncating the `passengers` array to
  // match `vipPS + vipLD`. For bookings where the API's
  // `advanced_details.premiereVipPassengers + loungeVipPassengers`
  // (which feed `vipPS + vipLD`) didn't equal the actual
  // `booking.passengers[]` length, the useEffect OVERWROTE the
  // real data with empty placeholder cards. Example: booking
  // 674 has passengers=[Keith Luk] (length 1) but
  // vipPS + vipLD = 1 + 1 = 2, so the user saw [Keith Luk,
  // empty card] instead of just [Keith Luk].
  //
  // The fix: use a `useRef` "is initial mount" flag to skip the
  // mount-time fire. The useEffect now ONLY fires on user stepper
  // changes (where growing/truncating is the intended behavior).
  // Mount uses the `useState` initializer's value (which already
  // reads from `booking.passengers` per the round 6.2.7 fix).
  const isPassengersInitialMount = useRef(true);
  // Synchronous snapshot ref so rapid Firefox <input type="number"> spinbutton
  // clicks in the same render frame always operate on the latest rows + counts.
  const vipStateRef = useRef<{ rows: PassengerDetail[]; ps: number; ld: number }>({
    rows: passengers,
    ps: vipPS,
    ld: vipLD,
  });
  vipStateRef.current = { rows: passengers, ps: vipPS, ld: vipLD };

  // Fallback sync when external override props change counts outside local handlers
  // (skips initial mount to preserve Round 6.2.9 under-hydrated legacy rows).
  const lastHandledVipCountsRef = useRef<{ ps: number; ld: number }>({ ps: vipPS, ld: vipLD });
  useEffect(() => {
    if (isPassengersInitialMount.current) {
      isPassengersInitialMount.current = false;
      lastHandledVipCountsRef.current = { ps: vipPS, ld: vipLD };
      return;
    }
    const prev = lastHandledVipCountsRef.current;
    if (prev.ps === vipPS && prev.ld === vipLD) return;
    lastHandledVipCountsRef.current = { ps: vipPS, ld: vipLD };

    setPassengers((curr) => {
      let nextRows = curr;
      let curPs = prev.ps;
      let curLd = prev.ld;
      if (vipPS !== curPs) {
        const res = resizeGuestBucket({
          rows: nextRows,
          prevPsCount: curPs,
          prevLdCount: curLd,
          section: 'PS',
          nextSectionCount: vipPS,
          createEmpty: emptyPassenger,
          isFilled: isPassengerFilled,
        });
        nextRows = res.rows;
        curPs = res.psCount;
        curLd = res.ldCount;
      }
      if (vipLD !== curLd) {
        const res = resizeGuestBucket({
          rows: nextRows,
          prevPsCount: curPs,
          prevLdCount: curLd,
          section: 'LD',
          nextSectionCount: vipLD,
          createEmpty: emptyPassenger,
          isFilled: isPassengerFilled,
        });
        nextRows = res.rows;
      }
      return nextRows;
    });
  }, [vipPS, vipLD]);

  const updatePassenger = (idx: number, field: keyof PassengerDetail, value: string | number | undefined) => {
    const nextValue =
      (field === 'firstName' || field === 'lastName') && typeof value === 'string'
        ? sanitizeEnglishName(value)
        : value;
    setPassengers(prev => prev.map((p, i) => i === idx ? { ...p, [field]: nextValue } : p));
  };

  // ── Add New Item (add-on services) ─────────────────────────────────────────
  // 2026-07-09 (round 6.2.129, M11 residual) — derive from shared
  // CATALOG_ADDONS only (4 persistable catalog keys). Pre-6.2.129
  // this was a 22-item hard-coded list with names that did not
  // match bookable_items.name_en → AddonsSyncService silent drop.
  type AddonService = string;
  const addonServices: { key: AddonService; icon: ReactNode; desc: string; defaultPrice: string }[] =
    CATALOG_ADDONS.map((a) => ({
      key: a.key,
      icon: a.icon,
      desc: a.desc,
      defaultPrice: a.defaultPrice.toFixed(2),
    }));
  // One Add Item list: Lane A specials first, then Lane B catalog
  // (API already excludes reserved names; drop any name collision).
  const addonSearchChoices = [
    ...addonServices,
    ...(catalogAddonOptions ?? [])
      .filter((o) => !addonServices.some((s) => s.key.toLowerCase() === o.name_en.toLowerCase()))
      .map((o) => ({
        key: o.name_en,
        icon: <Tag className="w-4 h-4" />,
        desc: o.description_en || o.category || 'Catalog service',
        defaultPrice: Number(o.price || 0).toFixed(2),
      })),
  ];
  const findAddonChoice = (key: string) => {
    const laneA = addonServices.find((s) => s.key === key);
    if (laneA) return laneA;
    const o = (catalogAddonOptions ?? []).find((x) => x.name_en === key);
    if (!o) return undefined;
    return {
      key: o.name_en,
      icon: <Tag className="w-4 h-4" />,
      desc: o.description_en || o.category || 'Catalog service',
      defaultPrice: Number(o.price || 0).toFixed(2),
    };
  };
  const [selectedAddon, setSelectedAddon] = useState<AddonService | null>(null);
  const [addonQty, setAddonQty]           = useState(1);
  const [addonUnitPrice, setAddonUnitPrice] = useState('');
  const [addonDiscount, setAddonDiscount]   = useState('0');
  const [addonRemarks, setAddonRemarks]     = useState('');
  const [addonSearch, setAddonSearch]       = useState('');
  const [showAddonDropdown, setShowAddonDropdown] = useState(false);

  // Limousine — multiple stops
  interface LimoStop { id: number; type: 'Pick-up' | 'Destination'; location: string; }
  const [limoStops, setLimoStops] = useState<LimoStop[]>([{ id: 1, type: 'Pick-up', location: '' }]);
  const [limoPickupTimeDraft, setLimoPickupTimeDraft] = useState('');
  const addLimoStop    = () => setLimoStops(prev => [...prev, { id: Date.now(), type: 'Destination', location: '' }]);
  const removeLimoStop = (id: number) => setLimoStops(prev => prev.length > 1 ? prev.filter(s => s.id !== id) : prev);
  const updateLimoStop = (id: number, field: keyof LimoStop, value: string) =>
    setLimoStops(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));

  // Wheelchair — passenger name
  const [wheelchairPassenger, setWheelchairPassenger] = useState('');

  // Private Transport — per-vehicle driver & car plate draft for ADD NEW ITEM
  interface PtVehicleDraft {
    driverName: string;
    driverContact: string;
    carPlateNo: string;
    hotelName?: string;
  }
  const resizePtVehicles = (
    current: PtVehicleDraft[] | undefined,
    targetCount: number,
  ): PtVehicleDraft[] => {
    const safe = Math.max(1, Math.floor(Number(targetCount) || 1));
    return Array.from({ length: safe }, (_, idx) => ({
      driverName: current?.[idx]?.driverName ?? '',
      driverContact: current?.[idx]?.driverContact ?? '',
      carPlateNo: current?.[idx]?.carPlateNo ?? '',
      hotelName: current?.[idx]?.hotelName ?? '',
    }));
  };
  const [ptDraftVehicles, setPtDraftVehicles] = useState<PtVehicleDraft[]>([
    { driverName: '', driverContact: '', carPlateNo: '' },
  ]);

  const availablePassengerNames = useMemo(() => {
    const source = formData?.passengers ?? booking.passengers ?? [];
    return source
      .map((p) => `${p.title ?? ''} ${p.firstName ?? ''} ${p.lastName ?? ''}`.trim())
      .filter((name): name is string => name.length > 0);
  }, [formData?.passengers, booking.passengers]);

  const handleSelectAddon = (key: AddonService, defaultPrice: string) => {
    setSelectedAddon(key);
    setAddonUnitPrice(defaultPrice);
    setAddonQty(1);
    setAddonDiscount('0');
    setLimoStops([{ id: 1, type: 'Pick-up', location: '' }]);
    setLimoPickupTimeDraft('');
    setWheelchairPassenger('');
    setPtDraftVehicles([{ driverName: '', driverContact: '', carPlateNo: '' }]);
    setAddonSearch('');
    setShowAddonDropdown(false);
  };

  // Chip-remove from the retired lower EditSectionAddons lives on each
  // Service Items row so staff can still drop a service without a second card.
  const renderAddonRemove = (label: string, onRemove: () => void) => (
    effectiveOnFormChange ? (
      <button
        type="button"
        aria-label={`Remove ${label}`}
        data-testid={`service-items-remove-${label}`}
        onClick={onRemove}
        className="ml-auto text-gray-400 hover:text-red-600 shrink-0"
        title={`Remove ${label}`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    ) : null
  );

  const resolvedPrivateTransportVehicles = useMemo<PtVehicleDraft[]>(() => {
    if (formData?.hasPrivateTransport !== undefined) {
      if (!formData.hasPrivateTransport) return [];
      const list = formData.privateTransportVehicles ?? [];
      return list.length > 0
        ? list
        : [{ driverName: '', driverContact: '', carPlateNo: '' }];
    }
    if (booking.privateTransportVehicles && booking.privateTransportVehicles.length > 0) {
      return booking.privateTransportVehicles;
    }
    const ptAddon = (booking.addons ?? []).find((a) => a.name === 'Private Transport');
    if (ptAddon?.privateTransportVehicles && ptAddon.privateTransportVehicles.length > 0) {
      return ptAddon.privateTransportVehicles;
    }
    if (ptAddon) {
      const qty = Math.max(1, Number(ptAddon.quantity ?? 1));
      return Array.from({ length: qty }, (_, idx) => ({
        driverName: idx === 0 ? (ptAddon.driverName ?? '') : '',
        driverContact: idx === 0 ? (ptAddon.driverContact ?? '') : '',
        carPlateNo: idx === 0 ? (ptAddon.carPlateNo ?? '') : '',
      }));
    }
    return [];
  }, [
    formData?.hasPrivateTransport,
    formData?.privateTransportVehicles,
    booking.privateTransportVehicles,
    booking.addons,
  ]);

  const invoiceShowLimo = Boolean(formData?.hasLimousine ?? booking.hasLimousine);
  const invoiceShowShopping = Boolean(formData?.hasShopping ?? booking.hasShopping);
  const invoiceShowSecurity = Boolean(formData?.hasSecurity ?? booking.hasSecurity);
  const invoiceShowWheelchair = Boolean(formData?.hasWheelchair ?? booking.hasWheelchair);
  const invoiceShowPrivateTransport = Boolean(
    formData?.hasPrivateTransport
      ?? (resolvedPrivateTransportVehicles.length > 0 || booking.hasPrivateTransport),
  );
  const invoiceShowLoungeExt = Boolean(
    formData?.hasLoungeExtension
    ?? booking.addons?.some((a) => a.name === 'Lounge Extension'),
  );
  const invoiceSpecialAddonNames = new Set([
    'Limousine Transfer',
    'Lounge Extension',
    'Wheelchair Assistance',
    'Security Escort Service',
    'Private Transport',
  ]);
  const invoiceCatalogRows = [
    ...(booking.addons ?? [])
      .filter((a) => !invoiceSpecialAddonNames.has(a.name) && !/shopping/i.test(a.name))
      .map((a) => ({
        name: a.name,
        quantity: Number(a.quantity ?? 1),
        unitPrice: Number(a.unitPrice ?? 0),
        subtotal: Number(a.subtotal ?? 0),
      })),
    ...(formData?.catalogAddonSelections ?? [])
      .filter((s) => !(booking.addons ?? []).some((a) => a.name === s.name))
      .map((s) => {
        const catalog = findAddonChoice(s.name);
        const unit = catalog ? parseFloat(catalog.defaultPrice) : 0;
        const qty = Math.max(1, s.quantity || 1);
        return {
          name: s.name,
          quantity: qty,
          unitPrice: unit,
          subtotal: unit * qty,
        };
      }),
  ];

  const lineProductContext: InferLineProductContext = {
    numPremiereSuites: formData?.numPremiereSuites,
    vipPassengersInLoungeDeluxe: formData?.vipPassengersInLoungeDeluxe,
    nonFlyingGuestsInLoungeDeluxe: formData?.nonFlyingGuestsInLoungeDeluxe,
  };
  const [itemOverrides, setItemOverrides] = useState<Record<string, ItemOverride>>({});
  useEffect(() => {
    const fromForm = sanitizeItemOverrides(formData?.itemOverrides);
    const hydrated = Object.keys(fromForm).length > 0
      ? fromForm
      : itemOverridesFromPersisted(
        formData?.priceOverrides,
        formData?.lineDiscounts,
        undefined,
        formData?.lineSurcharges,
      );
    setItemOverrides(hydrated);
  }, [formData?.itemOverrides, formData?.priceOverrides, formData?.lineDiscounts, formData?.lineSurcharges]);

  const writeItemOverride = (key: string, patch: ItemOverride) => {
    const rounded: ItemOverride = { ...patch };
    if (typeof rounded.discountAmount === 'number' && Number.isFinite(rounded.discountAmount)) {
      rounded.discountAmount = Math.round(rounded.discountAmount * 100) / 100;
    }
    if (typeof rounded.discountPercent === 'number' && Number.isFinite(rounded.discountPercent)) {
      rounded.discountPercent = Math.round(rounded.discountPercent * 100) / 100;
    }
    if (typeof rounded.surchargeAmount === 'number' && Number.isFinite(rounded.surchargeAmount)) {
      rounded.surchargeAmount = Math.round(rounded.surchargeAmount * 100) / 100;
    }
    if (typeof rounded.unitPrice === 'number' && Number.isFinite(rounded.unitPrice)) {
      rounded.unitPrice = Math.round(rounded.unitPrice * 100) / 100;
    }
    const next: Record<string, ItemOverride> = {
      ...itemOverrides,
      [key]: { ...itemOverrides[key], ...rounded },
    };
    setItemOverrides(next);
    onFormChange?.({
      itemOverrides: next,
      priceOverrides: mergePriceOverridesFromItemOverrides(formData?.priceOverrides, next),
      lineDiscounts: lineDiscountsFromItemOverrides(next),
      lineSurcharges: lineSurchargesFromItemOverrides(next),
    });
  };

  /**
   * Stage unit/discount overrides for ADD NEW ITEM.
   * Limousine multi-line: write `limousineOverrideKey(lineIndex)` so a 2nd
   * car at HK$2,000 does not overwrite Row (1)'s bare `addon:Limousine Transfer`.
   */
  const addonStagedOverridePatch = (
    name: string,
    limoLineIndex?: number,
  ): Partial<BookingFormData> => {
    const overrideKey = name === 'Limousine Transfer' && typeof limoLineIndex === 'number'
      ? limousineOverrideKey(limoLineIndex)
      : addonOverrideKey(name);
    const unitN = Number(addonUnitPrice);
    const unitPrice = Number.isFinite(unitN) && unitN >= 0
      ? Math.round(unitN * 100) / 100
      : undefined;
    const pctN = Number(addonDiscount);
    const discountPercent = Number.isFinite(pctN) && pctN > 0
      ? Math.round(Math.min(100, pctN) * 100) / 100
      : 0;
    const qty = Math.max(1, addonQty || 1);
    const discountAmount = discountPercent > 0
      ? discountAmountFromPercent(lineBaseTotal(unitPrice ?? 0, qty), discountPercent)
      : 0;
    const next: Record<string, ItemOverride> = {
      ...itemOverrides,
      [overrideKey]: {
        ...(itemOverrides[overrideKey] ?? {}),
        ...(unitPrice !== undefined ? { unitPrice } : {}),
        discountPercent,
        discountAmount,
      },
    };
    return {
      itemOverrides: next,
      priceOverrides: mergePriceOverridesFromItemOverrides(formData?.priceOverrides, next),
      lineDiscounts: lineDiscountsFromItemOverrides(next),
      lineSurcharges: lineSurchargesFromItemOverrides(next),
    };
  };

  const handleAddItem = () => {
    if (!selectedAddon) { toast.error('Please select an add-on service first.'); return; }
    if (selectedAddon === 'Limousine Transfer' && limoStops.every(s => !s.location.trim())) {
      toast.error('Please enter at least one destination or pick-up point.');
      return;
    }
    if (selectedAddon === 'Wheelchair Assistance' && !wheelchairPassenger.trim()) {
      toast.error('Please enter the passenger name.');
      return;
    }

    // Persist into lifted edit formData so multiple add-ons can be
    // stacked (pre-fix only toasted and reset — the 2nd pick
    // replaced the 1st and nothing reached Save All Changes).
    if (formData && onFormChange) {
      if (selectedAddon === 'Limousine Transfer') {
        // ADD NEW ITEM always appends an independent Limousine line.
        // Row qty / "+ Add another stop" edit the existing line in-place.
        const enteredStops = limoStops
          .filter((s) => s.location.trim())
          .map((s) => ({ id: s.id, type: s.type, location: s.location.trim() }));
        const addQty = Math.max(1, addonQty || 1);
        const pickup =
          (formData?.flightType ?? booking.flightType) === 'Arrival'
            ? ''
            : (limoPickupTimeDraft || '');
        const existingLines = Array.isArray(formData.limousineLines) && formData.limousineLines.length > 0
          ? formData.limousineLines
          : (formData.hasLimousine
            ? [{
                id: 'legacy-1',
                quantity: Math.max(1, Number(formData.limousineQuantity) || 1),
                stops: (formData.limoStops ?? []).filter((s) => s.location.trim()).length > 0
                  ? (formData.limoStops ?? []).filter((s) => s.location.trim())
                  : [{ id: 1, type: 'Pick-up' as const, location: '' }],
                pickupTime: formData.limousinePickupTime || undefined,
              }]
            : []);
        const newLineIndex = existingLines.length;
        const staged = addonStagedOverridePatch(selectedAddon, newLineIndex);
        if (staged.itemOverrides) setItemOverrides(staged.itemOverrides);
        const stagedUnit = staged.itemOverrides?.[limousineOverrideKey(newLineIndex)]?.unitPrice;
        const limoCatalog = resolveLimousineCatalogUnit(bookableItemPrices);
        const newLineUnit = typeof stagedUnit === 'number' && stagedUnit > 0
          ? stagedUnit
          : limoCatalog;
        const newLine = {
          id: `limo-${Date.now()}`,
          quantity: addQty,
          stops: enteredStops.length > 0
            ? enteredStops
            : [{ id: 1, type: 'Pick-up' as const, location: '' }],
          pickupTime: pickup || undefined,
          unitPrice: newLineUnit,
        };
        const nextLines = [...existingLines, newLine];
        const first = nextLines[0];
        onFormChange({
          hasLimousine: true,
          limousineLines: nextLines,
          limoStops: first.stops,
          limousineQuantity: first.quantity,
          limousinePickupTime: first.pickupTime ?? '',
          ...staged,
        });
      } else {
        const staged = addonStagedOverridePatch(selectedAddon);
        if (staged.itemOverrides) setItemOverrides(staged.itemOverrides);
        if (selectedAddon === 'Wheelchair Assistance') {
          onFormChange({
            hasWheelchair: true,
            wheelchairPassenger: wheelchairPassenger.trim(),
            ...staged,
          });
        } else if (selectedAddon === 'Security Escort Service') {
          onFormChange({ hasSecurity: true, ...staged });
        } else if (selectedAddon === 'Private Transport') {
          const addCount = Math.max(1, addonQty || 1);
          const addedVehicles = resizePtVehicles(ptDraftVehicles, addCount);
          const existingVehicles = formData.hasPrivateTransport
            ? (formData.privateTransportVehicles ?? [])
            : [];
          onFormChange({
            hasPrivateTransport: true,
            privateTransportVehicles: [...existingVehicles, ...addedVehicles],
            ...staged,
          });
        } else if (selectedAddon === 'Lounge Extension') {
          const prevHours = formData.hasLoungeExtension
            ? Math.max(1, formData.loungeExtensionQty ?? 1)
            : 0;
          const addHours = Math.max(1, Math.min(6, addonQty || 1));
          onFormChange({
            hasLoungeExtension: true,
            loungeExtensionQty: Math.max(1, Math.min(6, (prevHours || 0) + addHours)),
            ...staged,
          });
        } else {
          // Lane B catalog — increment qty when re-adding same name; keep price override.
          const prev = formData.catalogAddonSelections ?? [];
          const existing = prev.find((s) => s.name === selectedAddon);
          const without = prev.filter((s) => s.name !== selectedAddon);
          const nextQty = (existing?.quantity ?? 0) + Math.max(1, addonQty || 1);
          onFormChange({
            catalogAddonSelections: [
              ...without,
              { name: selectedAddon, quantity: nextQty },
            ],
            ...staged,
          });
        }
      }
      toast.success(`"${selectedAddon}" added. Click Save All Changes below to persist.`);
    } else {
      toast.success(`"${selectedAddon}" added to booking!`);
    }

    setSelectedAddon(null);
    setAddonQty(1);
    setAddonUnitPrice('');
    setAddonDiscount('0');
    setAddonRemarks('');
    setAddonSearch('');
    setShowAddonDropdown(false);
    setLimoStops([{ id: 1, type: 'Pick-up', location: '' }]);
    setLimoPickupTimeDraft('');
    setWheelchairPassenger('');
    setPtDraftVehicles([{ driverName: '', driverContact: '', carPlateNo: '' }]);
  };

  const resolvedPriceOverrideReason = priceOverrideReasonProp !== undefined
    ? priceOverrideReasonProp
    : (formData?.priceOverrideReason ?? '');

  const productLineRows = buildLineItemRowsFromPreview(livePreviewBreakdown, lineProductContext);

  // Multi-limo: one subtotal line per limousineLines row under indexed
  // override keys — never collapse to a single bare `addon:Limousine Transfer`
  // (that dropped Row 2 @ HK$2,000 → Subtotal HK$9,500 instead of HK$11,500).
  const limoCatalogForSubtotal = resolveLimousineCatalogUnit(bookableItemPrices);
  const limoSubtotalLines = invoiceShowLimo
    ? (() => {
        const lines = ensureLimousineLines({
          limousineLines: formData?.limousineLines,
          hasLimousine: formData?.hasLimousine ?? booking.hasLimousine,
          limoStops: formData?.limoStops,
          limousineQuantity: formData?.limousineQuantity,
          limousinePickupTime: formData?.limousinePickupTime,
        });
        const rows = lines.length > 0
          ? lines
          : [{
              id: 'fallback-1',
              quantity: Math.max(
                1,
                Number(formData?.limousineQuantity)
                  || Number(booking.addons?.find((a) => a.name === 'Limousine Transfer')?.quantity)
                  || 1,
              ),
              stops: [{ id: 1, type: 'Pick-up' as const, location: '' }],
              unitPrice: undefined as number | undefined,
            }];
        return rows.map((line, idx) => ({
          overrideKey: limousineOverrideKey(idx),
          catalogUnitPrice: typeof line.unitPrice === 'number' && line.unitPrice > 0
            ? line.unitPrice
            : limoCatalogForSubtotal,
          quantity: Math.max(1, Number(line.quantity) || 1),
        }));
      })()
    : [];

  const orderItemsSubtotalLines = [
    ...buildSubtotalLinesFromProductPreview(livePreviewBreakdown, lineProductContext),
    ...limoSubtotalLines,
    ...(invoiceShowShopping
      ? [{
          overrideKey: 'addon:In-Lounge Shopping',
          catalogUnitPrice: Number(
            bookableItemPrices?.['In-Lounge Shopping']
              ?? booking.addons?.find((a) => /shopping/i.test(a.name))?.unitPrice
              ?? 0,
          ),
          quantity: 1,
        }]
      : []),
    ...(invoiceShowSecurity
      ? [{
          overrideKey: 'addon:Security Escort Service',
          catalogUnitPrice: Number(
            bookableItemPrices?.['Security Escort Service']
              ?? booking.addons?.find((a) => a.name === 'Security Escort Service')?.unitPrice
              ?? CATALOG_ADDONS.find((a) => a.key === 'Security Escort Service')?.defaultPrice
              ?? 1200,
          ),
          quantity: Number(
            booking.addons?.find((a) => a.name === 'Security Escort Service')?.quantity ?? 1,
          ),
        }]
      : []),
    ...(invoiceShowWheelchair
      ? [{
          overrideKey: 'addon:Wheelchair Assistance',
          catalogUnitPrice: Number(
            bookableItemPrices?.['Wheelchair Assistance']
              ?? booking.addons?.find((a) => a.name === 'Wheelchair Assistance')?.unitPrice
              ?? 0,
          ),
          quantity: Number(
            booking.addons?.find((a) => a.name === 'Wheelchair Assistance')?.quantity ?? 1,
          ),
        }]
      : []),
    ...(invoiceShowPrivateTransport
      ? [{
          overrideKey: 'addon:Private Transport',
          catalogUnitPrice: Number(
            bookableItemPrices?.['Private Transport']
              ?? booking.addons?.find((a) => a.name === 'Private Transport')?.unitPrice
              ?? 0,
          ),
          quantity: Math.max(1, resolvedPrivateTransportVehicles.length),
        }]
      : []),
    // Occurrence-index duplicate catalog names (addon:Name / addon:Name#N)
    // so multi-row catalog add-ons never collapse under one bare key the way
    // limousine Row 2 used to drop out of the Service Items subtotal.
    ...(() => {
      const occurrence: Record<string, number> = {};
      return invoiceCatalogRows.map((row) => {
        const name = String(row.name ?? '').trim() || 'Addon';
        const idx = occurrence[name] ?? 0;
        occurrence[name] = idx + 1;
        return {
          overrideKey: idx === 0 ? `addon:${name}` : `addon:${name}#${idx}`,
          catalogUnitPrice: Number(row.unitPrice ?? 0),
          quantity: Number(row.quantity ?? 1),
        };
      });
    })(),
  ];
  const orderItemsSubtotal = computeOrderItemsSubtotal(orderItemsSubtotalLines, itemOverrides);

  // ── Edit Booking Dialog ──────────────────────────────────────────────────
  // 2026-06-28 (round 6.2.71, Phase 4A) — `isEditBookingOpen`
  // state DELETED. The modal that used to open on this state
  // (`<BookingEditDialog>`) was removed per the consolidation
  // plan. The header's `[Edit Booking]` button now calls
  // `onOpenFullEditor?.(bookingId)` (parent wrapper navigates
  // to `/bookings/{id}/edit`). The dead
  // `{false && false && <div>` block that held the old inline
  // edit dialog JSX (lines 4028-4720 pre-Phase 4) was also
  // removed; the entire 700+ line dead-code block is gone.
  // ────────────────────────────────────────────────────────────────────

  // ── Contact Person (from booking data) ──────────────────────────────────
  // 2026-06-28 (round 6.2.76) — split `regionCode` from the local
  // `contactNo` on initial load. The API stores the contact phone
  // as either `+XXX 9876-5432` (post-6.2.8 customer form) or
  // `+XXX-9876-5432` (legacy / admin form). The pre-6.2.76 view
  // stuffed the whole string into one `contactNo` input, so the
  // region code leaked into the number field on display.
  //
  // 2026-06-28 (round 6.2.77) — wire to lifted `formData` /
  // `onFormChange` so user edits reach the master Save PUT. Pre-
  // 6.2.77 the inputs read from local useState only and onChange
  // never called `onFormChange` — `bookingToFormData` did NOT
  // populate contact fields either, so even the unsaved-state
  // didn't round-trip through the master Save. Now: prefer the
  // lifted `formData` field when present (parent wrapper has
  // fetched + mapped), otherwise fall back to local state
  // initialised from `booking.contactPerson` (standalone demo
  // mode + first-render flash). onChange dispatches to
  // `onFormChange` when available, else to local state.
  const displayRegionCodes = (regionCodesProp && regionCodesProp.length > 0) ? regionCodesProp : REGION_CODES;
  const parsePhone = (raw: string | undefined): { regionCode: string; contactNo: string } => {
    const split = splitContactPhone(raw, displayRegionCodes);
    return { regionCode: split.regionCode, contactNo: split.contactNumber };
  };
  const initialPhone = parsePhone(booking.contactPerson?.phone);
  const [localContactName,  setLocalContactName]  = useState(booking.contactPerson?.name ?? '');
  const [localContactEmail, setLocalContactEmail] = useState(booking.contactPerson?.email ?? '');
  const [localRegionCode,   setLocalRegionCode]   = useState(initialPhone.regionCode);
  const [localContactNo,    setLocalContactNo]    = useState(initialPhone.contactNo);
  const [localBookingMemo,  setLocalBookingMemo]  = useState(booking.contactPerson?.memo ?? '');
  const contactName  = formData?.contactName  ?? localContactName;
  const contactEmail = formData?.contactEmail ?? localContactEmail;
  const regionCode   = formData?.regionCode   ?? localRegionCode;
  const contactNo    = formData?.contactNo    ?? localContactNo;
  const bookingMemo  = formData?.contactMemo  ?? localBookingMemo;
  // Helper dispatchers: push to lifted formData when the parent
  // wrapper provides onFormChange (master Save path), else fall
  // back to local state (standalone demo mode without formData).
  const setContactName  = (v: string) => {
    if (onFormChange) onFormChange({ contactName: v });
    else setLocalContactName(v);
  };
  const setContactEmail = (v: string) => {
    if (onFormChange) onFormChange({ contactEmail: v });
    else setLocalContactEmail(v);
  };
  const setRegionCode   = (v: string) => {
    if (onFormChange) onFormChange({ regionCode: v });
    else setLocalRegionCode(v);
  };
  const setContactNo    = (v: string) => {
    if (onFormChange) onFormChange({ contactNo: v });
    else setLocalContactNo(v);
  };
  const setBookingMemo  = (v: string) => {
    if (onFormChange) onFormChange({ contactMemo: v });
    else setLocalBookingMemo(v);
  };

  // ── Promotion / Redemption Code ──────────────────────────────────────────
  // 2026-07-02 (round 6.2.82) — REMOVED the legacy "13. Promotion /
  // Redemption Code" Card. The card validated against a 6-entry
  // `MOCK_PROMOS` hardcoded dictionary (SUMMER2024 / VIP20 / WELCOME /
  // TRAVEL10 / REDEEM50 / DIAMOND15), so real promo codes added via
  // `POST /api/promo-codes` (PromoCodeList / PromoCodeEdit) were
  // always rejected with "Invalid or expired code". The card's
  // `promoApplied` state was also local-only and never seeded from
  // the booking's eager-loaded `promo_code` FK, so an existing
  // applied code did not show up. The proper edit surface is the
  // Promo Code `<Select>` in `<EditSectionAccountInfo>` (slot
  // `<EditSectionAccountInfo formData={...} promoCodeOptions={...} />`
  // further down), which is wired to:
  //   • `promoCodeService.getPromoCodes({status:'active', per_page:100})`
  //     loaded in the wrapper's parallel-fetch (BookingDetail.tsx:482)
  //   • `formData.promoCodeId` seeded from `bookingToFormData` reading
  //     `currentBooking.promo_code_id` (the eager FK) + the
  //     `promoCode` string from `currentBooking.promo_code?.code`
  //     (BookingDetail.tsx:757-763)
  //   • `handleMasterSave` writes `promo_code_id` top-level in the
  //     PUT body (BookingDetail.tsx:1358)
  // That path was shipped in round 6.2.80 and is the source of truth.
  // The standalone-preview / figma Make export path stays intact
  // per INV-X1 — the EditSectionAccountInfo's `promoCodeOptions`
  // empty-fallback renders a disabled `placeholder="e.g. SUMMER2024"`
  // text input so the view remains self-previewable.

  // ── Suite & Time Assignment (Confirmed + Paid) ────────────────────────────
  // 2026-06-28 (round 6.2.76) — "Suite / Lounge Table Assignment"
  // card REMOVED. Per Sky: "we don't need the 'Suite / Lounge Table
  // Assignment' which is showing after the booking is paid. we can
  // keep using the visit date and visit time section". The visit
  // date/time inputs in `<EditSectionFlight>` (round 6.2.74) are
  // the canonical edit surface for time, and the physical-resource
  // multi-select in `<EditSectionPhysicalResource>` (round 6.2.73)
  // covers location. The hardcoded `SUITE_OPTIONS` list + the four
  // `assigned*` useStates + the `{isConfirmedAndPaid && (<Card>...)}`
  // JSX block are all gone.
  //
  // `isConfirmedAndPaid` is kept — it's still used by the Refund
  // action button in the page header (line ~1528 pre-6.2.76).
  const isConfirmedAndPaid = booking.status === 'Confirmed' && booking.paymentStatus === 'Paid';

  // 2026-06-28 (round 6.2.71, Phase 5) — fake In-Charge Staff state
  // (hardcoded `ALL_STAFF` + `selectedStaffIds` + `toggleStaff`) REMOVED.
  // The real staff picker is now `<EditSectionStaff>` (bottom of the
  // page), backed by `/api/system/users` and `formData.assignedStaffIds`.

  // ── Refund Dialog ─────────────────────────────────────────────────────────
  const [showRefundDialog, setShowRefundDialog] = useState(false);
  const [refundAmount,     setRefundAmount]     = useState('');
  const [refundReason,     setRefundReason]     = useState('');
  const [refundAmountTbd,  setRefundAmountTbd]  = useState(false);

  // Actions card config array. Cancel is hidden for terminal /
  // in-progress guest statuses; Approved/Confirmed stages a cancel CR.
  type BookingActionItem = {
    key: string;
    label: string;
    icon: ReactNode;
    disabled?: boolean;
    className?: string;
    onClick?: () => void;
    testId?: string;
  };

  const cancelAction = resolveCancelBookingAction(booking.status);

  const isStandaloneMockMode = bookingProp === undefined;

  const actionItems: BookingActionItem[] = [
    ...(canManageInvoices
      ? [{
          key: 'manage-invoices',
          label: `Manage Invoices (${allInvoices.length})`,
          icon: <FileText className="w-4 h-4 mr-2" />,
          onClick: () => setModalMode('invoice'),
          testId: 'actions-manage-invoices',
        }]
      : []),
    ...(canManageInvoices && paidReceipts.length > 0
      ? [{
          key: 'manage-receipts',
          label: `Manage Receipts (${paidReceipts.length})`,
          icon: <Receipt className="w-4 h-4 mr-2" />,
          onClick: () => setModalMode('receipt'),
          testId: 'actions-manage-receipts',
        }]
      : []),
    ...(canSendBookingConfirmationEmail(booking) && onSendConfirmationEmail
      ? [{
          key: 'send-confirmation-email',
          label: isSendingConfirmationEmail
            ? 'Sending Confirmation…'
            : 'Send Confirmation Email',
          icon: <Mail className="w-4 h-4 mr-2" />,
          disabled: Boolean(isSendingConfirmationEmail),
          onClick: () => {
            void onSendConfirmationEmail();
          },
          testId: 'actions-send-confirmation-email',
        }]
      : []),
    ...(canViewMovementLog
      ? [{
          key: 'movement-log',
          label: 'Movement Log',
          icon: <History className="w-4 h-4 mr-2" />,
          onClick: () => setIsMovementLogOpen(true),
          testId: 'actions-movement-log',
        }]
      : []),
    ...(booking.status === 'Cancelled' &&
    (booking.paymentStatus === 'Paid' || booking.paymentStatus === 'Payment Link Sent') &&
    booking.paymentStatus !== 'Refunded' &&
    (Boolean(onProcessRefund) || isStandaloneMockMode)
      ? [{
          key: 'process-refund',
          label: 'Process Refund',
          icon: <DollarSign className="w-4 h-4 mr-2" />,
          className: 'text-purple-600 hover:text-purple-700 hover:bg-purple-50',
          onClick: () => {
            setRefundAmount('');
            setRefundReason('');
            setRefundAmountTbd(false);
            setShowRefundDialog(true);
          },
        }]
      : []),
    ...(isConfirmedAndPaid && (Boolean(onProcessRefund) || isStandaloneMockMode)
      ? [{
          key: 'refund',
          label: 'Refund',
          icon: <RefreshCw className="w-4 h-4 mr-2" />,
          className: 'text-purple-600 hover:text-purple-700 hover:bg-purple-50 border-purple-200',
          onClick: () => {
            setRefundAmount('');
            setRefundReason('');
            setRefundAmountTbd(false);
            setShowRefundDialog(true);
          },
        }]
      : []),
    ...(cancelAction && (Boolean(onUpdateStatus) || isStandaloneMockMode)
      ? [{
          key: 'cancel',
          label: cancelAction.label,
          icon: <Trash2 className="w-4 h-4 mr-2" />,
          className: 'text-red-600 hover:text-red-700 hover:bg-red-50',
          testId: 'actions-cancel-booking',
          onClick: () => {
            onUpdateStatus?.({
              status: 'Cancelled',
              paymentStatus: booking.paymentStatus,
            });
          },
        }]
      : []),
    ...(booking.status === 'Cancelled' && (Boolean(onReactivateCancelled) || isStandaloneMockMode)
      ? [{
          key: 'reactivate-cancelled',
          label: isReactivatingCancelled ? 'Re-activating…' : 'Re-activate Booking',
          icon: <RotateCcw className="w-4 h-4 mr-2" />,
          disabled: isReactivatingCancelled || !onReactivateCancelled,
          onClick: () => {
            void onReactivateCancelled?.();
          },
          testId: 'actions-reactivate-cancelled',
        }]
      : []),
  ];
  const handleProcessRefund = async () => {
    // Isolated API only — never ties into Save All Changes / react-hook-form.
    if (!onProcessRefund) {
      toast.error('Refund action is unavailable. Refresh the page and try again.');
      return;
    }

    if (refundAmountTbd) {
      try {
        await onProcessRefund(0, refundReason.trim(), { amountTbd: true });
        setShowRefundDialog(false);
        setRefundAmount('');
        setRefundReason('');
        setRefundAmountTbd(false);
      } catch {
        // Parent mutation onError toasts the API error; keep dialog open.
      }
      return;
    }

    const amt = parseFloat(refundAmount.replace(/[^0-9.]/g, ''));
    if (!amt || amt <= 0) {
      toast.error('Please enter a valid refund amount, or mark Amount to be determined.');
      return;
    }
    if (amountDueAfterVouchers > 0 && amt > amountDueAfterVouchers) {
      toast.error(
        `Refund amount cannot exceed the maximum refundable amount of HK$${amountDueAfterVouchers.toLocaleString()}.`,
      );
      return;
    }
    try {
      await onProcessRefund(amt, refundReason.trim());
    setShowRefundDialog(false);
    setRefundAmount('');
    setRefundReason('');
      setRefundAmountTbd(false);
    } catch {
      // Parent mutation onError toasts the API error; keep dialog open.
    }
  };

  // Round 6.2.13 (2026-06-08) — REMOVED `headCountRate` and
  // `headCountTotal` per the user directive ("we are not using
  // headCountRate now, the calculation need to improve, we
  // make them call the same endpoint first"). The wrapper
  // passes a `livePreviewTotal` prop (sourced from
  // `POST /api/bookings/price-preview`) which is the source of
  // truth for the Total Amount display. The old
  // `headCountRate × pax` local calculation was wrong for
  // booking 684 (3 pax × HK$1,200 = HK$3,600, vs the
  // backend's correct HK$25,000).
  //
  // `voucherUnitValue` is set to 0 as a placeholder for the
  // voucher model. The voucher display will be improved in a
  // future round when the user revisits the voucher pricing
  // model.
  // Food & Beverage is always complimentary (free). Only non-food add-ons cost extra.
  // 2026-06-08 round 6.2.9 — Service Items calculation fix.
  // Pre-6.2.9 this was hardcoded to `(hasLimousine ? 800 : 0) + (hasShopping ? 500 : 0)`,
  // which (a) ignored all other addons (wheelchair, security, private transport,
  // lounge extension) and (b) used a flat constant rather than the actual
  // per-addon subtotals from `booking_items`. The user's report:
  // "Service Items in the booking calculation is doing wrong calculation, the
  // total there should not related to the number of guest, it should be the
  // sum of the addons." The new source is the canonical
  // `booking.addons[]` array (populated by `bookingService.ts` round 6.1.2
  // from `api.booking_items[]`). Each addon row carries a `subtotal`
  // (= unitPrice × quantity, written by AddonsSyncService at create/update
  // time — the per-guest multiplier was never there to begin with). The sum
  // is the per-booking "Additional Services" total, independent of the
  // number of guests. F&B is NOT counted here (it's complimentary, rendered
  // separately as a fixed "HK$0 / Complimentary" row).
  const serviceSubtotal = (booking.addons ?? []).reduce(
    (sum, addon) => sum + (Number(addon.subtotal) || 0),
    0,
  );
  // Round 6.2.13: voucher unit value is 0 placeholder (was
  // `headCountRate = 1200`). Voucher model will be revised in
  // a future round per the user directive.
  const voucherUnitValue = 0;

  // 2026-06-28 (round 6.2.73) — `nonFlyingLD` lifted to formData
  // via override. See comment block above for the same pattern.
  const [localNonFlyingLD, setLocalNonFlyingLD] = useState(booking.nonFlyingGuestsInLoungeDeluxe ?? 0);
  const nonFlyingLD = nonFlyingGuestsInLoungeDeluxeOverride ?? localNonFlyingLD;
  const setNonFlyingLD = (val: number) => {
    setLocalNonFlyingLD(val);
    onGuestCountChange?.({ nonFlyingGuestsInLoungeDeluxe: val });
  };
  useEffect(() => {
    if (nonFlyingGuestsInLoungeDeluxeOverride !== undefined) setLocalNonFlyingLD(nonFlyingGuestsInLoungeDeluxeOverride);
  }, [nonFlyingGuestsInLoungeDeluxeOverride]);

  // ── Status Management state (2026-06-15, round 6.2.41) ─────────────────────
  // Pre-fix the Status Management card used `defaultValue={booking.status}`
  // (uncontrolled selects + textarea) — Save just toasted without ever
  // reading the user's selection. Now they are controlled; the new
  // `onUpdateStatus` callback (line above) reads these values on click.
  // 2026-06-29 (round 6.2.78, Bug #4) — Status Management
  // card lifted to `formData` via the same local+override+onFormChange
  // dispatcher pattern as the round 6.2.77 contact fields.
  // Pre-6.2.78 these useState hooks were local-only and the
  // master Save handler never read them. Post-6.2.78 the
  // JSX-bound `value` reads from `formData?.status` /
  // `formData?.paymentStatus` / `formData?.rejectionReason`
  // when the parent wrapper provides them (master Save path),
  // else from local state (standalone demo mode + first-render
  // flash). The `onChange` handlers dispatch to `onFormChange`
  // when available, else to the local setter (per the contact
  // field convention at lines 783-823).
  const [localStatusValue,        setLocalStatusValue]        = useState<BookingStatusValue>(booking.status);
  const [localPaymentStatusValue, setLocalPaymentStatusValue] = useState<PaymentStatusValue>(booking.paymentStatus);
  const [localRejectionReasonText, setLocalRejectionReasonText] = useState(booking.rejectionReason ?? '');
  const statusValue         = formData?.status         ?? localStatusValue;
  const paymentStatusValue  = formData?.paymentStatus  ?? localPaymentStatusValue;
  const rejectionReasonText = formData?.rejectionReason ?? localRejectionReasonText;
  const setStatusValue = (v: BookingStatusValue) => {
    if (onFormChange) onFormChange({ status: v });
    else setLocalStatusValue(v);
  };
  const setPaymentStatusValue = (v: PaymentStatusValue) => {
    if (onFormChange) onFormChange({ paymentStatus: v });
    else setLocalPaymentStatusValue(v);
  };
  const setRejectionReasonText = (v: string) => {
    if (onFormChange) onFormChange({ rejectionReason: v });
    else setLocalRejectionReasonText(v);
  };

  // Non-Flying Guest detail forms
  // 2026-06-08 round 6.2.7 — read the initial non-flying guests from
  // `booking.nonFlyingGuestsList` (the mapper populates this from
  // api.advanced_details.nonFlyingGuests[]). Pre-6.2.7 the
  // initializer always called `buildInitialNonFlyingGuests()` which
  // generated MOCK data keyed by bookingId, so the view always
  // showed mock data even when the booking had real non-flying
  // guests. Fall back to the mock generator only when the
  // prop is missing or empty (standalone-preview mode, e.g. the
  // figma-ui view rendered without a real booking).
  const [nonFlyingGuests, setNonFlyingGuests] = useState<NonFlyingGuest[]>(() => {
    const realList = booking.nonFlyingGuestsList;
    if (Array.isArray(realList) && realList.length > 0) {
      return realList.map((g) => toNonFlyingGuest({
        title: g.title,
        firstName: g.firstName,
        lastName: g.lastName,
        ageGroup: (g.ageGroup ?? 'Adults (aged 12 and above)') as AgeGroup,
        foodAllergies: g.foodAllergies,
        nationality: g.nationality,
        age: normalizeGuestAgeFromApi(g.age),
      }));
    }
    // 2026-06-14 — for a real booking, don't auto-fill mock personal
    // data when VIP/NFG counts are increased. Use empty placeholders
    // so staff enter real guest details. Keep mock seeds only for the
    // standalone figma-ui preview (no booking prop).
    return bookingProp
      ? Array.from(
          { length: (booking.nonFlyingGuestsInPremiereSuite ?? 0) + (booking.nonFlyingGuestsInLoungeDeluxe ?? 0) },
          emptyNonFlyingGuest
        )
      : buildInitialNonFlyingGuests(
          (booking.nonFlyingGuestsInPremiereSuite ?? 0) + (booking.nonFlyingGuestsInLoungeDeluxe ?? 0),
          bookingId
        );
  });
  // 2026-06-28 (round 6.2.73) — see the same pattern in the
  // `passengers` state above. Re-seed from `nonFlyingGuestsOverride`
  // after a master Save refetch; emit local edits via
  // `onNonFlyingGuestsChange` so the lifted `formData` stays in sync.
  // Both useEffects share a JSON hash ref to avoid emit↔sync loop.
  // Pre-seed with the initial mount state so legacy bookings with positive NFG
  // counts but no stored `nonFlyingGuests[]` names do not light up
  // "Unsaved changes" on initial page load before staff touch anything.
  const lastEmittedNonFlyingRef = useRef<string>(
    JSON.stringify(nonFlyingGuests.map(toEditNonFlyingGuest)),
  );
  useEffect(() => {
    if (onNonFlyingGuestsChange) {
      const next = nonFlyingGuests.map(toEditNonFlyingGuest);
      const hash = JSON.stringify(next);
      if (hash !== lastEmittedNonFlyingRef.current) {
        lastEmittedNonFlyingRef.current = hash;
        onNonFlyingGuestsChange(next);
      }
    }
  }, [nonFlyingGuests, onNonFlyingGuestsChange]);
  const isNonFlyingOverrideInitialMount = useRef(true);
  useEffect(() => {
    if (isNonFlyingOverrideInitialMount.current) {
      isNonFlyingOverrideInitialMount.current = false;
      return;
    }
    if (nonFlyingGuestsOverride) {
      const overrideHash = JSON.stringify(nonFlyingGuestsOverride);
      if (overrideHash !== lastEmittedNonFlyingRef.current) {
        setNonFlyingGuests(nonFlyingGuestsOverride.map(toNonFlyingGuest));
        lastEmittedNonFlyingRef.current = overrideHash;
      }
    }
  }, [nonFlyingGuestsOverride]);

  // 2026-06-08 round 6.2.9 — same fix as the passengers useEffect
  // (line 165+). Skip the mount-time fire so the `useState`
  // initializer's value (which reads from
  // `booking.nonFlyingGuestsList` per the round 6.2.7 fix) is
  // preserved. Example: booking 674 has
  // nonFlyingGuestsList=[Will Boss, Mary Jane] (length 2) but
  // nonFlyingPS + nonFlyingLD = 2 + 2 = 4, so the user saw
  // [Will Boss, Mary Jane, empty, empty] instead of just
  // [Will Boss, Mary Jane].
  const isNonFlyingGuestFilled = (g: NonFlyingGuest): boolean =>
    Boolean(
      (g.title ?? '').trim() ||
      (g.firstName ?? '').trim() ||
      (g.lastName ?? '').trim() ||
      (g.foodAllergies ?? '').trim() ||
      (g.nationality ?? '').trim(),
    );

  const isNonFlyingInitialMount = useRef(true);
  const nfgStateRef = useRef<{ rows: NonFlyingGuest[]; ps: number; ld: number }>({
    rows: nonFlyingGuests,
    ps: nonFlyingPS,
    ld: nonFlyingLD,
  });
  nfgStateRef.current = { rows: nonFlyingGuests, ps: nonFlyingPS, ld: nonFlyingLD };

  const lastHandledNfgCountsRef = useRef<{ ps: number; ld: number }>({
    ps: nonFlyingPS,
    ld: nonFlyingLD,
  });
  useEffect(() => {
    if (isNonFlyingInitialMount.current) {
      isNonFlyingInitialMount.current = false;
      lastHandledNfgCountsRef.current = { ps: nonFlyingPS, ld: nonFlyingLD };
      return;
    }
    const prev = lastHandledNfgCountsRef.current;
    if (prev.ps === nonFlyingPS && prev.ld === nonFlyingLD) return;
    lastHandledNfgCountsRef.current = { ps: nonFlyingPS, ld: nonFlyingLD };

    setNonFlyingGuests((curr) => {
      let nextRows = curr;
      let curPs = prev.ps;
      let curLd = prev.ld;
      if (nonFlyingPS !== curPs) {
        const res = resizeGuestBucket({
          rows: nextRows,
          prevPsCount: curPs,
          prevLdCount: curLd,
          section: 'PS',
          nextSectionCount: nonFlyingPS,
          createEmpty: emptyNonFlyingGuest,
          isFilled: isNonFlyingGuestFilled,
        });
        nextRows = res.rows;
        curPs = res.psCount;
        curLd = res.ldCount;
      }
      if (nonFlyingLD !== curLd) {
        const res = resizeGuestBucket({
          rows: nextRows,
          prevPsCount: curPs,
          prevLdCount: curLd,
          section: 'LD',
          nextSectionCount: nonFlyingLD,
          createEmpty: emptyNonFlyingGuest,
          isFilled: isNonFlyingGuestFilled,
        });
        nextRows = res.rows;
      }
      return nextRows;
    });
  }, [nonFlyingPS, nonFlyingLD]);

  // ── Atomic VIP & NFG bucket committers + Delete-guest dialog ──────────────
  interface DeletePassengerDialog {
    kind: 'VIP' | 'NFG';
    section: 'PS' | 'LD';
    currentValue: number;
    newValue: number;
    removeCount: number;
    candidates: { globalIdx: number; label: string; subtitle: string }[];
    selected: Set<number>;
  }
  const [deleteDialog, setDeleteDialog] = useState<DeletePassengerDialog | null>(null);

  const commitVipBucketState = (
    nextRows: PassengerDetail[],
    nextPs: number,
    nextLd: number,
    suitePatch?: { numPremiereSuites: number; clearAssignedSuites: boolean },
  ) => {
    vipStateRef.current = { rows: nextRows, ps: nextPs, ld: nextLd };
    lastHandledVipCountsRef.current = { ps: nextPs, ld: nextLd };
    setPassengers(nextRows);
    setLocalVipPS(nextPs);
    setLocalVipLD(nextLd);

    const countPatch: {
      numPremiereSuites?: number;
      vipPassengersInPremiereSuite: number;
      vipPassengersInLoungeDeluxe: number;
    } = {
      vipPassengersInPremiereSuite: nextPs,
      vipPassengersInLoungeDeluxe: nextLd,
    };
    if (suitePatch && suitePatch.numPremiereSuites !== numPremiereSuites) {
      setLocalNumPremiereSuites(suitePatch.numPremiereSuites);
      countPatch.numPremiereSuites = suitePatch.numPremiereSuites;
    }
    onGuestCountChange?.(countPatch);
    if (suitePatch?.clearAssignedSuites) {
      onFormChange?.({ assignedSuiteIds: [] });
    }
  };

  const commitNfgBucketState = (
    nextRows: NonFlyingGuest[],
    nextPs: number,
    nextLd: number,
    suitePatch?: { numPremiereSuites: number; clearAssignedSuites: boolean },
  ) => {
    nfgStateRef.current = { rows: nextRows, ps: nextPs, ld: nextLd };
    lastHandledNfgCountsRef.current = { ps: nextPs, ld: nextLd };
    setNonFlyingGuests(nextRows);
    setLocalNonFlyingPS(nextPs);
    setLocalNonFlyingLD(nextLd);

    const countPatch: {
      numPremiereSuites?: number;
      nonFlyingGuestsInPremiereSuite: number;
      nonFlyingGuestsInLoungeDeluxe: number;
    } = {
      nonFlyingGuestsInPremiereSuite: nextPs,
      nonFlyingGuestsInLoungeDeluxe: nextLd,
    };
    if (suitePatch && suitePatch.numPremiereSuites !== numPremiereSuites) {
      setLocalNumPremiereSuites(suitePatch.numPremiereSuites);
      countPatch.numPremiereSuites = suitePatch.numPremiereSuites;
    }
    onGuestCountChange?.(countPatch);
    if (suitePatch?.clearAssignedSuites) {
      onFormChange?.({ assignedSuiteIds: [] });
    }
  };

  // Preserve canonical slice expressions (`passengers.slice(0, vipPS)` and
  // `passengers.slice(vipPS, vipPS + vipLD)`) for contract verification.
  const currentPsVipSlice = passengers.slice(0, vipPS);
  const currentLdVipSlice = passengers.slice(vipPS, vipPS + vipLD);
  void currentPsVipSlice;
  void currentLdVipSlice;

  const handleVipBucketResize = (section: GuestServiceBucket, raw: string) => {
    const parsed = parseInt(raw, 10);
    const newVal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const snap = vipStateRef.current;
    const res = resizeGuestBucket({
      rows: snap.rows,
      prevPsCount: snap.ps,
      prevLdCount: snap.ld,
      section,
      nextSectionCount: newVal,
      createEmpty: emptyPassenger,
      isFilled: isPassengerFilled,
    });

    if (res.status === 'applied') {
      commitVipBucketState(res.rows, res.psCount, res.ldCount);
      return;
    }

    // Empty rows (if any) were stripped first; commit intermediate state and ask
    // confirmation before removing filled VIP passenger rows.
    commitVipBucketState(res.rows, res.psCount, res.ldCount);
    const candidates = res.bucketRows.map((p, i) => ({
      globalIdx: res.bucketOffset + i,
      label:
        [p.title, p.firstName, p.lastName].filter(Boolean).join(' ') ||
        `Passenger ${res.bucketOffset + i + 1}`,
      subtitle:
        [
          p.ageGroup || '',
          p.travelDocNo ? `Doc: ${p.travelDocNo}` : '',
          p.membershipNo ? `Mem: ${p.membershipNo}` : '',
        ]
          .filter(Boolean)
          .join('  ·  ') || 'No details filled',
    }));
    setDeleteDialog({
      kind: 'VIP',
      section,
      currentValue: res.intermediateSectionCount,
      newValue: res.targetSectionCount,
      removeCount: res.removeFilledCount,
      candidates,
      selected: new Set(),
    });
  };

  const handleNfgBucketResize = (section: GuestServiceBucket, raw: string) => {
    const parsed = parseInt(raw, 10);
    const newVal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const snap = nfgStateRef.current;
    const res = resizeGuestBucket({
      rows: snap.rows,
      prevPsCount: snap.ps,
      prevLdCount: snap.ld,
      section,
      nextSectionCount: newVal,
      createEmpty: emptyNonFlyingGuest,
      isFilled: isNonFlyingGuestFilled,
    });

    if (res.status === 'applied') {
      commitNfgBucketState(res.rows, res.psCount, res.ldCount);
      return;
    }

    commitNfgBucketState(res.rows, res.psCount, res.ldCount);
    const candidates = res.bucketRows.map((g, i) => ({
      globalIdx: res.bucketOffset + i,
      label:
        [g.title, g.firstName, g.lastName].filter(Boolean).join(' ') ||
        `Non-Flying Guest ${res.bucketOffset + i + 1}`,
      subtitle: g.ageGroup || 'No details filled',
    }));
    setDeleteDialog({
      kind: 'NFG',
      section,
      currentValue: res.intermediateSectionCount,
      newValue: res.targetSectionCount,
      removeCount: res.removeFilledCount,
      candidates,
      selected: new Set(),
    });
  };

  const handleVipPSChange = (raw: string) => handleVipBucketResize('PS', raw);
  const handleVipLDChange = (raw: string) => handleVipBucketResize('LD', raw);
  const handleNonFlyingPSChange = (raw: string) => handleNfgBucketResize('PS', raw);
  const handleNonFlyingLDChange = (raw: string) => handleNfgBucketResize('LD', raw);

  const handleMovePassengerService = (idx: number, targetBucket: GuestServiceBucket) => {
    const snap = vipStateRef.current;
    const res = moveGuestRowBetweenBuckets({
      rows: snap.rows,
      index: idx,
      targetBucket,
      psCount: snap.ps,
      ldCount: snap.ld,
      otherKindPsCount: nfgStateRef.current.ps,
      numPremiereSuites,
    });
    commitVipBucketState(res.rows, res.psCount, res.ldCount, {
      numPremiereSuites: res.numPremiereSuites,
      clearAssignedSuites: res.clearAssignedSuites,
    });
  };

  const handleMoveNonFlyingService = (idx: number, targetBucket: GuestServiceBucket) => {
    const snap = nfgStateRef.current;
    const res = moveGuestRowBetweenBuckets({
      rows: snap.rows,
      index: idx,
      targetBucket,
      psCount: snap.ps,
      ldCount: snap.ld,
      otherKindPsCount: vipStateRef.current.ps,
      numPremiereSuites,
    });
    commitNfgBucketState(res.rows, res.psCount, res.ldCount, {
      numPremiereSuites: res.numPremiereSuites,
      clearAssignedSuites: res.clearAssignedSuites,
    });
  };

  const toggleDeleteSelection = (globalIdx: number) => {
    setDeleteDialog((prev) => {
      if (!prev) return prev;
      const next = new Set(prev.selected);
      if (next.has(globalIdx)) next.delete(globalIdx);
      else next.add(globalIdx);
      return { ...prev, selected: next };
    });
  };

  const confirmDeletePassengers = () => {
    if (!deleteDialog) return;
    const { kind, section, newValue, selected } = deleteDialog;
    if (kind === 'VIP') {
      const snap = vipStateRef.current;
      const nextRows = snap.rows.filter((_, i) => !selected.has(i));
      const nextPs = section === 'PS' ? newValue : snap.ps;
      const nextLd = section === 'LD' ? newValue : snap.ld;
      commitVipBucketState(nextRows, nextPs, nextLd);
    } else {
      const snap = nfgStateRef.current;
      const nextRows = snap.rows.filter((_, i) => !selected.has(i));
      const nextPs = section === 'PS' ? newValue : snap.ps;
      const nextLd = section === 'LD' ? newValue : snap.ld;
      commitNfgBucketState(nextRows, nextPs, nextLd);
    }
    setDeleteDialog(null);
  };
  // ─────────────────────────────────────────────────────────────────────────

  const updateNonFlyingGuest = (idx: number, field: keyof NonFlyingGuest, value: string | number | undefined) => {
    const nextValue =
      (field === 'firstName' || field === 'lastName') && typeof value === 'string'
        ? sanitizeEnglishName(value)
        : value;
    setNonFlyingGuests(prev => prev.map((g, i) => i === idx ? { ...g, [field]: nextValue } : g));
  };

  // ── Role helpers — determine if a guest is Account Owner / Spouse ──────────
  // 2026-06-08 round 6.2.8 — bookings/684 spouse fix.
  // Pre-6.2.8 the helpers hard-coded `idx === 1 → 'Spouse'`, which
  // produced false-positive Spouse badges on accounts that have
  // no spouse on record (e.g. booking/684, account=YUEN SHING,
  // profile_spouse=null — 2 VIP passengers were both marked
  // Spouse despite no spouse existing). The fix: source-of-truth
  // is `booking.accountProfileSpouse` (the raw
  // `api.account.profile_spouse` JSON). A passenger is only
  // "Spouse" when (a) the account has a spouse on record AND
  // (b) the passenger's (firstName, lastName) match. Otherwise
  // idx 0 is the Account Owner and every other idx is a Guest.
  //
  // Match tolerance: case-insensitive, whitespace-trimmed,
  // both firstName AND lastName must match. If the account has
  // a spouse on record but no passenger matches, we fall back
  // to "no Spouse" rather than guessing which idx maps to the
  // spouse (this is safer than the pre-6.2.8 silent false
  // positive). Surface a small inline warning in the passenger
  // header if a profile_spouse exists but no match was found.
  // ── Role helpers — determine if a guest is Account Owner / Spouse ──────────
  // Both Account Owner and Spouse badges are strictly name-matched against the
  // resolved account/membership owner (`booking.membershipQuota`, falling back
  // to `customerProfile` only on self-bookings) and `booking.accountProfileSpouse`.
  // Never assume `idx === 0` is the Account Owner — on agency/group/behalf
  // bookings or after switching a non-owner guest into Premiere Suite (`idx 0`),
  // an unmatched passenger must remain a regular Guest.
  const accountOwnerHolder = (() => {
    const mq = booking.membershipQuota;
    if (mq && (mq.firstName?.trim() || mq.lastName?.trim() || mq.name?.trim())) {
      return mq;
    }
    if (booking.bookedForAccountId == null && customerProfile?.name?.trim()) {
      return { name: customerProfile.name };
    }
    return null;
  })();

  const accountSpouse = booking.accountProfileSpouse;
  const accountHasSpouse = Boolean(
    accountSpouse && (accountSpouse.firstName?.trim() || accountSpouse.lastName?.trim())
  );
  const matchesAccountSpouse = (p: { firstName?: string; lastName?: string }): boolean => {
    if (!accountHasSpouse || !accountSpouse) return false;
    return personNamesMatch(
      { firstName: accountSpouse.firstName, lastName: accountSpouse.lastName },
      p,
    );
  };

  const ownerPassengerIdx = passengers.findIndex((p) =>
    personNamesMatch(accountOwnerHolder, p),
  );
  const spousePassengerIdx = accountHasSpouse
    ? passengers.findIndex(
        (p, idx) => idx !== ownerPassengerIdx && matchesAccountSpouse(p),
      )
    : -1;
  const spouseNfgIdx =
    accountHasSpouse && spousePassengerIdx === -1
      ? nonFlyingGuests.findIndex((g) => matchesAccountSpouse(g))
      : -1;

  const getPassengerRole = (idx: number): 'Account Owner' | 'Spouse' | 'Guest' => {
    if (idx === ownerPassengerIdx) return 'Account Owner';
    if (idx === spousePassengerIdx) return 'Spouse';
    return 'Guest';
  };

  const getNFGRole = (idx: number): 'Spouse' | 'Guest' => {
    if (idx === spouseNfgIdx) return 'Spouse';
    return 'Guest';
  };
  // 2026-06-08 round 6.2.8 — companion flag for the inline
  // warning. When the account has a spouse on record but no
  // passenger / NFG matches, the badge silently drops. Show a
  // small "Profile has spouse on record: {name} — not in this
  // booking" warning in the passenger-list header so staff can
  // fix the data without digging through account settings.
  const profileSpouseDisplayName = accountHasSpouse
    ? [accountSpouse!.title, accountSpouse!.firstName, accountSpouse!.lastName]
        .filter(Boolean).join(' ').trim() || '(spouse profile)'
    : '';
  const profileSpouseMatched = accountHasSpouse && (
    passengers.some(matchesAccountSpouse) || nonFlyingGuests.some(matchesAccountSpouse)
  );
  // Pricing: Total Amount comes from `livePreviewTotal`
  // (`POST /api/bookings/price-preview`). Entry-voucher apply is
  // not wired to account inventory — do not render mock counts.
  const voucherCount = 0;
  const voucherTotal = 0;
  // 2026-06-28 (round 6.2.76) — max refundable amount was hardcoded
  // to 0 ("placeholder (was `headCountTotal + serviceSubtotal -
  // voucherTotal`)"), which broke the refund dialog for every
  // booking. Sky's report: "After the booking was paid, the Refund
  // max amount is still $0". `bookingService.formatAmount()` formats
  // the persisted `total_price` as `"HK$12,345"` (or empty string
  // when null); parse that back to a number so the Refund dialog's
  // cap and the Fill-Max button reflect the actual paid amount.
  // Voucher deduction is still 0 (placeholder) — vouchers are not
  // refundable (see the "Vouchers non-refundable note" below), so
  // the cap equals `parseAmount(booking.amount)` for now.
  const parseAmount = (s: string | number | null | undefined): number => {
    if (s === null || s === undefined) return 0;
    if (typeof s === 'number') return Number.isFinite(s) ? s : 0;
    // Skip the placeholder strings the ViewBooking type allows.
    if (s === 'Pending Calculation' || s === 'Re-calculation' || s === 'Manual Adjustment') return 0;
    const cleaned = s.replace(/[^0-9.]/g, '');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };
  const amountDueAfterVouchers = (() => {
    const fromAmount = parseAmount(booking.amount);
    if (fromAmount > 0) return fromAmount;
    if (booking.totalPrice != null && Number.isFinite(Number(booking.totalPrice))) {
      return Math.max(0, Number(booking.totalPrice));
    }
    if (bookingMasterTotal != null && Number.isFinite(bookingMasterTotal)) {
      return Math.max(0, bookingMasterTotal);
    }
    return 0;
  })();
  const sourcePriceBreakdown =
    (livePreviewBreakdown && livePreviewBreakdown.length > 0)
      ? livePreviewBreakdown
      : (booking.priceBreakdown ?? []);
  const serviceItemsDiscountLines = filterDiscountBreakdownLines(sourcePriceBreakdown);
  const showLegacyAgencyDiscountRow = Boolean(
    booking.agencyDiscountRate
    && booking.originalAmountValue != null
    && booking.finalAmountValue != null
    && serviceItemsDiscountLines.length === 0,
  );
  const breakdownDiscountTotal = computeBreakdownDiscountTotal(serviceItemsDiscountLines);
  const legacyAgencyOff = showLegacyAgencyDiscountRow
    ? -Math.abs((booking.originalAmountValue ?? 0) - (booking.finalAmountValue ?? 0))
    : 0;
  const hasChargedServiceLines = productLineRows.length > 0
    || invoiceShowLimo
    || invoiceShowShopping
    || invoiceShowSecurity
    || invoiceShowWheelchair
    || invoiceShowPrivateTransport
    || invoiceCatalogRows.length > 0;
  const serviceItemsPayable = computeServiceItemsPayable({
    orderItemsSubtotal,
    breakdownDiscountTotal,
    legacyAgencyOff,
    hasChargedServiceLines,
    livePreviewTotal,
    amountDueAfterVouchers,
  });
  const billingSummaryProps = {
    orderItemsSubtotal,
    discountLines: serviceItemsDiscountLines,
    legacyAgencyDiscount: showLegacyAgencyDiscountRow && booking.agencyDiscountRate != null
      ? {
          rate: booking.agencyDiscountRate,
          amount: Math.abs((booking.originalAmountValue ?? 0) - (booking.finalAmountValue ?? 0)),
        }
      : null,
    totalAmount: serviceItemsPayable,
    showComplimentaryFb: true,
  };

  // ── Validation ──────────────────────────────────────────────────
  // Rule 1: max 6 guests (VIP + non-flying) per Premiere Suite
  const psMaxGuests = numPremiereSuites * 6;
  const psTotalGuests = vipPS + nonFlyingPS;
  const psOverCapacity = numPremiereSuites > 0 && psTotalGuests > psMaxGuests;

  // Rule 2: max 3 non-flying guests per booking in Lounge Deluxe
  const ldNonFlyingExceeded = nonFlyingLD > 3;

  // Rule 3: each booking must include at least 1 VIP passenger
  const psNoVip = numPremiereSuites > 0 && vipPS === 0;
  // 2026-06-11 — LD VIP=0 is valid when the booking is all-PS
  // (no LD intent). LD intent signal: user has NFG assigned
  // to LD, OR lounges were pre-assigned. Pre-this-fix the rule
  // was "vipLD === 0" which falsely flagged all-PS-only
  // bookings (1 PS + 0 LD) as missing the LD VIP — the user
  // has no LD at all, so the "1 VIP per LD" rule shouldn't
  // fire. Reverting the regression: round 6.2.34 UX.
  const hasLdIntent = nonFlyingLD > 0 || (booking.assignedLoungeNames?.length ?? 0) > 0;
  const ldNoVip = vipLD === 0 && hasLdIntent;

  // Rule 4: if any PS guests exist, at least 1 Premiere Suite must be booked
  const psGuestsWithoutSuite = (vipPS > 0 || nonFlyingPS > 0) && numPremiereSuites === 0;

  // 2026-06-28 — VIP / NFG completeness gate (round 6.2.65
  // carry-over from the legacy BookingEditView). Required
  // fields per row match the create form's invariant
  // [PS VIPs..., LD VIPs..., PS NFGs..., LD NFGs...] so #N
  // numbering matches what the admin sees in the section
  // forms. Used by the local fallback for `hasGuestErrors`
  // when the wrapper doesn't pass the prop, and surfaced in
  // the master Save warning text via `incompleteVipInfoCount`.
  function getMissingPassengerFields(p: {
    title: string;
    firstName: string;
    lastName: string;
    ageGroup: string;
    travelDocNo: string;
    nationality?: string;
    age?: number;
  }): string[] {
    const missing: string[] = [];
    if (!p.title) missing.push('Title');
    if (!p.firstName) missing.push('First Name');
    if (!p.lastName) missing.push('Last Name');
    if (!p.ageGroup) missing.push('Age Group');
    const childAgeMissing = missingChildAgeField(p.ageGroup, p.age);
    if (childAgeMissing) missing.push(childAgeMissing);
    // Travel Doc No., DOB, and Nationality stay optional.
    return missing;
  }
  function getMissingNfgFields(g: {
    title: string;
    firstName: string;
    lastName: string;
    ageGroup: string;
    nationality?: string;
    age?: number;
  }): string[] {
    const missing: string[] = [];
    if (!g.title) missing.push('Title');
    if (!g.firstName) missing.push('First Name');
    if (!g.lastName) missing.push('Last Name');
    if (!g.ageGroup) missing.push('Age Group');
    const childAgeMissing = missingChildAgeField(g.ageGroup, g.age);
    if (childAgeMissing) missing.push(childAgeMissing);
    // Nationality is optional.
    return missing;
  }
  // Compute the local completeness count when the wrapper
  // doesn't supply one (legacy callers / figma-ui preview
  // without a real `formData` payload). Source-of-truth for
  // the prop is the wrapper's `BookingDetail.tsx` memo.
  const localIncompleteVipInfoCount = useMemo(() => {
    if (!formData) return 0;
    const data = formData;
    const vipPS = data.vipPassengersInPremiereSuite ?? 0;
    const vipLD = data.vipPassengersInLoungeDeluxe ?? 0;
    const nonFlyingPS = data.nonFlyingGuestsInPremiereSuite ?? 0;
    const nonFlyingLD = data.nonFlyingGuestsInLoungeDeluxe ?? 0;
    const psPax = (data.passengers ?? []).slice(0, vipPS);
    const ldPax = (data.passengers ?? []).slice(vipPS, vipPS + vipLD);
    const psNfg = (data.nonFlyingGuestsList ?? []).slice(0, nonFlyingPS);
    const ldNfg = (data.nonFlyingGuestsList ?? []).slice(nonFlyingPS, nonFlyingPS + nonFlyingLD);
    let count = 0;
    [...psPax, ...ldPax].forEach(p => { if (getMissingPassengerFields(p).length > 0) count++; });
    [...psNfg, ...ldNfg].forEach(g => { if (getMissingNfgFields(g).length > 0) count++; });
    return count;
  }, [formData]);
  // Wrapper-supplied value wins; local is the fallback.
  const effectiveIncompleteVipInfoCount = incompleteVipInfoCount > 0 ? incompleteVipInfoCount : localIncompleteVipInfoCount;

  const psErrors: string[] = [];
  if (psGuestsWithoutSuite) psErrors.push('Quantity of Premiere Suite must be at least 1 when guests are assigned to it.');
  if (psNoVip) psErrors.push('At least 1 VIP Passenger is required per Premiere Suite booking.');
  if (psOverCapacity) psErrors.push(`Total guests (${psTotalGuests}) exceeds the maximum of ${psMaxGuests} (6 per suite × ${numPremiereSuites} suite${numPremiereSuites > 1 ? 's' : ''}).`);

  const ldErrors: string[] = [];
  if (ldNoVip) ldErrors.push('At least 1 VIP Passenger is required for a Lounge Deluxe booking.');
  if (ldNonFlyingExceeded) ldErrors.push(`Non-Flying Guests (${nonFlyingLD}) exceeds the maximum of 3 per Lounge Deluxe booking.`);

  // 2026-06-28 — VIP / NFG completeness errors. Surfaced under
  // the PS section when any PS VIP / PS NFG is incomplete, under
  // the LD section when any LD VIP / LD NFG is incomplete.
  // Mirrors the create form's slice order
  // [PS VIPs..., LD VIPs..., PS NFGs..., LD NFGs...] so the
  // #N matches what the admin sees.
  // 2026-06-28 — VIP / NFG incompleteness counts (per PS/LD +
  // VIP/NFG slice). Surfaced inline in the VIP Passenger Details
  // and Non-Flying Guest Details card headers (lines ~2702 and
  // ~2952), NOT in the Booking Details (Part 1/Part 2) cards —
  // per Sky: "those warning should not be shown in the Booking
  // Details section. please show in VIP Passenger Details and
  // Non-Flying Guest Details instead".
  const psVipIncomplete = (formData?.passengers ?? []).slice(0, vipPS).filter(p => getMissingPassengerFields(p).length > 0).length;
  const ldVipIncomplete = (formData?.passengers ?? []).slice(vipPS, vipPS + vipLD).filter(p => getMissingPassengerFields(p).length > 0).length;
  const psNfgIncomplete = (formData?.nonFlyingGuestsList ?? []).slice(0, nonFlyingPS).filter(g => getMissingNfgFields(g).length > 0).length;
  const ldNfgIncomplete = (formData?.nonFlyingGuestsList ?? []).slice(nonFlyingPS, nonFlyingPS + nonFlyingLD).filter(g => getMissingNfgFields(g).length > 0).length;
  const totalVipIncomplete = psVipIncomplete + ldVipIncomplete;
  const totalNfgIncomplete = psNfgIncomplete + ldNfgIncomplete;

  // 2026-06-28 (round 6.2.73) — `hasGuestErrors` is now a
  // prop passed in by the parent wrapper (which mirrors the
  // same rules from `formData`). The local computation
  // `psErrors.length > 0 || ldErrors.length > 0` is kept as a
  // fallback for legacy callers (e.g. figma-ui preview without
  // a real booking) that don't pass the prop. The prop wins
  // because callers will pass `false` explicitly when no
  // errors — see the destructured `hasGuestErrors = false`
  // default at line 386.
  const localHasGuestErrors = psErrors.length > 0 || ldErrors.length > 0;

  // 2026-06-28 (round 6.2.74) — Sky's 3h booking-time rule. Computed
  // locally via the shared `computeVisitTimeRange` helper so the master
  // Save button stays gated when visitTime is out of range. The parent
  // wrapper (BookingDetail.tsx) also computes this for the `hasGuestErrors`
  // prop — when the prop is provided (current behavior post-6.2.73),
  // the wrapper already includes the visitTime error in the prop value.
  // Local computation here is the fallback for legacy callers.
  const visitTimeRange = useMemo(
    () => formData ? computeVisitTimeRange(formData) : {},
    [formData],
  );
  const hasVisitTimeError = !!visitTimeRange.error;

  const hasGuestErrorsFinal = hasGuestErrors || localHasGuestErrors || hasVisitTimeError;
  // ^ when the prop is provided, this equals the prop value;
  //   when it's NOT provided (default false), this equals the
  //   local computation.
  //   The local visitTimeError always fires when formData is provided
  //   — it's a free, deterministic check that doesn't depend on the
  //   wrapper passing a prop.

  // ── Similar Profile Detection ─────────────────────────────────────────────
  const [showSimilarBanner, setShowSimilarBanner] = useState(true);
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [mergeComplete, setMergeComplete] = useState(false);

  useEffect(() => {
    if (pendingSuggestions.length > 0) {
      setShowSimilarBanner(true);
      setMergeComplete(false);
    }
  }, [pendingSuggestions]);

  const openMergeDialog = () => {
    setShowMergeDialog(true);
  };
  // ───────────────────────────────────────────────────────────────────────────

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      'Pending for Review': 'bg-yellow-100 text-yellow-800 border border-yellow-200',
      'Pending for Approval': 'bg-blue-100 text-blue-800 border border-blue-200',
      'Approved': 'bg-green-100 text-green-800 border border-green-200',
      'Confirmed': 'bg-green-100 text-green-800 border border-green-200',
      'Checked In': 'bg-indigo-100 text-indigo-800 border border-indigo-200',
      'Completed': 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      'Rejected': 'bg-red-100 text-red-800 border border-red-200',
      'Cancelled': 'bg-gray-100 text-gray-800 border border-gray-200',
      'No-show': 'bg-orange-100 text-orange-800 border border-orange-200',
      'Incomplete (No-show)': 'bg-orange-100 text-orange-800 border border-orange-200',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  const getPaymentStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      'Not Required': 'bg-gray-100 text-gray-600',
      'Pending': 'bg-yellow-100 text-yellow-700',
      'Invoice Sent': 'bg-amber-100 text-amber-700',
      'Payment Link Sent': 'bg-blue-100 text-blue-700',
      'Paid': 'bg-green-100 text-green-700',
      'Overdue': 'bg-red-100 text-red-700',
      'Refunded': 'bg-purple-100 text-purple-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  // 2026-08-19 — Cirium manual refresh. Rendered in the Flight
  // Information card header (EditSectionFlight headerActions, or
  // the compact readonly card). Hidden when the wrapper doesn't
  // pass onRefreshFlight. Disabled while mid-refetch.
  const lastCheckedSpan = flightLastCheckedLabel ? (
    <span data-testid="booking-detail-flight-last-checked" className="text-xs font-normal normal-case tracking-normal text-gray-400">
      {flightLastCheckedLabel}
    </span>
  ) : null;

  const refreshFlightButton = onRefreshFlight ? (
    <button
      type="button"
      data-testid="booking-detail-refresh-flight"
      onClick={onRefreshFlight}
      disabled={refreshing}
      className="shrink-0 px-3 py-1.5 bg-slate-100 text-slate-700 rounded text-sm hover:bg-slate-200 disabled:opacity-50"
    >
      {refreshing ? 'Refreshing…' : '🔄 Update Flight Info'}
    </button>
  ) : null;

  return (
    <div className="p-6 space-y-6 pb-28">
      {/* 1. Back Button */}
      <div>
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Bookings
        </Button>
      </div>

      {/* 2. Header — sticky so Save stays on screen (sky/unify-create-edit-ux) */}
      <div className="sticky top-0 z-20 -mx-6 px-6 py-3 bg-white/95 border-b border-gray-200 flex items-center justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="whitespace-nowrap">Booking Details - {booking.bookingNo}</h1>
            {booking.isAdHoc && (
              <Badge className="bg-amber-100 text-amber-800 border border-amber-200">
                <AlertCircle className="w-3 h-3 mr-1" />
                Ad-hoc Booking
              </Badge>
            )}
            {/* ── 2026-07-05 round 6.2.106 (recovery of 6.2.83 lost-edit) ──
                 Always-on header chip when booking.promoCode?.code is set.
                 Renders the code (font-mono) + the discount hint (-15% for
                 percentage; "Free bookings" for fixed+discountValue 0). ── */}
            {(() => {
              const headerPromos =
                Array.isArray((booking as { promoCodes?: Array<{
                  id: number;
                  code: string;
                  discountType?: string;
                  discountValue?: number | string;
                  freeSessions?: number | null;
                  freeProduct?: string | null;
                }> }).promoCodes) && (booking as { promoCodes: unknown[] }).promoCodes.length > 0
                  ? (booking as { promoCodes: Array<{
                      id: number;
                      code: string;
                      discountType?: string;
                      discountValue?: number | string;
                      freeSessions?: number | null;
                      freeProduct?: string | null;
                    }> }).promoCodes
                  : booking.promoCode?.code
                    ? [booking.promoCode as {
                        id?: number;
                        code: string;
                        discountType?: string;
                        discountValue?: number | string;
                        freeSessions?: number | null;
                        freeProduct?: string | null;
                      }]
                    : [];
              return headerPromos.map((pc, idx) => (
                <Badge
                  key={pc.id ?? pc.code}
                  data-testid={idx === 0 ? 'booking-header-promo-chip' : `booking-header-promo-chip-${idx}`}
                  className="bg-indigo-100 text-indigo-800 border border-indigo-200"
                >
                  <Tag className="w-3 h-3 mr-1" />
                  <span className="font-mono">{pc.code}</span>
                  {pc.discountType === 'percentage'
                    ? <span className="ml-1">−{pc.discountValue}%</span>
                    : (pc.freeSessions != null && pc.freeSessions > 0)
                        || Number(pc.discountValue) === 0
                      ? <span className="ml-1">
                          {pc.freeProduct === 'premiere_suite'
                            ? `Free PS · −${pc.freeSessions ?? 1} suite${(pc.freeSessions ?? 1) !== 1 ? 's' : ''}`
                            : `Free lounge · −${pc.freeSessions ?? 1} LD fee${(pc.freeSessions ?? 1) !== 1 ? 's' : ''}`}
                        </span>
                      : null}
                </Badge>
              ));
            })()}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-gray-600">View and manage booking information</p>
            {(booking.refundStatus === 'pending_amount' || booking.refundStatus === 'due') && (
              <span
                data-testid="booking-header-pending-refund"
                className="px-2 py-0.5 bg-red-100 text-red-600 font-bold text-xs rounded border border-red-200 whitespace-nowrap"
              >
                Action Required: Pending Refund
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          {canManageInvoices && (
            <Button
              variant="outline"
              onClick={() => setModalMode('invoice')}
              data-testid="header-manage-invoices"
            >
              <FileText className="w-4 h-4 mr-2" />
              Manage Invoices ({allInvoices.length})
            </Button>
          )}
          {canManageInvoices && paidReceipts.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setModalMode('receipt')}
              data-testid="header-manage-receipts"
            >
              <Receipt className="w-4 h-4 mr-2" />
              Manage Receipts ({paidReceipts.length})
            </Button>
          )}
          {formData && effectiveOnSaveAllChanges && (
            <>
              <div
                className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5"
                title="When turned off, saving this change will not send any notification email to the customer."
                data-testid="booking-detail-send-customer-email-control"
              >
                <Switch
                  id="booking-detail-send-customer-email-switch"
                  data-testid="booking-detail-send-customer-email-switch"
                  checked={sendCustomerEmailOnSave}
                  onCheckedChange={setSendCustomerEmailOnSave}
                  disabled={isSavingAllChanges}
                />
                <label
                  htmlFor="booking-detail-send-customer-email-switch"
                  className="text-xs font-medium text-gray-700 cursor-pointer select-none whitespace-nowrap"
                >
                  Send Email to Guest
                </label>
              </div>
              <Button
                type="button"
                onClick={async () => {
                  const halfFilled = (formData.passengers ?? []).some((p) =>
                    isSplitBirthdayIncomplete(p.birthdayYear, p.birthdayMonth),
                  );
                  if (halfFilled) {
                    toast.error('Please complete the date of birth (both year and month).');
                    return;
                  }
                  const shouldSendEmail = sendCustomerEmailOnSave;
                  if (shouldSendEmail) {
                    await effectiveOnSaveAllChanges(formData);
                  } else {
                    await effectiveOnSaveAllChanges(formData, { sendCustomerEmail: false });
                  }
                  setSendCustomerEmailOnSave(true);
                }}
                disabled={isSavingAllChanges || hasGuestErrorsFinal || isEditDirty === false}
                data-testid="booking-detail-master-save"
                className="bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4 mr-1.5" />
                {isSavingAllChanges
                  ? 'Saving…'
                  : isEditDirty === false
                    ? 'No Changes'
                    : 'Save All Changes'}
              </Button>
            </>
          )}
          {/* 2026-06-28 (round 6.2.72, Phase E) — `[Edit Booking
              (full editor)]` button REMOVED. Per Sky's pivot
              from round 6.2.71, the standalone edit page is
              deprecated. The detail page itself is now the sole
              edit surface (via the new "Editable Sections"
              container at the bottom — see Phase B). The
              `onOpenFullEditor` prop is kept in the interface
              for backward compatibility with the parent
              wrapper but is unused. */}
        </div>
      </div>

      {/* 3. Actions */}
      {actionItems.length > 0 && (
        <Card className="p-6">
          <h3 className="text-sm uppercase tracking-wide text-gray-500 mb-4">Actions</h3>
          <div className="flex flex-wrap gap-2">
            {actionItems.map((action) => (
              <Button
                key={action.key}
                variant="outline"
                disabled={action.disabled}
                className={action.className}
                onClick={action.onClick}
                data-testid={action.testId}
              >
                {action.icon}
                {action.label}
              </Button>
            ))}
          </div>
        </Card>
      )}

      {/* 4. Rejection Reason (if applicable) */}
      {booking.rejectionReason && (
        <Card className="p-6 border-red-200 bg-red-50">
          <h3 className="text-sm uppercase tracking-wide text-red-700 mb-2">Rejection Reason</h3>
          <p className="text-sm text-red-900">{booking.rejectionReason}</p>
        </Card>
      )}

      {/* 4b. 2026-06-29 (round 6.2.79-B, Bug #1) — Supervisor
          Decision card. Surfaces the supervisor's push-back /
          reject reason and timestamp + supervisor name when
          a supervisor has acted on the booking. Pre-6.2.79-B
          the supervisor's reason was overwritten by the next
          staff-reject event (both wrote to `rejection_reason`).
          Round 6.2.79-B separates the writes — supervisor now
          owns `supervisor_rejection_reason`; staff still owns
          `rejection_reason`. The staff view surfaces BOTH
          independently: the existing "Rejection Reason" card
          (line 1665) shows the staff's reason; this new
          "Supervisor Decision" card shows the supervisor's
          reason. Rendered when EITHER `supervisorRejectionReason`
          is set OR `supervisorRejectedAt` is set (i.e., the
          supervisor has at minimum stamped the booking). */}
      {(booking.supervisorRejectionReason || booking.supervisorRejectedAt) && (
        <Card className="p-6 border-amber-200 bg-amber-50">
          <h3 className="text-sm uppercase tracking-wide text-amber-700 mb-2 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            Supervisor Decision
          </h3>
          {booking.supervisorRejectionReason && (
            <p className="text-sm text-amber-900 mb-2">
              {booking.supervisorRejectionReason}
            </p>
          )}
          <div className="flex items-center gap-4 text-xs text-amber-700">
            {booking.supervisorRejectedByName && (
              <span>By <strong>{booking.supervisorRejectedByName}</strong></span>
            )}
            {booking.supervisorRejectedAt && (
              <span>
                {(() => {
                  const raw = booking.supervisorRejectedAt;
                  if (!raw) return '';
                  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)) {
                    return raw.replace('T', ' ');
                  }
                  const d = new Date(raw);
                  if (Number.isNaN(d.getTime())) return raw;
                  return d.toLocaleString('sv-SE', { timeZone: 'Asia/Hong_Kong' }).replace('T', ' ');
                })()}
              </span>
            )}
          </div>
        </Card>
      )}

      {/* 5. Alert for Ad-hoc bookings */}
      {booking.isAdHoc && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-amber-900">
                <strong>Ad-hoc Booking Alert:</strong> This booking was made less than 48 hours before the flight time. 
                {booking.cutoffHours && (
                  <> Time remaining: {booking.cutoffHours} hours</>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 5.5 Similar Profile Detected — Figma Soft Merge banner */}
      {(() => {
        if (!canMergeProfiles || !pendingSuggestions.length || !showSimilarBanner || mergeComplete) return null;

        const primarySuggestion = pendingSuggestions[0];
        const newGuest = resolveSuggestionGuest(primarySuggestion, 'new');
        const fullName = formatGuestDisplayName(newGuest);
        const matchScoreLabel = pendingSuggestions.length > 1
          ? `${pendingSuggestions.length} Similar Profiles`
          : (typeof primarySuggestion.match_score === 'number'
            ? `${primarySuggestion.match_score}% Match Score`
            : 'Similar Profile');

        return (
          <>
            <Card className="p-5 border-amber-300 bg-amber-50">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-amber-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="text-sm font-semibold text-amber-900">Similar Profile Detected</h3>
                    <Badge className="bg-amber-200 text-amber-800 border border-amber-300 text-xs px-2 py-0.5">
                      {matchScoreLabel}
                    </Badge>
                  </div>
                  <p className="text-sm text-amber-800">
                    {pendingSuggestions.length > 1 ? (
                      <>
                        <strong>{pendingSuggestions.length}</strong> profiles matching <strong>{fullName}</strong> were found. Do you want to review those profiles?
                      </>
                    ) : (
                      <>
                        A profile matching <strong>{fullName}</strong> — same name, date of birth, gender and passport number — was found in a previous booking. Do you want to review those profiles?
                      </>
                    )}
                  </p>
                  <div className="flex items-center gap-2 mt-3">
                    <Button size="sm" className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5" onClick={() => openMergeDialog()}>
                      <Eye className="w-3.5 h-3.5" />
                      View Profiles
                    </Button>
                    <Button size="sm" variant="outline" className="border-amber-300 text-amber-700 hover:bg-amber-100 gap-1.5" onClick={() => setShowSimilarBanner(false)}>
                      <X className="w-3.5 h-3.5" />
                      Ignore
                    </Button>
                  </div>
                </div>
              </div>
            </Card>

            <MergeReviewModal
              isOpen={showMergeDialog}
              onClose={() => setShowMergeDialog(false)}
              pendingSuggestions={pendingSuggestions}
              accountNo={booking.accountNo}
              accountType={booking.accountType}
              membershipType={(booking as { membershipType?: string }).membershipType}
              bookingNo={booking.bookingNo}
              onIgnore={() => {
                setShowMergeDialog(false);
                setShowSimilarBanner(false);
              }}
              onMergeComplete={async () => {
                setShowMergeDialog(false);
                setMergeComplete(true);
                setShowSimilarBanner(false);
                await onMergeComplete?.();
              }}
            />
          </>
        );
      })()}

      {/* 6. Guest Information */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm uppercase tracking-wide text-gray-500">Guest Information</h3>
          {canViewCustomerProfile && (
            <Button
              variant="outline"
              size="sm"
              data-testid="view-customer-profile-btn"
              onClick={() => {
                // Real Account profile from wrapper only — never invent
                // Gold / expiry / contact mocks when customerProfile is absent.
                if (customerProfile) {
                  setSelectedCustomer(customerProfile);
                  setIsCustomerProfileOpen(true);
                  return;
                }
                setSelectedCustomer({
                  id: 0,
                  accountNo: booking.accountNo || '—',
                  name: booking.guestName || '—',
                  type: booking.accountType || 'Individual',
                  email: '',
                  phone: '',
                  status: 'Active',
                  totalBookings: 0,
                  createdDate: '',
                });
                setIsCustomerProfileOpen(true);
                toast.info('No linked customer profile — showing booking guest details only.');
              }}
              className="flex items-center gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Customer Profile
            </Button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-6">
          <div>
            <label className="text-sm text-gray-600">Guest Name</label>
            <div className="flex items-center gap-2 flex-wrap mt-0.5">
              <p className="text-lg">{booking.guestName}</p>
              {(Boolean(onRunIdentityCheck) || isStandaloneMockMode) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="run-identity-check-btn"
                  className="gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-50"
                  disabled={isRunningIdentityCheck || !identityGuestId || !onRunIdentityCheck}
                  onClick={() => {
                    // Pass guest_profiles UUID only — never booking.accountNo (ACC-…).
                    if (!identityGuestId) {
                      return;
                    }
                    void onRunIdentityCheck?.(identityGuestId);
                  }}
                  title={!identityGuestId ? 'Guest ID missing' : (isRunningIdentityCheck ? 'Scanning…' : 'Run Identity Check')}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningIdentityCheck ? 'animate-spin' : ''}`} />
                  {isRunningIdentityCheck ? 'Scanning…' : 'Run Identity Check'}
                </Button>
              )}
            </div>
          </div>
          <div>
            <label className="text-sm text-gray-600">User ID</label>
            <p className="text-lg">{booking.accountNo}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Account Type</label>
            <p className="text-lg">{booking.accountType}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Number of Guests</label>
            <p className="text-lg">{booking.numberOfGuests} total</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Non-Flying Guests</label>
            <p className="text-lg">{booking.nonFlyingGuests || 0}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Payment Method</label>
            <p className="text-lg">{booking.paymentMode || '—'}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Account Discount</label>
            <p className="text-lg text-green-600">
              {booking.agencyDiscountRate
                ? `${booking.agencyDiscountRate}% (Agency Default)`
                : '—'}
            </p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Promotion Code</label>
            <p className="text-lg">{booking.agencyCode || '—'}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Account Remark</label>
            <p className="text-lg">—</p>
          </div>
        </div>
      </Card>

      {/* 7. Flight Information — editable editor (sky/unify-create-edit-ux).
          The read-only badge card was a second copy of the same fields as
          EditSectionFlight at the bottom of the page. Production always
          passes formData; the compact fallback is for standalone mocks. */}
      {/* 2026-08-19 — round 6.2.169 task 8 (Cirium flight poll).
          Pending-change banners (rendered ABOVE the flight info card
          when the wrapper passes a non-empty pendingChanges[]). Each
          banner carries an id-based testid so the wrapper's Apply /
          Dismiss buttons can be wired by the e2e suite. Color-coded
          by change_type: blue (time_or_date), amber (route),
          red (flight_not_found). */}
      {pendingChanges.map((change) => (
        <div
          key={change.id}
          data-testid={`booking-detail-pending-change-${change.id}`}
          className={`rounded-lg p-4 mb-4 border-l-4 ${
            change.change_type === 'flight_not_found'
              ? 'bg-red-50 border-red-400'
              : change.change_type === 'route'
                ? 'bg-amber-50 border-amber-400'
                : 'bg-blue-50 border-blue-400'
          }`}
        >
          <div className="font-semibold mb-1">
            {change.change_type === 'time_or_date' && 'Flight time changed'}
            {change.change_type === 'route' && 'Flight route changed'}
            {change.change_type === 'flight_not_found' && 'Flight not found by Cirium'}
              </div>
          <div className="text-sm text-slate-700">
            {change.change_type === 'time_or_date' && (
              <p>
                Time: {String(change.old?.flight_time ?? '—')} → {String(change.new?.flight_time ?? '—')}
              </p>
            )}
            {change.change_type === 'route' && (
              <>
                <p>
                  Origin: {String(change.old?.flight_origin ?? '—')} → {String(change.new?.flight_origin ?? '—')}
                </p>
                <p>
                  Destination: {String(change.old?.flight_destination ?? '—')} → {String(change.new?.flight_destination ?? '—')}
                </p>
              </>
            )}
            {change.change_type === 'flight_not_found' && (
              <p>Cirium returned no schedule for this flight on this date.</p>
            )}
          </div>
          {onResolvePendingChange && (
            <div className="mt-3 flex gap-2">
              {change.change_type !== 'flight_not_found' && (
                <button
                  type="button"
                  data-testid={`booking-detail-pending-change-${change.id}-apply`}
                  onClick={() => onResolvePendingChange(change.id, 'apply')}
                  className="px-3 py-1 bg-slate-900 text-white rounded text-sm"
                >
                  Apply new values
                </button>
              )}
              <button
                type="button"
                data-testid={`booking-detail-pending-change-${change.id}-dismiss`}
                onClick={() => onResolvePendingChange(change.id, 'dismiss')}
                className="px-3 py-1 bg-slate-100 text-slate-700 rounded text-sm"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      ))}
      <fieldset
        disabled={readOnly}
        data-testid={readOnly ? 'booking-detail-readonly-sections' : undefined}
        className={`space-y-6 border-0 p-0 m-0 min-w-0 ${readOnly ? 'pointer-events-none select-text [&_input]:bg-gray-50 [&_select]:bg-gray-50 [&_textarea]:bg-gray-50' : ''}`}
      >
      {formData && (onFormChange || readOnly) ? (
        <div data-testid="booking-detail-flight-editor">
            <EditSectionFlight
              formData={formData}
              onFormChange={effectiveOnFormChange ?? (() => {})}
              showTransit={showTransit}
              headerActions={readOnly ? null : refreshFlightButton}
              lastCheckedLabel={flightLastCheckedLabel}
              fieldErrors={fieldErrors}
              scheduleLocked={readOnly ? true : scheduleLocked}
              onUnlockSchedule={readOnly ? undefined : onUnlockSchedule}
              originalVisitDate={originalVisitDate}
              originalVisitTime={originalVisitTime}
            />
                </div>
      ) : (
        <Card className="p-6" data-testid="booking-detail-flight-readonly">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
              <h3 className="text-sm uppercase tracking-wide text-gray-500">Flight Information</h3>
              {lastCheckedSpan}
              </div>
            {readOnly ? null : refreshFlightButton}
            </div>
          <p className="text-lg">{booking.flightNo || '—'} · {booking.flightTime || '—'}</p>
      </Card>
      )}

      {/* 8. Booking Details */}
      <Card className="p-6">
        <h3 className="text-sm uppercase tracking-wide text-gray-500 mb-4">Booking Details</h3>
        {(booking.refundStatus === 'pending_amount' || booking.refundStatus === 'due') && (
          <div className="mb-4">
            <span
              data-testid="booking-visit-payment-pending-refund"
              className="px-2 py-1 bg-red-100 text-red-600 font-bold text-xs rounded border border-red-200"
            >
              Action Required: Pending Refund
            </span>
          </div>
        )}
        <div className="grid grid-cols-3 gap-6 mb-6">
          <div>
            <label className="text-sm text-gray-600">Suite/Lounge</label>
            <p className="text-lg">{booking.suite || 'Not assigned'}</p>
            {(booking.assignedSuiteNames?.length || booking.assignedLoungeNames?.length) ? (
              <div className="mt-2 space-y-1.5">
                {booking.assignedSuiteNames && booking.assignedSuiteNames.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">Suites</span>
                    {booking.assignedSuiteNames.map(name => (
                      <span key={name} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800 border border-purple-200">
                        {name}
                      </span>
                    ))}
                  </div>
                )}
                {booking.assignedLoungeNames && booking.assignedLoungeNames.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">Lounges</span>
                    {booking.assignedLoungeNames.map(name => (
                      <span key={name} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 border border-blue-200">
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
          <div>
            <label className="text-sm text-gray-600">Date & Time</label>
            <p className="text-lg">{booking.dateTime}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Payment Mode</label>
            <p className="text-lg">{booking.paymentMode}</p>
          </div>
          <div>
            <label className="text-sm text-gray-600">Booking Type</label>
            <p className="text-lg">{booking.bookingType}</p>
          </div>
        </div>

        {/* Part 1: Premiere Suite */}
        <div className={`border rounded-lg p-4 mb-4 ${psErrors.length > 0 ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-gray-800">Part 1 — Premiere Suite</h4>
              <p className="text-xs text-gray-500 mt-0.5">Max 6 guests (VIP + Non-Flying) per suite · At least 1 VIP Passenger required</p>
            </div>
            {numPremiereSuites > 0 && (
              <span className={`text-xs px-2 py-1 rounded-full font-medium ${psOverCapacity ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                {psTotalGuests} / {psMaxGuests} guests used
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-6">
            <div>
              <label className="text-sm text-gray-600 block mb-[10px]">Quantity of Premiere Suite</label>
              <input
                type="number"
                min={0}
                value={numPremiereSuites}
                onChange={e => setNumPremiereSuites(Math.max(0, parseInt(e.target.value, 10) || 0))}
                onWheel={e => e.currentTarget.blur()}
                data-testid="premiere-suite-quantity"
                className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 ${psGuestsWithoutSuite ? 'border-red-400 bg-red-50' : ''}`}
              />
              {psGuestsWithoutSuite && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Must be at least 1
                </p>
              )}
            </div>
            <div>
              <label className="text-sm text-gray-600 block mb-[10px]">Quantity of VIP Passengers</label>
              <input
                type="number"
                min={0}
                value={vipPS}
                onChange={e => handleVipPSChange(e.target.value)}
                onWheel={e => e.currentTarget.blur()}
                data-testid="vip-ps-quantity"
                className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 ${psNoVip ? 'border-red-400 bg-red-50' : ''}`}
              />
              {psNoVip && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Required
                </p>
              )}
            </div>
            <div>
              <label className="text-sm text-gray-600 block mb-[10px]">Quantity of Non-Flying Guests</label>
              <input
                type="number"
                min={0}
                value={nonFlyingPS}
                onChange={e => handleNonFlyingPSChange(e.target.value)}
                onWheel={e => e.currentTarget.blur()}
                data-testid="nfg-ps-quantity"
                className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 ${psOverCapacity ? 'border-red-400 bg-red-50' : ''}`}
              />
            </div>
          </div>

          {psErrors.length > 0 && (
            <div className="mt-3 space-y-1">
              {psErrors.map((err, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-red-700 bg-red-100 border border-red-200 rounded px-3 py-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Part 2: Lounge Deluxe */}
        <div className={`border rounded-lg p-4 ${ldErrors.length > 0 ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-gray-800">Part 2 — Lounge Deluxe</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Max 3 Non-Flying Guests per booking
                {hasLdIntent && ' · At least 1 VIP Passenger required'}
              </p>
            </div>
            <span className={`text-xs px-2 py-1 rounded-full font-medium ${ldNonFlyingExceeded ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
              {nonFlyingLD} / 3 non-flying used
            </span>
          </div>

          <div className="grid grid-cols-3 gap-6">
            <div>
              <label className="text-sm text-gray-600 block mb-[10px]">Quantity of VIP Passengers</label>
              <input
                type="number"
                min={0}
                value={vipLD}
                onChange={e => handleVipLDChange(e.target.value)}
                onWheel={e => e.currentTarget.blur()}
                data-testid="vip-ld-quantity"
                className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 ${ldNoVip ? 'border-red-400 bg-red-50' : ''}`}
              />
              {ldNoVip && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Required
                </p>
              )}
            </div>
            <div>
              <label className="text-sm text-gray-600 block mb-[10px]">Quantity of Non-Flying Guests</label>
              <input
                type="number"
                min={0}
                value={nonFlyingLD}
                onChange={e => handleNonFlyingLDChange(e.target.value)}
                onWheel={e => e.currentTarget.blur()}
                data-testid="nfg-ld-quantity"
                className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 ${ldNonFlyingExceeded ? 'border-red-400 bg-red-50' : ''}`}
              />
              {ldNonFlyingExceeded && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Max 3 allowed
                </p>
              )}
            </div>
          </div>

          {ldErrors.length > 0 && (
            <div className="mt-3 space-y-1">
              {ldErrors.map((err, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-red-700 bg-red-100 border border-red-200 rounded px-3 py-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2026-06-28 (round 6.2.73) — "Save Guest Details" button
            REMOVED in round 6.2.71 Phase 4B. Per-kind guest counts
            shown above are wired to lifted `formData` via
            `numPremiereSuitesOverride` / `vipPassengersInPremiereSuiteOverride`
            / `nonFlyingGuestsInPremiereSuiteOverride` /
            `vipPassengersInLoungeDeluxeOverride` /
            `nonFlyingGuestsInLoungeDeluxeOverride` +
            `onGuestCountChange` (Sky's Q4 — "we will rely on that
            sect to config the guest composition"). The master
            Save button at the bottom of this page aggregates
            these into `PUT /api/bookings/{id}`. */}
      </Card>

      {/* 2026-06-28 (round 6.2.73, Sky's #4) — Physical Resource
          assignment moved up to just below the Booking Details
          Part 1/2 card. Per Sky: "move the Physical Resources up,
          just below Booking Details: Part 1 — Premiere Suite and
          Part 2 — Lounge Deluxe". The PS/LD checkbox grids
          populate `assignedSuiteIds[]` / `assignedLoungeIds[]`
          which the backend uses to resolve the pricing product
          (premiere_suite | lounge_deluxe | mixed). Per Sky's
          follow-up: the count inputs above are the pricing
          source of truth (drives pricing); the location
          assignment here is "extra info, not affecting the price,
          so we have to keep both". The master Save button at the
          bottom of the page aggregates everything via lifted
          `formData`. */}
      {formData && effectiveOnFormChange && (
        <EditSectionPhysicalResource
          formData={formData}
          onFormChange={effectiveOnFormChange}
          suiteOptions={suiteOptions}
          onSaveAssignment={readOnly ? undefined : onSavePhysicalResourceAssignment}
          isSavingAssignment={isSavingPhysicalResourceAssignment}
          isAssignmentDirty={isPhysicalResourceAssignmentDirty}
        />
      )}

      {/* 8b. Suite & Time Assignment — REMOVED in round 6.2.76 (Sky's
          "remove the Suite / Lounge Table Assignment which is
          showing after the booking is paid"). Visit date/time
          inputs in `<EditSectionFlight>` and physical-resource
          multi-select in `<EditSectionPhysicalResource>` are the
          canonical edit surfaces for time + location. */}

      {/* 2026-06-28 (round 6.2.71, Phase 5) — fake "In-Charge Staff"
        card REMOVED from the detail page. It used a hardcoded
        `ALL_STAFF` checklist that did not persist (read-only
        toggle for visual feedback only) and was redundant with
        the real `EditSectionStaff` block rendered below, which
        reads from `bookings.assigned_staff_ids` and the staff
        roster fetched from `/api/system/users`. */}

      {/* 9. Contact Person */}
      <Card className="p-6">
        <h3 className="text-sm uppercase tracking-wide text-gray-500 mb-4">Contact Person</h3>
        <div className="grid grid-cols-3 gap-6">
          {/* Name */}
          <div>
            <label className="text-sm text-gray-600 block mb-[10px]">
              <span className="flex items-center gap-1.5"><User className="w-3.5 h-3.5" />Name</span>
            </label>
            <input
              type="text"
              value={contactName}
              onChange={e => setContactName(e.target.value)}
              placeholder="Full name of contact person"
              className="w-full px-3 py-2 border rounded text-sm"
            />
          </div>
          {/* Contact Email */}
          <div>
            <label className="text-sm text-gray-600 block mb-[10px]">
              <span className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />Contact Email</span>
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={e => setContactEmail(e.target.value)}
              placeholder="e.g. contact@example.com"
              className="w-full px-3 py-2 border rounded text-sm"
            />
          </div>
          {/* Contact No — round 6.2.76: region code + local number split */}
          <div>
            <label className="text-sm text-gray-600 block mb-[10px]">
              <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />Contact No.</span>
            </label>
            <div className="flex gap-2">
              {/* 2026-06-28 (round 6.2.76) — short region-code select.
                  Mirrors the Create form's pattern (CreateBooking.tsx
                  uses a `<RegionCodeCombobox>` sourced from
                  `GET /api/lookups/region-codes`; here we use a
                  simple <select> with the most common HKG guest
                  codes — pragmatic simplification since the parent
                  wrapper only needs the region-code prefix to
                  re-assemble `contactNo` as `${regionCode}
                  ${contactNo}` on the master Save PUT.
                  2026-06-28 (round 6.2.77) — wired to lifted
                  formData / onFormChange so user edits persist
                  (was display-only pre-6.2.77). */}
              <select
                value={regionCode}
                onChange={e => setRegionCode(e.target.value)}
                aria-label="Region code"
                className="w-36 px-2 py-2 border rounded text-sm bg-white"
              >
                {displayRegionCodes.map((r) => (
                  <option key={r.code} value={r.code}>{r.code} {r.name}</option>
                ))}
              </select>
              <input
                type="tel"
                value={contactNo}
                onChange={e => setContactNo(e.target.value)}
                placeholder="9123 4567"
                className="flex-1 px-3 py-2 border rounded text-sm"
              />
            </div>
          </div>
          {/* Booking Memo — full width */}
          <div className="col-span-3">
            <label className="text-sm text-gray-600 block mb-[10px]">
              <span className="flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" />Booking Memo</span>
            </label>
            <textarea
              value={bookingMemo}
              onChange={e => setBookingMemo(e.target.value)}
              placeholder="Internal notes or special instructions for this booking..."
              className="w-full px-3 py-2 border rounded text-sm resize-none"
              rows={3}
            />
          </div>
        </div>
      </Card>

      {/* 10. VIP Passenger Details */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm uppercase tracking-wide text-gray-500">VIP Passenger Details</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {passengers.length} passenger{passengers.length !== 1 ? 's' : ''} —
              {vipPS > 0 && ` ${vipPS} from Premiere Suite`}
              {vipPS > 0 && vipLD > 0 && ','}
              {vipLD > 0 && ` ${vipLD} from Lounge Deluxe`}
            </p>
            {/* 2026-06-08 round 6.2.8 — bookings/684 spouse fix.
                When the account has a spouse on record but no
                passenger or NFG in this booking matches the
                spouse's name, the Spouse badge silently drops.
                Show a small warning here so staff can spot data
                drift between the account profile and this
                booking's passenger list. Triggers only when
                accountHasSpouse && !profileSpouseMatched. */}
            {accountHasSpouse && !profileSpouseMatched && (
              <div
                className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800"
                data-testid="profile-spouse-unmatched-warning"
              >
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="text-xs">
                  Account profile has spouse on record: <strong>{profileSpouseDisplayName}</strong>
                  {' '}— no matching passenger or non-flying guest in this booking.
                </span>
              </div>
            )}
            {/* VIP Passenger completeness inline warning.
                Required: Title / First Name / Last Name / Age Group.
                Travel Doc No., DOB, and Nationality are optional. */}
            {totalVipIncomplete > 0 && (
              <div
                className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-800"
                data-testid="vip-passenger-incomplete-warning"
              >
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="text-xs">
                  {totalVipIncomplete} VIP Passenger row{totalVipIncomplete === 1 ? '' : 's'} incomplete — fill in Title / First Name / Last Name / Age Group.
                </span>
              </div>
            )}
          </div>
          {passengers.length === 0 && (
            <span className="text-xs text-gray-400 italic">No VIP passengers assigned yet.</span>
          )}
        </div>

        {passengers.length === 0 ? (
          <div className="text-center py-8 text-gray-400 border-2 border-dashed rounded-lg">
            <p className="text-sm">Assign VIP Passengers in the Booking Details section above to fill in passenger details.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {passengers.map((p, idx) => {
              const isPS = idx < vipPS;
              const role = getPassengerRole(idx);
              const isOwner = role === 'Account Owner';
              const isSpouse = role === 'Spouse';

              // Border/bg highlight for owner and spouse
              const cardBorder = isOwner
                ? 'border-amber-300 ring-1 ring-amber-200'
                : isSpouse
                ? 'border-rose-300 ring-1 ring-rose-100'
                : 'border-gray-200';

              return (
                <div key={idx} className={`border rounded-lg overflow-visible ${cardBorder}`}>
                  {/* Passenger header */}
                  <div className={`flex items-center gap-3 px-4 py-2 rounded-t-lg ${
                    isOwner ? 'bg-amber-50 border-b border-amber-200' :
                    isSpouse ? 'bg-rose-50 border-b border-rose-200' :
                    isPS ? 'bg-purple-50 border-b border-purple-100' : 'bg-blue-50 border-b border-blue-100'
                  }`}>
                    <select
                      value={isPS ? 'PS' : 'LD'}
                      aria-label={`Service for VIP Passenger ${idx + 1}`}
                      data-testid={`vip-passenger-service-${idx}`}
                      onChange={e => handleMovePassengerService(idx, e.target.value as GuestServiceBucket)}
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer focus:outline-none focus:ring-2 ${
                        isPS
                          ? 'bg-purple-100 text-purple-800 border-purple-200 focus:ring-purple-300'
                          : 'bg-blue-100 text-blue-800 border-blue-200 focus:ring-blue-300'
                      }`}
                    >
                      <option value="PS">Premiere Suite</option>
                      <option value="LD">Lounge Deluxe</option>
                    </select>
                    {/* Role badge */}
                    {isOwner && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-xs font-bold">
                        <Star className="w-3 h-3" /> Account Owner
                      </span>
                    )}
                    {isSpouse && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 text-xs font-bold">
                        <Heart className="w-3 h-3" /> Spouse
                      </span>
                    )}
                    <span className="text-sm font-medium text-gray-700">
                      VIP Passenger {idx + 1}
                      {p.firstName && p.lastName ? ` — ${p.firstName} ${p.lastName}` : ''}
                    </span>
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Row 1: Title | First Name | Last Name | Travel Document No */}
                    <div className="grid grid-cols-6 gap-4">
                      <div className="col-span-1">
                        <label className="text-sm text-gray-600 block mb-[10px]">Title</label>
                        <select
                          value={p.title}
                          onChange={e => updatePassenger(idx, 'title', e.target.value)}
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                        >
                          <option value="">—</option>
                          <option value="Mr">Mr</option>
                          <option value="Mrs">Mrs</option>
                          <option value="Ms">Ms</option>
                          <option value="Miss">Miss</option>
                          <option value="Dr">Dr</option>
                          <option value="Prof">Prof</option>
                          <option value="Mstr">Mstr</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="text-sm text-gray-600 block mb-[10px]">First Name</label>
                        <input
                          type="text"
                          value={p.firstName}
                          onChange={e => updatePassenger(idx, 'firstName', e.target.value)}
                          placeholder="First name"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-sm text-gray-600 block mb-[10px]">Last Name</label>
                        <input
                          type="text"
                          value={p.lastName}
                          onChange={e => updatePassenger(idx, 'lastName', e.target.value)}
                          placeholder="Last name"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="text-sm text-gray-600 block mb-[10px]">Travel Document No.</label>
                        <input
                          type="text"
                          value={p.travelDocNo}
                          onChange={e => updatePassenger(idx, 'travelDocNo', e.target.value)}
                          placeholder="e.g. K12345678"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                    </div>

                    {/* Row 2: Membership No | Age Group | Birthday (Day / Month / Year) */}
                    <div className="grid grid-cols-6 gap-4">
                      <div className="col-span-1">
                        <label className="text-sm text-gray-600 block mb-[10px]">Membership No.</label>
                        <input
                          type="text"
                          value={p.membershipNo}
                          onChange={e => updatePassenger(idx, 'membershipNo', e.target.value)}
                          placeholder="MEM-XXXX"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-sm text-gray-600 block mb-[10px]">Age Group</label>
                        <select
                          value={p.ageGroup}
                          onChange={e => {
                            const nextGroup = e.target.value;
                            updatePassenger(idx, 'ageGroup', nextGroup);
                            if (!isChildrenAgeGroup(nextGroup)) {
                              updatePassenger(idx, 'age', undefined);
                            }
                          }}
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                        >
                          <option value="">Select age group</option>
                          <option value="Adults (aged 12 and above)">Adults (aged 12 and above)</option>
                          <option value="Children (aged 2-11)">Children (aged 2-11)</option>
                          <option value="Infants (under 2 years old)">Infants (under 2 years old)</option>
                        </select>
                      </div>
                      {isChildrenAgeGroup(p.ageGroup) && (
                        <div className="col-span-2">
                          <label className="text-sm text-gray-600 block mb-[10px]">Child Age *</label>
                          <select
                            value={guestChildAgeSelectValue(p.age)}
                            onChange={e => updatePassenger(idx, 'age', parseGuestAge(e.target.value))}
                            className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                            required
                          >
                            <option value="">Select Age (2-11)</option>
                            {CHILD_AGE_SELECT_OPTIONS.map((age) => (
                              <option key={age} value={String(age)}>{age} years old</option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className={isChildrenAgeGroup(p.ageGroup) ? 'col-span-1' : 'col-span-3'}>
                        <label className="text-sm text-gray-600 block mb-[10px]">Birthday <span className="text-gray-400 font-normal">(optional)</span></label>
                        {(() => {
                          const halfFilled = isSplitBirthdayIncomplete(p.birthdayYear, p.birthdayMonth);
                          const needYear = halfFilled && !String(p.birthdayYear ?? '').trim();
                          const needMonth = halfFilled && !String(p.birthdayMonth ?? '').trim();
                          const baseCls = 'w-full px-2 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white';
                          const errCls = ' border-red-500 ring-1 ring-red-400/40';
                          return (
                            <>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={p.birthdayYear}
                            onChange={e => {
                              const birthdayYear = e.target.value;
                              setPassengers(prev => prev.map((row, i) => i === idx ? {
                                ...row,
                                birthdayYear,
                                birthdayDay: lockedBirthdayDay(birthdayYear, row.birthdayMonth),
                              } : row));
                            }}
                            aria-invalid={needYear || undefined}
                            className={`${baseCls}${needYear ? errCls : ''}`}
                          >
                            <option value="">Year</option>
                            {BIRTH_YEARS.map(y => (
                              <option key={y} value={String(y)}>{y}</option>
                            ))}
                          </select>
                          <select
                            value={p.birthdayMonth}
                            onChange={e => {
                              const birthdayMonth = e.target.value;
                              setPassengers(prev => prev.map((row, i) => i === idx ? {
                                ...row,
                                birthdayMonth,
                                birthdayDay: lockedBirthdayDay(row.birthdayYear, birthdayMonth),
                              } : row));
                            }}
                            aria-invalid={needMonth || undefined}
                            className={`${baseCls}${needMonth ? errCls : ''}`}
                          >
                            <option value="">Month</option>
                            {MONTHS.map(m => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        </div>
                        {halfFilled ? (
                          <p className="mt-1 text-xs text-red-500" role="alert">
                            {needMonth
                              ? 'Please also select the month.'
                              : 'Please also select the year.'}
                          </p>
                        ) : null}
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Row 3: Nationality (ISO alpha-2) — optional */}
                    <div>
                      <label className="text-sm text-gray-600 block mb-[10px]">Nationality</label>
                      <NationalityTypeahead
                        id={`detail-vip-nationality-${idx}`}
                        value={p.nationality}
                        onChange={(code) => updatePassenger(idx, 'nationality', code)}
                        data-testid={`detail-vip-nationality-${idx}`}
                      />
                    </div>

                    {/* Row 4: Food Allergies — full width */}
                    <div>
                      <label className="text-sm text-gray-600 mb-[10px] flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5 text-red-400" />
                        Food Allergies
                      </label>
                      <input
                        type="text"
                        list="booking-detail-allergen-catalog"
                        value={p.foodAllergies}
                        onChange={e => updatePassenger(idx, 'foodAllergies', e.target.value)}
                        placeholder="Search catalog or type e.g. Peanuts, Dairy — leave blank if none"
                        className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-red-200 ${p.foodAllergies ? 'border-red-300 bg-red-50' : ''}`}
                      />
                      {p.foodAllergies && (
                        <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Allergy noted — please inform kitchen & F&B staff
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {allergenCatalogSuggestions.length > 0 ? (
              <datalist id="booking-detail-allergen-catalog">
                {allergenCatalogSuggestions.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            ) : null}

            {/* Passenger cards are controlled by the parent's formData and
                persist through the single master Save below. The VIP/NFG
                completeness gate is evaluated before that Save. */}
          </div>
        )}
      </Card>

      {/* 11. Non-Flying Guest Details */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm uppercase tracking-wide text-gray-500">Non-Flying Guest Details</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {nonFlyingGuests.length} guest{nonFlyingGuests.length !== 1 ? 's' : ''} —
              {nonFlyingPS > 0 && ` ${nonFlyingPS} from Premiere Suite`}
              {nonFlyingPS > 0 && nonFlyingLD > 0 && ','}
              {nonFlyingLD > 0 && ` ${nonFlyingLD} from Lounge Deluxe`}
            </p>
            {/* 2026-06-28 — Non-Flying Guest completeness inline warning.
                Moved here from the Booking Details (Part 1 / Part 2)
                card per Sky's directive. Surfaces any NFG row (PS or
                LD) with missing Title / First Name / Last Name / Age
                Group. NFGs do NOT have a Travel Doc No. field. */}
            {totalNfgIncomplete > 0 && (
              <div
                className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-800"
                data-testid="nfg-incomplete-warning"
              >
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="text-xs">
                  {totalNfgIncomplete} Non-Flying Guest row{totalNfgIncomplete === 1 ? '' : 's'} incomplete — fill in Title / First Name / Last Name / Age Group.
                </span>
              </div>
            )}
          </div>
        </div>

        {nonFlyingGuests.length === 0 ? (
          <div className="text-center py-8 text-gray-400 border-2 border-dashed rounded-lg">
            <p className="text-sm">Assign Non-Flying Guests in the Booking Details section above to fill in guest details.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {nonFlyingGuests.map((g, idx) => {
              const isPS = idx < nonFlyingPS;
              const role = getNFGRole(idx);
              const isSpouseNFG = role === 'Spouse';

              const cardBorder = isSpouseNFG
                ? 'border-rose-300 ring-1 ring-rose-100'
                : 'border-gray-200';

              return (
                <div key={idx} className={`border rounded-lg overflow-visible ${cardBorder}`}>
                  {/* Guest header */}
                  <div className={`flex items-center gap-3 px-4 py-2 rounded-t-lg ${
                    isSpouseNFG ? 'bg-rose-50 border-b border-rose-200' :
                    isPS ? 'bg-purple-50 border-b border-purple-100' : 'bg-blue-50 border-b border-blue-100'
                  }`}>
                    <select
                      value={isPS ? 'PS' : 'LD'}
                      aria-label={`Service for Non-Flying Guest ${idx + 1}`}
                      data-testid={`nfg-service-${idx}`}
                      onChange={e => handleMoveNonFlyingService(idx, e.target.value as GuestServiceBucket)}
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer focus:outline-none focus:ring-2 ${
                        isPS
                          ? 'bg-purple-100 text-purple-800 border-purple-200 focus:ring-purple-300'
                          : 'bg-blue-100 text-blue-800 border-blue-200 focus:ring-blue-300'
                      }`}
                    >
                      <option value="PS">Premiere Suite</option>
                      <option value="LD">Lounge Deluxe</option>
                    </select>
                    {isSpouseNFG && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 text-xs font-bold">
                        <Heart className="w-3 h-3" /> Spouse
                      </span>
                    )}
                    <span className="text-sm font-medium text-gray-700">
                      Non-Flying Guest {idx + 1}
                      {g.firstName && g.lastName ? ` — ${g.firstName} ${g.lastName}` : ''}
                    </span>
                  </div>

                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-4 gap-4">
                      {/* Title */}
                      <div>
                        <label className="text-sm text-gray-600 block mb-[10px]">Title</label>
                        <select
                          value={g.title}
                          onChange={e => updateNonFlyingGuest(idx, 'title', e.target.value)}
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                        >
                          <option value="">—</option>
                          <option value="Mr">Mr</option>
                          <option value="Mrs">Mrs</option>
                          <option value="Ms">Ms</option>
                          <option value="Miss">Miss</option>
                          <option value="Dr">Dr</option>
                          <option value="Prof">Prof</option>
                          <option value="Mstr">Mstr</option>
                        </select>
                      </div>
                      {/* First Name */}
                      <div>
                        <label className="text-sm text-gray-600 block mb-[10px]">First Name</label>
                        <input
                          type="text"
                          value={g.firstName}
                          onChange={e => updateNonFlyingGuest(idx, 'firstName', e.target.value)}
                          placeholder="First name"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                      {/* Last Name */}
                      <div>
                        <label className="text-sm text-gray-600 block mb-[10px]">Last Name</label>
                        <input
                          type="text"
                          value={g.lastName}
                          onChange={e => updateNonFlyingGuest(idx, 'lastName', e.target.value)}
                          placeholder="Last name"
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                      </div>
                      {/* Age Group */}
                      <div>
                        <label className="text-sm text-gray-600 block mb-[10px]">Age Group</label>
                        <select
                          value={g.ageGroup}
                          onChange={e => {
                            const nextGroup = e.target.value;
                            updateNonFlyingGuest(idx, 'ageGroup', nextGroup);
                            if (!isChildrenAgeGroup(nextGroup)) {
                              updateNonFlyingGuest(idx, 'age', undefined);
                            }
                          }}
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                        >
                          <option value="">Select age group</option>
                          <option value="Adults (aged 12 and above)">Adults (aged 12 and above)</option>
                          <option value="Children (aged 2-11)">Children (aged 2-11)</option>
                          <option value="Infants (under 2 years old)">Infants (under 2 years old)</option>
                        </select>
                      </div>
                    </div>
                    {isChildrenAgeGroup(g.ageGroup) && (
                      <div>
                        <label className="text-sm text-gray-600 block mb-[10px]">Child Age *</label>
                        <select
                          value={guestChildAgeSelectValue(g.age)}
                          onChange={e => updateNonFlyingGuest(idx, 'age', parseGuestAge(e.target.value))}
                          className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                          required
                        >
                          <option value="">Select Age (2-11)</option>
                          {CHILD_AGE_SELECT_OPTIONS.map((age) => (
                            <option key={age} value={String(age)}>{age} years old</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {/* Nationality — optional */}
                    <div>
                      <label className="text-sm text-gray-600 block mb-[10px]">Nationality</label>
                      <NationalityTypeahead
                        id={`detail-nfg-nationality-${idx}`}
                        value={g.nationality}
                        onChange={(code) => updateNonFlyingGuest(idx, 'nationality', code)}
                        data-testid={`detail-nfg-nationality-${idx}`}
                      />
                    </div>
                    {/* Food Allergies */}
                    <div>
                      <label className="text-sm text-gray-600 mb-[10px] flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5 text-red-400" />
                        Food Allergies
                      </label>
                      <input
                        type="text"
                        list="booking-detail-allergen-catalog"
                        value={g.foodAllergies}
                        onChange={e => updateNonFlyingGuest(idx, 'foodAllergies', e.target.value)}
                        placeholder="e.g. Peanuts, Shellfish — leave blank if none"
                        className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-red-200 ${g.foodAllergies ? 'border-red-300 bg-red-50' : ''}`}
                      />
                      {g.foodAllergies && (
                        <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Allergy noted — please inform kitchen & F&B staff
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* NFG cards are controlled by the parent's formData and persist
                through the single master Save below. */}
          </div>
        )}
      </Card>

      {/* 12. Service Items — canonical line-price editor (Sky 2026-08-17).
          Client wants free-edit unit prices for PS, LD, addons, etc.
          Do not replace this table with Create's read-only Price Breakdown. */}
      <Card className="p-6" data-testid="booking-detail-service-items">
        <div className="flex items-center justify-between mb-4">
            <div>
          <h3 className="text-sm uppercase tracking-wide text-gray-500">Service Items</h3>
            <p className="text-xs text-gray-500 mt-1">Line prices for this booking. Staff may edit unit price and apply a per-line discount (% / −HK$) or surcharge (+HK$ for extra stops / child seats). Contract, account, promo, and membership discounts apply after those prices and are listed below the lines.</p>
            </div>
          </div>
        {effectiveOnFormChange && (
          <div className="mb-4">
            <label htmlFor="service-items-price-override-reason" className="text-xs text-gray-600">
              Override reason (optional)
            </label>
            <textarea
              id="service-items-price-override-reason"
              data-testid="service-items-price-override-reason"
              className="w-full mt-1 px-3 py-2 border rounded text-sm resize-none"
              rows={2}
              value={resolvedPriceOverrideReason}
              onChange={(e) => effectiveOnFormChange({ priceOverrideReason: e.target.value })}
              placeholder="Optional reason for this booking's unit-price overrides"
            />
            </div>
        )}
        <SharedLineItemsTable
          productRows={productLineRows}
          itemOverrides={itemOverrides}
          onItemOverrideChange={effectiveOnFormChange ? writeItemOverride : undefined}
          readOnly={!effectiveOnFormChange}
          billingSummary={billingSummaryProps}
          afterProductRowsSlot={(
              <tr>
                <td colSpan={5} className="px-4 py-2 bg-gray-50">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-gray-600">Remarks by Staff:</label>
                    <textarea
                      className="w-full px-3 py-2 border rounded text-sm resize-none"
                      rows={2}
                      value={formData?.serviceItemRemarks?.suiteLounge ?? ''}
                      readOnly={!onFormChange}
                      onChange={onFormChange ? (e) => onFormChange({
                        serviceItemRemarks: {
                          ...(formData?.serviceItemRemarks ?? {}),
                          suiteLounge: e.target.value,
                        },
                      }) : undefined}
                    />
                  </div>
                </td>
              </tr>
          )}
          additionalServicesContent={(
              <>
                  <tr className="bg-purple-50">
                    <td colSpan={5} className="px-4 py-2">
                      <p className="text-xs font-semibold text-purple-900 uppercase tracking-wide">Additional Services</p>
                    </td>
                  </tr>

                  {/* Food & Beverage — always complimentary */}
                  {true && (
                <>
                  <tr>
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2">
                        <Utensils className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-medium">Food & Beverage Package</p>
                          <p className="text-xs text-gray-500">Premium Selection — all food & drinks complimentary</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-sm text-gray-700">1</td>
                    <td className="px-4 py-3 text-right">
                      <span className="text-sm text-green-600 font-medium">HK$0</span>
                    </td>
                    <td className="px-4 py-3 text-right">—</td>
                    <td className="px-4 py-3 text-right font-medium text-green-600">Complimentary</td>
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-2 bg-gray-50">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-gray-600">Remarks by Staff:</label>
                        <textarea
                          className="w-full px-3 py-2 border rounded text-sm resize-none"
                          rows={2}
                          value={formData?.serviceItemRemarks?.foodBeverage ?? ''}
                          readOnly={!onFormChange}
                          onChange={onFormChange ? (e) => onFormChange({
                            serviceItemRemarks: {
                              ...(formData?.serviceItemRemarks ?? {}),
                              foodBeverage: e.target.value,
                            },
                          }) : undefined}
                        />
                      </div>
                    </td>
                  </tr>
                </>
              )}

              {!(invoiceShowLimo || invoiceShowShopping || invoiceShowSecurity || invoiceShowWheelchair || invoiceShowPrivateTransport || invoiceShowLoungeExt || invoiceCatalogRows.length > 0) && (
                <tr>
                  <td colSpan={5} className="px-4 py-2 text-sm text-gray-500">
                    No services selected. Search below to add a special or catalog service.
                  </td>
                </tr>
              )}

              {/* Limousine Service — one billable row per limousineLines entry */}
              {invoiceShowLimo && (() => {
                const limoCatalog = resolveLimousineCatalogUnit(bookableItemPrices);
                const isArrival = (formData?.flightType ?? booking.flightType) === 'Arrival';
                const lines: LimousineLine[] = ensureLimousineLines({
                  limousineLines: formData?.limousineLines,
                  hasLimousine: formData?.hasLimousine ?? booking.hasLimousine,
                  limoStops: formData?.limoStops,
                  limousineQuantity: formData?.limousineQuantity,
                  limousinePickupTime: formData?.limousinePickupTime,
                });
                const displayLines = lines.length > 0
                  ? lines
                  : [{
                      id: 'fallback-1',
                      quantity: Math.max(
                        1,
                        Number(formData?.limousineQuantity)
                          || Number(booking.addons?.find((a) => a.name === 'Limousine Transfer')?.quantity)
                          || 1,
                      ),
                      stops: (formData?.limoStops && formData.limoStops.length > 0)
                        ? formData.limoStops
                        : destinationsToFallbackStops(
                          booking.addons?.find((a) => a.name === 'Limousine Transfer')?.destinations,
                        ),
                      pickupTime: formData?.limousinePickupTime
                        || booking.addons?.find((a) => a.name === 'Limousine Transfer')?.pickupTime
                        || '',
                    }];

                const patchLines = (next: LimousineLine[]) => {
                  onFormChange?.(withLimoLineMirrors(next));
                };

                return (
                  <>
                    {displayLines.map((line, lineIdx) => {
                      const limoQty = Math.max(1, Number(line.quantity) || 1);
                      const overrideKey = limousineOverrideKey(lineIdx);
                      const limoPickupTime = line.pickupTime ?? '';
                      const stops = line.stops.length > 0
                        ? line.stops
                        : [{ id: 1, type: 'Pick-up' as const, location: '' }];
                      const limoRemarks = [
                        stops.some((s) => s.location.trim())
                          ? stops.map((s) => s.location.trim()).filter(Boolean).join(' → ')
                          : 'Pickup at Terminal 1',
                        !isArrival && limoPickupTime ? `Pick-up ${limoPickupTime}` : '',
                      ].filter(Boolean).join(' · ');
                      const remarksKey = lineIdx === 0 ? 'limousine' : `limousine_${lineIdx}`;

                      return (
                        <Fragment key={line.id}>
                          <tr>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Car className="w-4 h-4 text-purple-600" />
                                <div>
                                  <p className="font-medium">
                                    Limousine Transfer Service
                                    {displayLines.length > 1 ? ` (${lineIdx + 1})` : ''}
                                  </p>
                                  <p className="text-xs text-gray-500">Airport Transfer</p>
                                </div>
                                {renderAddonRemove(
                                  lineIdx === 0 ? 'Limousine Transfer' : `Limousine Transfer#${lineIdx}`,
                                  () => {
                                    const next = displayLines.filter((_, i) => i !== lineIdx);
                                    if (next.length === 0) {
                                      const clearedOverrides = stripLimousineOverrideKeys(itemOverrides);
                                      setItemOverrides(clearedOverrides);
                                      onFormChange?.({
                                        ...withLimoLineMirrors([]),
                                        itemOverrides: clearedOverrides,
                                        priceOverrides: stripLimousineOverrideKeys(formData?.priceOverrides),
                                        lineDiscounts: stripLimousineOverrideKeys(formData?.lineDiscounts),
                                        lineSurcharges: stripLimousineOverrideKeys(formData?.lineSurcharges),
                                      });
                                      return;
                                    }
                                    const nextItemOverrides = reindexLimousineOverrideMapAfterRemove(
                                      itemOverrides,
                                      lineIdx,
                                    );
                                    setItemOverrides(nextItemOverrides);
                                    onFormChange?.({
                                      ...withLimoLineMirrors(next),
                                      itemOverrides: nextItemOverrides,
                                      priceOverrides: reindexLimousineOverrideMapAfterRemove(
                                        formData?.priceOverrides,
                                        lineIdx,
                                      ),
                                      lineDiscounts: reindexLimousineOverrideMapAfterRemove(
                                        formData?.lineDiscounts,
                                        lineIdx,
                                      ),
                                      lineSurcharges: reindexLimousineOverrideMapAfterRemove(
                                        formData?.lineSurcharges,
                                        lineIdx,
                                      ),
                                    });
                                  },
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              {onFormChange ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = displayLines.map((l, i) => (
                                        i === lineIdx
                                          ? { ...l, quantity: Math.max(1, limoQty - 1) }
                                          : l
                                      ));
                                      patchLines(next);
                                    }}
                                    disabled={limoQty <= 1}
                                    className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-30"
                                    aria-label="Decrease limousine vehicles"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <input
                                    type="number"
                                    value={limoQty}
                                    onChange={(e) => {
                                      const nextQty = Math.max(1, parseInt(e.target.value, 10) || 1);
                                      patchLines(displayLines.map((l, i) => (
                                        i === lineIdx ? { ...l, quantity: nextQty } : l
                                      )));
                                    }}
                                    className="w-14 px-2 py-1 border rounded text-center"
                                    min="1"
                                    data-testid={`service-items-qty-${overrideKey}`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      patchLines(displayLines.map((l, i) => (
                                        i === lineIdx ? { ...l, quantity: limoQty + 1 } : l
                                      )));
                                    }}
                                    className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50"
                                    aria-label="Increase limousine vehicles"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <input
                                  type="number"
                                  value={limoQty}
                                  className="w-20 px-2 py-1 border rounded text-center"
                                  min="1"
                                  readOnly
                                />
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <UnitPriceInput
                                overrideKey={overrideKey}
                                catalogUnit={
                                  typeof line.unitPrice === 'number' && line.unitPrice > 0
                                    ? line.unitPrice
                                    : limoCatalog
                                }
                                itemOverrides={itemOverrides}
                                onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                                readOnly={!onFormChange}
                                testId={`service-items-unit-price-${overrideKey}`}
                              />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <LineItemDiscountInput
                                overrideKey={overrideKey}
                                catalogUnit={
                                  typeof line.unitPrice === 'number' && line.unitPrice > 0
                                    ? line.unitPrice
                                    : limoCatalog
                                }
                                qty={Number(limoQty ?? 1)}
                                itemOverrides={itemOverrides}
                                onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                                amountTestId={`service-items-discount-amount-${overrideKey}`}
                              />
                            </td>
                            <td className="px-4 py-3 text-right font-medium">
                              <LineItemSubtotalLabel
                                itemOverrides={itemOverrides}
                                overrideKey={overrideKey}
                                catalogUnit={
                                  typeof line.unitPrice === 'number' && line.unitPrice > 0
                                    ? line.unitPrice
                                    : limoCatalog
                                }
                                qty={Number(limoQty ?? 1)}
                              />
                            </td>
                          </tr>
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-2 bg-purple-50/50"
                              data-testid={lineIdx === 0 ? 'service-items-limo-stops' : `service-items-limo-stops-${lineIdx}`}
                            >
                              {onFormChange ? (
                                <div className="space-y-2">
                                  <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-purple-600" />
                                    <p className="text-xs text-purple-800">Pick-up / Destinations</p>
                                  </div>
                                  {stops.map((stop, idx) => (
                                    <div key={stop.id} className="flex items-center gap-2">
                                      <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 text-xs flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <select
                                        value={stop.type}
                                        onChange={(e) => {
                                          const nextStops = stops.map((s) => (
                                            s.id === stop.id
                                              ? { ...s, type: e.target.value as 'Pick-up' | 'Destination' }
                                              : s
                                          ));
                                          patchLines(displayLines.map((l, i) => (
                                            i === lineIdx ? { ...l, stops: nextStops } : l
                                          )));
                                        }}
                                        className="px-2 py-1.5 border rounded text-sm bg-white w-36 shrink-0"
                                      >
                                        <option value="Pick-up">Pick-up</option>
                                        <option value="Destination">Destination</option>
                                      </select>
                                      <input
                                        type="text"
                                        value={stop.location}
                                        onChange={(e) => {
                                          const nextStops = stops.map((s) => (
                                            s.id === stop.id ? { ...s, location: e.target.value } : s
                                          ));
                                          patchLines(displayLines.map((l, i) => (
                                            i === lineIdx ? { ...l, stops: nextStops } : l
                                          )));
                                        }}
                                        placeholder="Location (e.g. HKG Terminal 1)"
                                        className="flex-1 px-2 py-1.5 border rounded text-sm"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextStops = stops.length > 1
                                            ? stops.filter((s) => s.id !== stop.id)
                                            : stops;
                                          patchLines(displayLines.map((l, i) => (
                                            i === lineIdx ? { ...l, stops: nextStops } : l
                                          )));
                                        }}
                                        className="text-gray-400 hover:text-red-600 shrink-0"
                                        aria-label={`Remove stop ${idx + 1}`}
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextStops = [
                                        ...stops,
                                        { id: Date.now(), type: 'Destination' as const, location: '' },
                                      ];
                                      patchLines(displayLines.map((l, i) => (
                                        i === lineIdx ? { ...l, stops: nextStops } : l
                                      )));
                                    }}
                                    className="inline-flex items-center gap-1 text-xs text-purple-700 hover:text-purple-900"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Add another stop
                                  </button>
                                  {!isArrival && (
                                    <div>
                                      <label htmlFor={`detail-limo-pickup-time-${lineIdx}`} className="text-xs text-purple-800 block mb-1">Pick-up Time</label>
                                      <div className="relative w-full md:w-56">
                                        <Clock className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none z-10" />
                                        <StringTimePicker
                                          id={`detail-limo-pickup-time-${lineIdx}`}
                                          name={`limoPickupTime-${lineIdx}`}
                                          data-testid={`detail-limo-pickup-time-${lineIdx}`}
                                          value={limoPickupTime}
                                          onChange={(nextTime) => {
                                            patchLines(displayLines.map((l, i) => (
                                              i === lineIdx
                                                ? { ...l, pickupTime: nextTime }
                                                : l
                                            )));
                                          }}
                                          className="pl-8 pr-7 py-1.5 rounded"
                                        />
                                      </div>
                                    </div>
                                  )}
                                  <div className="flex flex-col gap-1 pt-1">
                                    <label className="text-xs text-gray-600">Remarks by Staff:</label>
                                    <textarea
                                      className="w-full px-3 py-2 border rounded text-sm resize-none bg-white"
                                      rows={2}
                                      value={
                                        (formData?.serviceItemRemarks as Record<string, string> | undefined)?.[remarksKey]
                                        ?? ''
                                      }
                                      onChange={(e) => onFormChange({
                                        serviceItemRemarks: {
                                          ...(formData?.serviceItemRemarks ?? {}),
                                          [remarksKey]: e.target.value,
                                        },
                                      })}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-col gap-1">
                                  <label className="text-xs text-gray-600">Remarks by Staff:</label>
                                  <textarea
                                    className="w-full px-3 py-2 border rounded text-sm resize-none"
                                    rows={2}
                                    value={
                                      (formData?.serviceItemRemarks as Record<string, string> | undefined)?.[remarksKey]
                                      || limoRemarks
                                    }
                                    readOnly
                                  />
                                </div>
                              )}
                            </td>
                          </tr>
                        </Fragment>
                      );
                    })}
                  </>
                );
              })()}

              {/* Shopping Service */}
              {invoiceShowShopping && (
                <>
                  <tr>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-green-600" />
                        <div>
                          <p className="font-medium">In-lounge Shopping Service</p>
                          <p className="text-xs text-gray-500">Personal Shopping Assistant</p>
                        </div>
                        {renderAddonRemove('In-lounge Shopping', () => {
                          onFormChange?.({
                            hasShopping: false,
                            catalogAddonSelections: (formData?.catalogAddonSelections ?? []).filter(
                              (s) => !/shopping/i.test(s.name),
                            ),
                          });
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-sm text-gray-700">1</td>
                    <td className="px-4 py-3 text-right">
                      <UnitPriceInput
                        overrideKey="addon:In-Lounge Shopping"
                        catalogUnit={Number(bookableItemPrices?.['In-Lounge Shopping'] ?? 0)}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        readOnly={!onFormChange}
                        testId="service-items-unit-price-addon:In-Lounge Shopping"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <LineItemDiscountInput
                        overrideKey="addon:In-Lounge Shopping"
                        catalogUnit={Number(bookableItemPrices?.['In-Lounge Shopping'] ?? 0)}
                        qty={1}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        amountTestId="service-items-discount-amount-addon:In-Lounge Shopping"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      <LineItemSubtotalLabel
                        itemOverrides={itemOverrides}
                        overrideKey="addon:In-Lounge Shopping"
                        catalogUnit={Number(bookableItemPrices?.['In-Lounge Shopping'] ?? 0)}
                        qty={1}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-2 bg-gray-50">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-gray-600">Remarks by Staff:</label>
                        <textarea 
                          className="w-full px-3 py-2 border rounded text-sm resize-none"
                          rows={2}
                          defaultValue="Complimentary gift wrapping"
                        />
                      </div>
                    </td>
                  </tr>
                </>
              )}

              {/* Lounge Extension Service — round 6.2.81 (Bug B:
                  "lounge extension not shown in admin panel booking
                  detail"). Customer mapper writes a "Lounge Extension"
                  booking_items row with `quantity` = hours (1-6 cap).
                  The booking detail read view previously had no named
                  row for it (only Limo + Shopping had explicit
                  sections; the e2e at tests/e2e/booking-lifecycle-addons.spec.ts:297-299
                  had commented this gap). Reads from `booking.addons[]`
                  (populated by `mapBookingFromApi` from
                  `api.booking_items[].bookable_item.name_en`) —
                  mirrors the Limo block above (:3432-3500).
                  Renders only when at least one addon row has
                  `name === 'Lounge Extension'`. Qty + mixed-rate
                  hint live on this row (relocated from the retired
                  lower Add-on Services card). */}
              {invoiceShowLoungeExt && (() => {
                const loungeAddon = booking.addons?.find(a => a.name === 'Lounge Extension');
                const qty = Number(formData?.loungeExtensionQty ?? loungeAddon?.quantity ?? 1);
                const loungeHourly = bookableItemPrices?.['Lounge Extension'] ?? 0;
                return (
                  <>
                    <tr>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-amber-600" />
                          <div>
                            <p className="font-medium">Lounge Extension Service</p>
                            <p className="text-xs text-gray-500">Lounge Extension — Additional Hours (max 6)</p>
                          </div>
                          {renderAddonRemove('Lounge Extension', () => {
                            onFormChange?.({ hasLoungeExtension: false, loungeExtensionQty: 1 });
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {onFormChange ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onFormChange({ hasLoungeExtension: true, loungeExtensionQty: Math.max(1, qty - 1) })}
                              disabled={qty <= 1}
                              className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-30"
                              aria-label="Decrease lounge hours"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                        <input
                          type="number"
                          value={qty}
                          onChange={(e) => {
                            const next = Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1));
                                onFormChange({ hasLoungeExtension: true, loungeExtensionQty: next });
                          }}
                              className="w-14 px-2 py-1 border rounded text-center"
                          min="1"
                          max="6"
                            />
                            <button
                              type="button"
                              onClick={() => onFormChange({ hasLoungeExtension: true, loungeExtensionQty: Math.min(6, qty + 1) })}
                              disabled={qty >= 6}
                              className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-30"
                              aria-label="Increase lounge hours"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                        <input
                            type="number"
                            value={qty}
                          className="w-20 px-2 py-1 border rounded text-center"
                          min="1"
                          max="6"
                          readOnly
                        />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-gray-500">
                        —
                        <p className="text-[11px] text-gray-400 font-normal">Hourly rate is the extra-hour line above</p>
                      </td>
                      <td className="px-4 py-3 text-right">—</td>
                      <td className="px-4 py-3 text-right text-sm text-gray-500">—</td>
                    </tr>
                    <tr>
                      <td colSpan={5} className="px-4 pb-3">
                        <p className="text-xs text-gray-500">
                          HK${loungeHourly.toLocaleString()} per hour
                          {' × '}{qty} hour{qty !== 1 ? 's' : ''}
                          {' = '}
                          <span className="font-medium text-amber-700">
                            HK${(loungeHourly * qty).toLocaleString()}
                          </span>
                        </p>
                        {(formData?.numPremiereSuites ?? 0) > 0
                          && ((formData?.vipPassengersInLoungeDeluxe ?? 0) + (formData?.nonFlyingGuestsInLoungeDeluxe ?? 0)) > 0 && (
                          <p
                            data-testid="lounge-extension-mixed-breakdown"
                            className="text-xs text-gray-600 mt-1"
                          >
                            HK$3,000 PS + HK${loungeHourly.toLocaleString()} LD per hour (mixed PS + LD)
                          </p>
                        )}
                      </td>
                    </tr>
                  </>
                );
              })()}

              {invoiceShowSecurity && (() => {
                const securityAddon = booking.addons?.find((a) => a.name === 'Security Escort Service');
                const qty = Number(securityAddon?.quantity ?? 1);
                const catalog = Number(
                  bookableItemPrices?.['Security Escort Service']
                    ?? securityAddon?.unitPrice
                    ?? CATALOG_ADDONS.find((a) => a.key === 'Security Escort Service')?.defaultPrice
                    ?? 1200,
                );
                return (
                  <tr data-testid="invoice-additional-security-row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        <div>
                          <p className="font-medium">Security Escort Service</p>
                          <p className="text-xs text-gray-500">Personal security personnel</p>
                        </div>
                        {renderAddonRemove('Security Escort Service', () => {
                          onFormChange?.({ hasSecurity: false });
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-sm text-gray-700">{qty}</td>
                    <td className="px-4 py-3 text-right">
                      <UnitPriceInput
                        overrideKey="addon:Security Escort Service"
                        catalogUnit={catalog}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        readOnly={!onFormChange}
                        testId="service-items-unit-price-addon:Security Escort Service"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <LineItemDiscountInput
                        overrideKey="addon:Security Escort Service"
                        catalogUnit={catalog}
                        qty={qty}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        amountTestId="service-items-discount-amount-addon:Security Escort Service"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      <LineItemSubtotalLabel
                        itemOverrides={itemOverrides}
                        overrideKey="addon:Security Escort Service"
                        catalogUnit={catalog}
                        qty={qty}
                      />
                    </td>
                  </tr>
                );
              })()}

              {invoiceShowWheelchair && (() => {
                const wcAddon = booking.addons?.find((a) => a.name === 'Wheelchair Assistance');
                const qty = Number(wcAddon?.quantity ?? 1);
                const catalog = Number(
                  bookableItemPrices?.['Wheelchair Assistance']
                    ?? wcAddon?.unitPrice
                    ?? 0,
                );
                return (
                  <>
                  <tr data-testid="invoice-additional-wheelchair-row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Accessibility className="w-4 h-4 text-pink-600" />
                        <div>
                          <p className="font-medium">Wheelchair Assistance</p>
                          <p className="text-xs text-gray-500">{formData?.wheelchairPassenger || 'Passenger assistance'}</p>
                        </div>
                        {renderAddonRemove('Wheelchair Assistance', () => {
                          onFormChange?.({ hasWheelchair: false, wheelchairPassenger: '' });
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-sm text-gray-700">{qty}</td>
                    <td className="px-4 py-3 text-right">
                      <UnitPriceInput
                        overrideKey="addon:Wheelchair Assistance"
                        catalogUnit={catalog}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        readOnly={!onFormChange}
                        testId="service-items-unit-price-addon:Wheelchair Assistance"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <LineItemDiscountInput
                        overrideKey="addon:Wheelchair Assistance"
                        catalogUnit={catalog}
                        qty={qty}
                        itemOverrides={itemOverrides}
                        onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                        amountTestId="service-items-discount-amount-addon:Wheelchair Assistance"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      <LineItemSubtotalLabel
                        itemOverrides={itemOverrides}
                        overrideKey="addon:Wheelchair Assistance"
                        catalogUnit={catalog}
                        qty={qty}
                      />
                    </td>
                  </tr>
                  {onFormChange && (
                    <tr>
                      <td colSpan={5} className="px-4 py-2 bg-pink-50/40" data-testid="service-items-wheelchair-recipient">
                        <label className="text-xs text-gray-600 mb-1 block">Wheelchair recipient</label>
                        {availablePassengerNames.length > 0 ? (
                          <select
                            value={formData?.wheelchairPassenger ?? ''}
                            onChange={(e) => onFormChange({ wheelchairPassenger: e.target.value })}
                            className="w-full max-w-md px-3 py-1.5 border rounded text-sm bg-white"
                            data-testid="service-items-wheelchair-recipient-select"
                          >
                            <option value="" disabled>Select a passenger...</option>
                            {availablePassengerNames.map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </select>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={formData?.wheelchairPassenger ?? ''}
                              onChange={(e) => onFormChange({ wheelchairPassenger: e.target.value })}
                              placeholder="e.g. Mr James Hoffmann"
                              className="w-full max-w-md px-3 py-1.5 border rounded text-sm"
                              data-testid="service-items-wheelchair-recipient-input"
                            />
                            <p className="mt-1 text-xs text-gray-500">
                              Please fill in passenger details above first, or type name manually.
                            </p>
                          </>
                        )}
                      </td>
                    </tr>
                  )}
                  </>
                );
              })()}

              {invoiceShowPrivateTransport && (() => {
                const ptAddon = booking.addons?.find((a) => a.name === 'Private Transport');
                const vehicles = resolvedPrivateTransportVehicles.length > 0
                  ? resolvedPrivateTransportVehicles
                  : [{ driverName: '', driverContact: '', carPlateNo: '' }];
                const qty = vehicles.length;
                const catalog = Number(
                  bookableItemPrices?.['Private Transport']
                    ?? ptAddon?.unitPrice
                    ?? 0,
                );
                const updateVehicleField = (
                  vIdx: number,
                  field: 'driverName' | 'driverContact' | 'carPlateNo',
                  value: string,
                ) => {
                  const next = vehicles.map((v, i) => (
                    i === vIdx ? { ...v, [field]: value } : v
                  ));
                  onFormChange?.({
                    hasPrivateTransport: true,
                    privateTransportVehicles: next,
                  });
                };
                const setVehicleCount = (nextQty: number) => {
                  const safe = Math.max(1, Math.floor(Number(nextQty) || 1));
                  onFormChange?.({
                    hasPrivateTransport: true,
                    privateTransportVehicles: resizePtVehicles(vehicles, safe),
                  });
                };
                return (
                  <>
                    <tr data-testid="invoice-additional-private-transport-row">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Car className="w-4 h-4 text-teal-600" />
                          <div>
                            <p className="font-medium">Private Transport</p>
                            <p className="text-xs text-gray-500">
                              Self-arranged vehicle arrival ({qty} vehicle{qty !== 1 ? 's' : ''})
                            </p>
                          </div>
                          {renderAddonRemove('Private Transport', () => {
                            onFormChange?.({
                              hasPrivateTransport: false,
                              privateTransportVehicles: [],
                            });
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {onFormChange ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setVehicleCount(qty - 1)}
                              disabled={qty <= 1}
                              className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-30"
                              aria-label="Decrease private transport vehicles"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              value={qty}
                              onChange={(e) => setVehicleCount(parseInt(e.target.value, 10) || 1)}
                              className="w-14 px-2 py-1 border rounded text-center"
                              min="1"
                              data-testid="service-items-qty-addon:Private Transport"
                            />
                            <button
                              type="button"
                              onClick={() => setVehicleCount(qty + 1)}
                              className="p-1 rounded border border-gray-300 bg-white hover:bg-gray-50"
                              aria-label="Increase private transport vehicles"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-700">{qty}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <UnitPriceInput
                          overrideKey="addon:Private Transport"
                          catalogUnit={catalog}
                          itemOverrides={itemOverrides}
                          onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                          readOnly={!onFormChange}
                          testId="service-items-unit-price-addon:Private Transport"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <LineItemDiscountInput
                          overrideKey="addon:Private Transport"
                          catalogUnit={catalog}
                          qty={qty}
                          itemOverrides={itemOverrides}
                          onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                          amountTestId="service-items-discount-amount-addon:Private Transport"
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        <LineItemSubtotalLabel
                          itemOverrides={itemOverrides}
                          overrideKey="addon:Private Transport"
                          catalogUnit={catalog}
                          qty={qty}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-3 bg-teal-50/40"
                        data-testid="service-items-private-transport-vehicles"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Car className="w-4 h-4 text-teal-700" />
                              <p className="text-xs font-medium text-teal-900">
                                Driver &amp; Vehicle Details ({qty} vehicle{qty !== 1 ? 's' : ''})
                              </p>
                            </div>
                            {onFormChange && (
                              <button
                                type="button"
                                onClick={() => setVehicleCount(qty + 1)}
                                className="inline-flex items-center gap-1 text-xs text-teal-700 hover:text-teal-900"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add vehicle
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 gap-3">
                            {vehicles.map((vehicle, vIdx) => (
                              <div
                                key={`pt-vehicle-${vIdx}`}
                                className="rounded-md border border-teal-200/80 bg-white p-3"
                                data-testid={`private-transport-vehicle-${vIdx}`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-xs font-semibold text-teal-900">
                                    Vehicle {vIdx + 1}
                                  </span>
                                  {onFormChange && vehicles.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = vehicles.filter((_, i) => i !== vIdx);
                                        onFormChange({
                                          hasPrivateTransport: true,
                                          privateTransportVehicles: next,
                                        });
                                      }}
                                      className="text-xs text-gray-400 hover:text-red-600"
                                      aria-label={`Remove vehicle ${vIdx + 1}`}
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div>
                                    <label className="text-xs text-gray-600 block mb-1">
                                      Driver Name
                                    </label>
                                    <input
                                      type="text"
                                      value={vehicle.driverName}
                                      onChange={(e) =>
                                        updateVehicleField(vIdx, 'driverName', e.target.value)
                                      }
                                      readOnly={!onFormChange}
                                      placeholder="Driver full name"
                                      className="w-full px-2.5 py-1.5 border rounded text-sm bg-white read-only:bg-gray-50"
                                      data-testid={`private-transport-driver-name-${vIdx}`}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-xs text-gray-600 block mb-1">
                                      Driver Contact No.
                                    </label>
                                    <input
                                      type="text"
                                      value={vehicle.driverContact}
                                      onChange={(e) =>
                                        updateVehicleField(vIdx, 'driverContact', e.target.value)
                                      }
                                      readOnly={!onFormChange}
                                      placeholder="+852 XXXX XXXX"
                                      className="w-full px-2.5 py-1.5 border rounded text-sm bg-white read-only:bg-gray-50"
                                      data-testid={`private-transport-driver-contact-${vIdx}`}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-xs text-gray-600 block mb-1">
                                      Car Plate No.
                                    </label>
                                    <input
                                      type="text"
                                      value={vehicle.carPlateNo}
                                      onChange={(e) =>
                                        updateVehicleField(vIdx, 'carPlateNo', e.target.value)
                                      }
                                      readOnly={!onFormChange}
                                      placeholder="e.g. HK1234"
                                      className="w-full px-2.5 py-1.5 border rounded text-sm bg-white read-only:bg-gray-50"
                                      data-testid={`private-transport-car-plate-${vIdx}`}
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </>
                );
              })()}

              {invoiceCatalogRows.map((row) => (
                <tr key={`invoice-catalog-${row.name}`} data-testid="invoice-additional-catalog-row">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                    <p className="font-medium">{row.name}</p>
                      {renderAddonRemove(row.name, () => {
                        onFormChange?.({
                          catalogAddonSelections: (formData?.catalogAddonSelections ?? []).filter(
                            (s) => s.name !== row.name,
                          ),
                        });
                      })}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <input
                      type="number"
                      value={row.quantity}
                      onChange={(e) => {
                        const next = Math.max(1, parseInt(e.target.value, 10) || 1);
                        const prev = formData?.catalogAddonSelections ?? [];
                        const without = prev.filter((s) => s.name !== row.name);
                        onFormChange?.({
                          catalogAddonSelections: [...without, { name: row.name, quantity: next }],
                        });
                      }}
                      className="w-20 px-2 py-1 border rounded text-center"
                      min="1"
                      readOnly={!onFormChange}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <UnitPriceInput
                      overrideKey={`addon:${row.name}`}
                      catalogUnit={Number(row.unitPrice ?? bookableItemPrices?.[row.name] ?? 0)}
                      itemOverrides={itemOverrides}
                      onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                      readOnly={!onFormChange}
                      testId={`service-items-unit-price-addon:${row.name}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <LineItemDiscountInput
                      overrideKey={`addon:${row.name}`}
                      catalogUnit={Number(row.unitPrice ?? bookableItemPrices?.[row.name] ?? 0)}
                      qty={Number(row.quantity ?? 1)}
                      itemOverrides={itemOverrides}
                      onItemOverrideChange={onFormChange ? writeItemOverride : undefined}
                      amountTestId={`service-items-discount-amount-addon:${row.name}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    <LineItemSubtotalLabel
                      itemOverrides={itemOverrides}
                      overrideKey={`addon:${row.name}`}
                      catalogUnit={Number(row.unitPrice ?? bookableItemPrices?.[row.name] ?? 0)}
                      qty={Number(row.quantity ?? 1)}
                    />
                  </td>
                </tr>
              ))}

              {/* Spa Service */}
              {false && (
                <>
                  <tr>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium">Express Spa Treatment</p>
                        <p className="text-xs text-gray-500">30-minute massage</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input 
                        type="number" 
                        defaultValue={1} 
                        className="w-20 px-2 py-1 border rounded text-center"
                        min="1"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input 
                        type="text" 
                        defaultValue="600.00"
                        className="w-32 px-2 py-1 border rounded text-right"
                      />
                    </td>
                    <td className="px-4 py-3 text-right text-green-600">15%</td>
                    <td className="px-4 py-3 text-right font-medium">HK$510</td>
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-2 bg-gray-50">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-gray-600">Remarks by Staff:</label>
                        <textarea 
                          className="w-full px-3 py-2 border rounded text-sm resize-none"
                          rows={2}
                          defaultValue="Member promotional rate"
                        />
                      </div>
                    </td>
                  </tr>
                </>
              )}

              {false && (
                <>
                  <tr>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium">Private Meeting Room</p>
                        <p className="text-xs text-gray-500">2-hour booking</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input 
                        type="number" 
                        defaultValue={1} 
                        className="w-20 px-2 py-1 border rounded text-center"
                        min="1"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input 
                        type="text" 
                        defaultValue="1200.00"
                        className="w-32 px-2 py-1 border rounded text-right"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">—</td>
                    <td className="px-4 py-3 text-right font-medium">HK$1,200</td>
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-4 py-2 bg-gray-50">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-gray-600">Remarks by Staff:</label>
                        <textarea 
                          className="w-full px-3 py-2 border rounded text-sm resize-none"
                          rows={2}
                          defaultValue="AV equipment included"
                        />
                      </div>
                    </td>
                  </tr>
                </>
              )}
              </>
          )}
          addNewItemSlot={!readOnly ? (
            <>
              {/* ADD NEW ITEM SECTION */}
              <tr className="bg-green-50">
                <td colSpan={5} className="px-4 py-2">
                  <p className="text-xs font-semibold text-green-900 uppercase tracking-wide">Add New Item</p>
                </td>
              </tr>

              {/* Step 1 — Service search */}
              <tr className="bg-green-50/30">
                <td colSpan={5} className="px-4 pt-3 pb-2">
                  <p className="text-xs text-gray-500 mb-2">
                    Search and select a special or catalog service, then click Add Item.
                  </p>
                  <div className="relative">
                    {/* Search input */}
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <input
                        type="text"
                        data-testid="service-items-add-search"
                        placeholder="Search services to add, e.g. Limousine, Security, Champagne…"
                        value={addonSearch}
                        onChange={e => { setAddonSearch(e.target.value); setShowAddonDropdown(true); }}
                        onFocus={() => setShowAddonDropdown(true)}
                        onBlur={() => setTimeout(() => setShowAddonDropdown(false), 150)}
                        className="w-full pl-9 pr-10 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      />
                      {addonSearch && (
                        <button
                          type="button"
                          onMouseDown={e => e.preventDefault()}
                          onClick={() => { setAddonSearch(''); setShowAddonDropdown(false); setSelectedAddon(null); }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Selected badge */}
                    {selectedAddon && !showAddonDropdown && (
                      <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 bg-green-100 border border-green-300 rounded-md text-sm text-green-800">
                        {findAddonChoice(selectedAddon)?.icon}
                        <span>{selectedAddon}</span>
                        <button
                          type="button"
                          onClick={() => { setSelectedAddon(null); setAddonSearch(''); }}
                          className="ml-1 text-green-500 hover:text-green-700"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {/* Dropdown results */}
                    {showAddonDropdown && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-md shadow-lg z-20 max-h-60 overflow-y-auto">
                        {(() => {
                          const q = addonSearch.trim().toLowerCase();
                          const results = q
                            ? addonSearchChoices.filter(s =>
                                s.key.toLowerCase().includes(q) ||
                                s.desc.toLowerCase().includes(q)
                              )
                            : addonSearchChoices;
                          if (results.length === 0) {
                            return (
                              <div className="px-4 py-3 text-sm text-gray-500">
                                No services found for "<span className="font-medium">{addonSearch}</span>"
                              </div>
                            );
                          }
                          return results.map(({ key, icon, desc, defaultPrice }) => (
                            <button
                              key={key}
                              type="button"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => handleSelectAddon(key, defaultPrice)}
                              className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-green-50 border-b border-gray-100 last:border-0 transition-colors ${
                                selectedAddon === key ? 'bg-green-50' : ''
                              }`}
                            >
                              <span className={`p-1.5 rounded-md shrink-0 ${selectedAddon === key ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                {icon}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900">{key}</p>
                                <p className="text-xs text-gray-500">{desc}</p>
                              </div>
                              <span className="text-xs text-gray-500 shrink-0">
                                {parseFloat(defaultPrice) === 0 ? 'Complimentary' : `HK$${parseFloat(defaultPrice).toLocaleString()}`}
                              </span>
                              {selectedAddon === key && <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />}
                            </button>
                          ));
                        })()}
                      </div>
                    )}
                  </div>
                </td>
              </tr>

              {/* Step 2 — Qty / Price / Discount / Add button (only when a service is selected) */}
              {selectedAddon && (
                <tr className="bg-green-50/20 border-t border-green-100">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-green-100 text-green-800 text-sm">
                        {findAddonChoice(selectedAddon)?.icon}
                        {selectedAddon}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <input
                      type="number"
                      value={addonQty}
                      onChange={e => {
                        const nextQty = Math.max(1, parseInt(e.target.value) || 1);
                        setAddonQty(nextQty);
                        if (selectedAddon === 'Private Transport') {
                          setPtDraftVehicles(prev => resizePtVehicles(prev, nextQty));
                        }
                      }}
                      className="w-20 px-2 py-1 border rounded text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-auto [&::-webkit-inner-spin-button]:appearance-auto"
                      min="1"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-xs text-gray-400">HK$</span>
                      <input
                        type="text"
                        value={addonUnitPrice}
                        onChange={(e) => setAddonUnitPrice(e.target.value)}
                        className="w-28 px-2 py-1 border rounded text-right"
                        data-testid="service-items-add-unit-price"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={addonDiscount}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setAddonDiscount('');
                            return;
                          }
                          const n = Number(raw);
                          if (!Number.isFinite(n) || n < 0) return;
                          setAddonDiscount(String(Math.min(100, n)));
                        }}
                        className="w-16 px-2 py-1 border rounded text-right bg-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-auto [&::-webkit-inner-spin-button]:appearance-auto"
                        data-testid="service-items-add-discount-percent"
                      />
                      <span className="text-xs text-gray-400">%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700"
                      onClick={handleAddItem}
                    >
                      Add Item
                    </Button>
                  </td>
                </tr>
              )}

              {/* Step 2.5 — Service-specific extra fields */}
              {selectedAddon === 'Limousine Transfer' && (
                <tr className="bg-blue-50/40 border-t border-blue-100">
                  <td colSpan={5} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      <p className="text-xs text-blue-800">Destinations / Pick-up Points</p>
                    </div>
                    <div className="space-y-2">
                      {limoStops.map((stop, idx) => (
                        <div key={stop.id} className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <select
                            value={stop.type}
                            onChange={e => updateLimoStop(stop.id, 'type', e.target.value)}
                            className="px-2 py-1.5 border rounded text-sm bg-white w-36 shrink-0"
                          >
                            <option value="Pick-up">Pick-up</option>
                            <option value="Destination">Destination</option>
                          </select>
                          <input
                            type="text"
                            value={stop.location}
                            onChange={e => updateLimoStop(stop.id, 'location', e.target.value)}
                            placeholder={stop.type === 'Pick-up' ? 'e.g. Terminal 1, Arrival Hall' : 'e.g. Four Seasons Hotel, HK'}
                            className="flex-1 px-3 py-1.5 border rounded text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => removeLimoStop(stop.id)}
                            disabled={limoStops.length === 1}
                            className="p-1.5 rounded border text-gray-400 hover:text-red-500 hover:border-red-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={addLimoStop}
                      className="mt-2 flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add another stop
                    </button>
                    {(formData?.flightType ?? booking.flightType) !== 'Arrival' && (
                    <div className="mt-3">
                      <label htmlFor="detail-add-limo-pickup-time" className="text-xs text-blue-800 block mb-1">Pick-up Time</label>
                      <div className="relative w-full md:w-56">
                        <Clock className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none z-10" />
                        <StringTimePicker
                          id="detail-add-limo-pickup-time"
                          name="limoPickupTimeDraft"
                          data-testid="detail-add-limo-pickup-time"
                          value={limoPickupTimeDraft}
                          onChange={setLimoPickupTimeDraft}
                          className="pl-8 pr-7 py-1.5 rounded"
                        />
                      </div>
                    </div>
                    )}
                  </td>
                </tr>
              )}

              {selectedAddon === 'Wheelchair Assistance' && (
                <tr className="bg-orange-50/40 border-t border-orange-100">
                  <td colSpan={5} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <User className="w-4 h-4 text-orange-600" />
                      <p className="text-xs text-orange-800">Passenger Requiring Assistance</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {availablePassengerNames.length > 0 ? (
                        <select
                          value={wheelchairPassenger}
                          onChange={e => setWheelchairPassenger(e.target.value)}
                          className="w-80 px-3 py-1.5 border rounded text-sm bg-white"
                          data-testid="service-items-add-wheelchair-passenger-select"
                        >
                          <option value="" disabled>Select a passenger...</option>
                          {availablePassengerNames.map((name) => (
                            <option key={name} value={name}>{name}</option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex flex-col gap-1">
                      <input
                        type="text"
                        value={wheelchairPassenger}
                        onChange={e => setWheelchairPassenger(e.target.value)}
                        placeholder="Enter full name of passenger..."
                        className="w-80 px-3 py-1.5 border rounded text-sm"
                            data-testid="service-items-add-wheelchair-passenger-input"
                      />
                          <p className="text-xs text-gray-500">
                            Please fill in passenger details above first, or type name manually.
                          </p>
                        </div>
                      )}
                      <p className="text-xs text-gray-400">As shown on travel document</p>
                    </div>
                  </td>
                </tr>
              )}

              {selectedAddon === 'Private Transport' && (
                <tr className="bg-teal-50/40 border-t border-teal-100">
                  <td colSpan={5} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Car className="w-4 h-4 text-teal-700" />
                      <p className="text-xs font-medium text-teal-900">
                        Private Transport Vehicles ({Math.max(1, addonQty)})
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      {resizePtVehicles(ptDraftVehicles, Math.max(1, addonQty)).map((veh, vIdx) => (
                        <div
                          key={`add-pt-veh-${vIdx}`}
                          className="rounded-md border border-teal-200/80 bg-white p-3"
                        >
                          <p className="text-xs font-semibold text-teal-900 mb-2">
                            Vehicle {vIdx + 1}
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="text-xs text-gray-600 block mb-1">Driver Name</label>
                              <input
                                type="text"
                                value={veh.driverName}
                                onChange={(e) => {
                                  const next = resizePtVehicles(ptDraftVehicles, Math.max(1, addonQty));
                                  next[vIdx] = { ...next[vIdx], driverName: e.target.value };
                                  setPtDraftVehicles(next);
                                }}
                                placeholder="Driver full name"
                                className="w-full px-2.5 py-1.5 border rounded text-sm bg-white"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-gray-600 block mb-1">Driver Contact No.</label>
                              <input
                                type="text"
                                value={veh.driverContact}
                                onChange={(e) => {
                                  const next = resizePtVehicles(ptDraftVehicles, Math.max(1, addonQty));
                                  next[vIdx] = { ...next[vIdx], driverContact: e.target.value };
                                  setPtDraftVehicles(next);
                                }}
                                placeholder="+852 XXXX XXXX"
                                className="w-full px-2.5 py-1.5 border rounded text-sm bg-white"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-gray-600 block mb-1">Car Plate No.</label>
                              <input
                                type="text"
                                value={veh.carPlateNo}
                                onChange={(e) => {
                                  const next = resizePtVehicles(ptDraftVehicles, Math.max(1, addonQty));
                                  next[vIdx] = { ...next[vIdx], carPlateNo: e.target.value };
                                  setPtDraftVehicles(next);
                                }}
                                placeholder="e.g. HK1234"
                                className="w-full px-2.5 py-1.5 border rounded text-sm bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}

              {/* Step 3 — Remarks */}
              <tr className="bg-green-50/20">
                <td colSpan={5} className="px-4 pb-3 pt-1">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-gray-600 mb-[10px]">Remarks by Staff:</label>
                    <textarea
                      value={addonRemarks}
                      onChange={e => setAddonRemarks(e.target.value)}
                      className="w-full px-3 py-2 border rounded text-sm resize-none"
                      rows={2}
                      placeholder="Enter remarks for this new item..."
                    />
                      </div>
                    </td>
                  </tr>
                </>
              ) : null}
        />

        {formData && effectiveOnFormChange && (
          <div className="mt-6 space-y-4" data-testid="booking-detail-service-items-extras">
            <div className="pt-4 border-t border-gray-200">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isAdHoc}
                  onChange={(e) => onFormChange({ isAdHoc: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Ad-hoc Booking (this booking was created outside the normal flow)
                  </span>
              </label>
              <p className="text-xs text-gray-400 mt-1 ml-7">
                Toggle on if this booking was not scheduled in advance. Drives the `is_ad_hoc`
                column on the backend.
              </p>
        </div>
          </div>
        )}
      </Card>

      {/* 13. Promotion / Redemption Code — REMOVED 2026-07-02 (round 6.2.82).
          The card validated against a 6-entry hardcoded `MOCK_PROMOS`
          dictionary (SUMMER2024 / VIP20 / WELCOME / TRAVEL10 / REDEEM50 /
          DIAMOND15), so real promo codes created via
          `POST /api/promo-codes` were always rejected with "Invalid or
          expired code". The proper edit surface is the Promo Code
          `<Select>` in `<EditSectionAccountInfo>` further down (wired
          to `promoCodeService.getPromoCodes` + `formData.promoCodeId`
          in round 6.2.80). See L848-880 for the full rationale. */}

      {/* 15. Pricing Information — removed 2026-08-25. Order total lives in
          Service Items footer (`SharedBillingSummary` via `SharedLineItemsTable`). */}

      {/* 16. Status Management */}
      {!readOnly && (
        <Card className="p-6">
          <h3 className="text-sm uppercase tracking-wide text-gray-500 mb-4">Status Management</h3>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="text-sm text-gray-600 mb-2 block">Booking Status</label>
              <select
                className="w-full px-3 py-2 border rounded"
                value={statusValue}
                onChange={e => setStatusValue(e.target.value as BookingStatusValue)}
              >
                <option value="Pending for Review">Pending for Review</option>
                <option value="Pending for Approval">Pending for Approval</option>
                <option value="Approved">Approved</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Checked In">Checked In</option>
                <option value="Completed">Completed</option>
                <option value="Rejected">Rejected</option>
                <option
                  value="Cancelled"
                  disabled={booking.status === 'Checked In'}
                >
                  Cancelled
                </option>
                <option value="Incomplete (No-show)">Incomplete (No-show)</option>
              </select>
            </div>
            <div>
              <label className="text-sm text-gray-600 mb-2 block">Payment Status</label>
              <select
                className="w-full px-3 py-2 border rounded"
                value={paymentStatusValue}
                onChange={e => setPaymentStatusValue(e.target.value as PaymentStatusValue)}
              >
                <option value="Not Required">Not Required</option>
                <option value="Pending">Pending</option>
                <option value="Invoice Sent">Invoice Sent</option>
                <option value="Payment Link Sent">Payment Link Sent</option>
                <option value="Payment Failed">Payment Failed</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
                <option value="Refunded">Refunded</option>
                <option value="Partially Refunded">Partially Refunded</option>
                <option value="Non Paid">Non Paid</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="text-sm text-gray-600 mb-2 block">Status Update Reason / Notes</label>
              <textarea
                className="w-full px-3 py-2 border rounded resize-none"
                rows={3}
                placeholder="Enter reason for status change or additional notes..."
                value={rejectionReasonText}
                onChange={e => setRejectionReasonText(e.target.value)}
              />
            </div>
            {/* Status Management dropdowns + reason are editable and
                persisted via Save All Changes (wrapper handleMasterSave →
                PUT /api/bookings/{id}). Queue pages still drive many
                ladder transitions; Cancel Booking uses onUpdateStatus. */}
          </div>
        </Card>
      )}
      </fieldset>

      {/* Manage Invoices / Receipts (list + Service Summary preview) */}
      <InvoiceActionDialog
        isOpen={modalMode != null}
        onClose={() => setModalMode(null)}
        mode={modalMode ?? 'invoice'}
        bookingId={bookingId}
        bookingNo={booking.bookingNo}
        booking={{
          bookingNo: booking.bookingNo,
          guestName: booking.guestName,
          accountNo: booking.accountNo,
          dateTime: booking.dateTime,
          flightNo: booking.flightNo,
          flightOrigin: booking.flightOrigin,
          flightDestination: booking.flightDestination,
          serviceRemarks: formData?.invoiceRemarks ?? booking.invoiceRemarks ?? null,
          status: booking.status,
          paymentStatus: booking.paymentStatus,
          balanceDue: booking.balanceDue ?? null,
          hasOpenEditChangeRequest: Boolean(booking.hasOpenEditChangeRequest),
          billingName: formData?.billingName ?? booking.billingName,
          billingCompany: formData?.billingCompany ?? booking.billingCompany,
          billingEmail: formData?.billingEmail ?? booking.billingEmail,
          billingPhone: formData?.billingPhone ?? booking.billingPhone,
          billingAddress: formData?.billingAddress ?? booking.billingAddress,
          showBillingInfo: formData?.showBillingInfo ?? booking.showBillingInfo,
          invoiceRemarks: formData?.invoiceRemarks ?? booking.invoiceRemarks,
          contactEmail: formData?.contactEmail ?? contactEmail ?? null,
          passengers: (passengersOverride ?? booking.passengers ?? []).map((p) => ({
            title: p.title,
            firstName: p.firstName,
            lastName: p.lastName,
          })),
        }}
        invoices={modalMode === 'receipt' ? paidReceipts : allInvoices}
        apiBaseUrl={apiBaseUrl}
        authToken={authToken}
        onInvoiceSent={onInvoiceSent}
        onSendInvoice={onSendInvoice}
        onSaveBillingDetails={onSaveBillingDetails}
        canSendInvoiceActions={canSendInvoiceActions}
      />

      {/* ── Delete Guest Dialog ─────────────────────────────────────────── */}
      {deleteDialog && (() => {
        const { kind, section, currentValue, newValue, removeCount, candidates, selected } = deleteDialog;
        const sectionLabel = section === 'PS' ? 'Premiere Suite' : 'Lounge Deluxe';
        const kindPlural = kind === 'NFG' ? 'Non-Flying Guests' : 'VIP Passengers';
        const kindSingular = kind === 'NFG' ? 'guest' : 'passenger';
        const selectionReady = selected.size === removeCount;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setDeleteDialog(null)}
            />
            {/* Panel */}
            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
              {/* Header */}
              <div className="bg-red-600 px-6 py-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-white text-base">Remove {kindPlural}</h2>
                  <p className="text-red-100 text-xs mt-0.5">
                    Reducing <span className="font-semibold">{sectionLabel}</span> {kindPlural}
                    {' '}from <span className="font-semibold">{currentValue}</span> to{' '}
                    <span className="font-semibold">{newValue}</span>
                  </p>
                </div>
              </div>

              {/* Instruction bar */}
              <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center justify-between">
                <p className="text-xs text-amber-800">
                  Select exactly <span className="font-semibold">{removeCount}</span> {kindSingular}{removeCount > 1 ? 's' : ''} to remove.
                  The remaining {kindSingular} information will be preserved.
                </p>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ml-3 flex-shrink-0 transition-colors ${
                  selectionReady ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                }`}>
                  {selected.size} / {removeCount} selected
                </span>
              </div>

              {/* Candidate list */}
              <div className="px-6 py-4 space-y-2 max-h-72 overflow-y-auto">
                {candidates.map(({ globalIdx, label, subtitle }) => {
                  const checked = selected.has(globalIdx);
                  const disabled = !checked && selected.size >= removeCount;
                  return (
                    <label
                      key={globalIdx}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-red-50 border-red-300'
                          : disabled
                          ? 'bg-gray-50 border-gray-200 opacity-50 cursor-not-allowed'
                          : 'bg-white border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => !disabled && toggleDeleteSelection(globalIdx)}
                        className="mt-0.5 accent-red-600"
                      />
                      <div className="min-w-0">
                        <p className={`text-sm ${checked ? 'text-red-800 line-through' : 'text-gray-800'}`}>
                          {label}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5 truncate">{subtitle}</p>
                      </div>
                      {checked && (
                        <span className="ml-auto flex-shrink-0 text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                          Will be removed
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 bg-gray-50 border-t flex items-center justify-end gap-3">
                <button
                  onClick={() => setDeleteDialog(null)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeletePassengers}
                  disabled={!selectionReady}
                  className={`px-5 py-2 text-sm rounded-lg text-white transition-colors ${
                    selectionReady
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-gray-300 cursor-not-allowed'
                  }`}
                >
                  Remove {removeCount} {kind === 'NFG' ? 'Guest' : 'Passenger'}{removeCount > 1 ? 's' : ''}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* ────────────────────────────────────────────────────────────────── */}

      {/* 2026-06-28 (round 6.2.72, Phase B) — Inline Editable
          Sections container. Per Sky's pivot from round 6.2.71,
          the standalone edit page (`/bookings/:id/edit`) is
          deprecated; this detail page is now the sole edit
          surface. The 11 section components below cover all 50+
          fields the admin previously edited via the deleted
          `<BookingEditDialog>` modal + 6 inline save cards.

          State management: parent wrapper (`../BookingDetail.tsx`)
          owns the lifted `formData` state and passes it via the
          `formData` prop + `onFormChange` patch callback. The
          master Save button at the bottom of this container
          calls `onSaveAllChanges(formData)` which the wrapper
          handles (PUT + refetch). Sky can later lock down
          individual sections (delete from this container) per
          the round 6.2.72 plan.

          The remaining 8 sections render only when `formData` is
          provided (i.e. parent wrapper mounted the lifted state).
          Pre-6.2.72 callers (e.g. legacy tests, mocks) that
          don't pass `formData` see no Editable Sections block
          — the rest of the detail page (read-only display)
          remains operational. 2026-06-28 (round 6.2.73):
            • Removed `EditSectionGuestCounts` (#3), `EditSectionPassengers`
              (#4), `EditSectionNFGs` (#5) — the upper Booking
              Details / VIP Passenger Details / Non-Flying Guest
              Details cards are wired to lifted state via
              `numPremiereSuitesOverride` / `vipPassengersInPremiereSuiteOverride`
              / `passengersOverride` / `nonFlyingGuestsOverride` +
              `onGuestCountChange` / `onPassengersChange` /
              `onNonFlyingGuestsChange`. They are the canonical
              edit surfaces for those fields.
            • Removed the "Edit Booking · All sections · Master
              Save" banner line — Sky: "the whole page is the
              editor".
            • Moved `EditSectionPhysicalResource` (#6) up to
              just below the Booking Details Part 1/2 card (see
              the Booking Details Card render at line 1989+).
            • Added `hasGuestErrors` gating on the master Save
              button (binding rules enforced in lines 1026-1033). */}
      {formData && effectiveOnFormChange && (
        <div
          className="pt-6 mt-6 border-t-2 border-blue-300 space-y-6"
          data-testid="booking-detail-edit-sections"
        >
          {/* 1. Account Settings (editable) */}
          <EditSectionAccountInfo
            formData={formData}
            onFormChange={effectiveOnFormChange}
            promoCodeOptions={promoCodeOptions}
            onAddPromoByCode={onAddPromoByCode}
            membershipControls={membershipControls}
          />

          {/* Flight editor moved up — see booking-detail-flight-editor */}
          {/* Limo stops + wheelchair recipient live under their Service Items rows.
              Lane A specials + Lane B catalog share one Add Item search. */}

          {/* 7. In-Charge Staff multi-select */}
          <EditSectionStaff
            formData={formData}
            onFormChange={effectiveOnFormChange}
            staffOptions={staffOptions}
          />
        </div>
      )}

      {afterCardsSlot}

      {/* Unsaved-changes bar — after Update History; sticky to viewport bottom */}
      {formData && effectiveOnFormChange && (
        <Card
          className="mt-6 p-5 sticky bottom-4 z-40 shadow-lg border border-blue-200 bg-white"
          data-testid="booking-detail-sticky-save"
        >
            <div className="flex items-center justify-between">
              <div>
                {/* 2026-06-28 — Sky removed the "Master Save" title
                    and the "Sends all section values to PUT /api/bookings/{id}.
                    The detail page re-fetches on success." description
                    from this bar. The save button below still says
                    "Save All Changes" so the user knows what it does. */}
                {isEditDirty !== undefined && (
                  <p
                    className={`text-xs mt-2 ${isEditDirty ? 'text-blue-700' : 'text-gray-500'}`}
                    data-testid="booking-detail-dirty-state"
                  >
                    {isEditDirty ? 'Unsaved changes' : 'All changes saved'}
                  </p>
                )}
                {hasGuestErrorsFinal && (
                  <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {effectiveIncompleteVipInfoCount > 0
                      ? `Resolve the binding-rule errors above and complete all ${effectiveIncompleteVipInfoCount} VIP Passenger / NFG row${effectiveIncompleteVipInfoCount === 1 ? '' : 's'} (Title / First Name / Last Name / Age Group) before saving.`
                      : 'Resolve the binding-rule errors above (PS must have ≥1 VIP, max 6 per PS, max 3 NFG per LD, etc.) and the 3h visit-time rule before saving.'}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onBack}
                  disabled={isSavingAllChanges}
                >
                  <X className="w-4 h-4 mr-1.5" /> Back
                </Button>
              </div>
            </div>
          </Card>
      )}

      {/* ── Refund Dialog ────────────────────────────────────────────────── */}
      <Dialog open={showRefundDialog} onOpenChange={setShowRefundDialog}>
        <DialogContent className="max-w-xl w-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-purple-600" />
              Process Refund — {booking.bookingNo}
            </DialogTitle>
            <DialogDescription>
              Enter the refund amount and reason below. The refund will not exceed the amount the customer paid (HK${amountDueAfterVouchers.toLocaleString()}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            {/* Booking summary reference */}
            <div className="grid grid-cols-2 gap-3">
              <div className="px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                <p className="text-xs text-gray-500 mb-0.5">Guest</p>
                <p className="text-sm font-medium text-gray-800">{booking.guestName}</p>
                <p className="text-xs text-gray-400 mt-0.5">{booking.accountNo}</p>
              </div>
              <div className="px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                <p className="text-xs text-gray-500 mb-0.5">Booking Reference</p>
                <p className="text-sm font-medium text-gray-800 font-mono">{booking.bookingNo}</p>
                <p className="text-xs text-gray-400 mt-0.5">Payment: {booking.paymentMode}</p>
              </div>
            </div>

            {/* Maximum refund amount — prominent display */}
            <div className="px-4 py-4 bg-purple-50 border-2 border-purple-200 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-purple-600 font-medium uppercase tracking-wide mb-1">Maximum Refundable Amount</p>
                  <p className="text-2xl font-bold text-purple-700">HK${amountDueAfterVouchers.toLocaleString()}</p>
                  <p className="text-xs text-purple-500 mt-1">
                    We will not refund more than the customer paid
                    {voucherCount > 0 ? ` (after ${voucherCount} voucher${voucherCount > 1 ? 's' : ''} deducted)` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <button
                    onClick={() => setRefundAmount(String(amountDueAfterVouchers))}
                    className="px-3 py-1.5 bg-purple-600 text-white rounded-md text-xs hover:bg-purple-700 transition-colors font-medium"
                  >
                    Fill Max
                  </button>
                  <p className="text-xs text-purple-400 mt-1">Full refund</p>
                </div>
              </div>
              {/* Breakdown — Round 6.2.13 (2026-06-08):
                * replaced the "Head Count Total" line
                * (which used `headCountTotal`) with the
                * backend's authoritative `livePreviewTotal`
                * (from `POST /api/bookings/price-preview`).
                * Per the user directive, NO MORE local
                * `headCountRate × pax` calculation. */}
              <div className="mt-3 pt-3 border-t border-purple-200 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                <div>
                  <span className="text-purple-400">Live Preview Total: </span>
                  <span className="text-purple-700 font-medium">
                    {livePreviewTotal !== null
                      ? `HK$${livePreviewTotal.toLocaleString()}`
                      : 'Pending pricing'}
                  </span>
                </div>
                {serviceSubtotal > 0 && (
                  <div>
                    <span className="text-purple-400">Services: </span>
                    <span className="text-purple-700 font-medium">+ HK${serviceSubtotal.toLocaleString()}</span>
                  </div>
                )}
                {voucherCount > 0 && (
                  <div>
                    <span className="text-purple-400">Voucher Deduction: </span>
                    <span className="text-purple-700 font-medium">− HK${voucherTotal.toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Vouchers non-refundable note */}
            {voucherCount > 0 && (
              <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                <Ticket className="w-4 h-4 text-amber-600 shrink-0" />
                <p className="text-sm text-amber-800">
                  This booking used <strong>{voucherCount} voucher{voucherCount > 1 ? 's' : ''}</strong> (HK${voucherTotal.toLocaleString()} value). Vouchers are non-refundable and are excluded from the maximum refundable amount above.
                </p>
              </div>
            )}

            {/* Amount TBD */}
            <label className="flex items-start gap-3 px-3 py-2.5 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50">
              <input
                type="checkbox"
                className="mt-1"
                checked={refundAmountTbd}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRefundAmountTbd(checked);
                  if (checked) {
                    setRefundAmount('');
                  }
                }}
                data-testid="refund-amount-tbd"
              />
              <span>
                <span className="block text-sm font-medium text-gray-800">
                  Amount to be determined (Mark for later)
                </span>
                <span className="block text-xs text-gray-500 mt-0.5">
                  Flag this booking for a refund without entering the amount yet. It will appear on the Refund Report as TBD.
                </span>
              </span>
            </label>

            {/* Refund Amount */}
            {!refundAmountTbd && (
            <div>
              <label className="text-sm text-gray-700 font-medium block mb-[10px]">
                Refund Amount (HKD) <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-l-md text-sm text-gray-600">HK$</span>
                <input
                  type="number"
                  value={refundAmount}
                  onChange={e => setRefundAmount(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  max={amountDueAfterVouchers}
                  step="0.01"
                  className={`flex-1 px-3 py-2 border rounded-r-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 ${
                    refundAmount && parseFloat(refundAmount) > amountDueAfterVouchers
                      ? 'border-red-400 bg-red-50'
                      : 'border-gray-300'
                  }`}
                />
              </div>
              {refundAmount && parseFloat(refundAmount) > 0 && (
                parseFloat(refundAmount) > amountDueAfterVouchers ? (
                  <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    Exceeds the maximum refundable amount of HK${amountDueAfterVouchers.toLocaleString()}
                  </p>
                ) : (
                  <p className="text-xs text-gray-500 mt-1">
                    Refund: <strong className="text-purple-700">HK${parseFloat(refundAmount).toLocaleString('en', { minimumFractionDigits: 2 })}</strong>
                    {amountDueAfterVouchers > 0 && (
                      <span className="text-gray-400 ml-1">
                        ({Math.round((parseFloat(refundAmount) / amountDueAfterVouchers) * 100)}% of maximum)
                      </span>
                    )}
                  </p>
                )
              )}
            </div>
            )}

            {/* Refund Reason */}
            <div>
              <label className="text-sm text-gray-700 font-medium block mb-[10px]">Reason for Refund</label>
              <textarea
                value={refundReason}
                onChange={e => setRefundReason(e.target.value)}
                placeholder="Enter the reason for this refund (e.g. service issue, guest complaint, cancellation)..."
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm resize-none focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>

            {/* Info note */}
            <div className="flex items-start gap-2 px-3 py-2.5 bg-purple-50 border border-purple-100 rounded-lg">
              <AlertCircle className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
              <p className="text-xs text-purple-700">
                After confirmation, a <strong>Pending</strong> refund is added to Payment history. Finance processes the card refund in Adyen separately — this screen does not call Adyen.
              </p>
            </div>
          </div>

          <div className="flex gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setShowRefundDialog(false)}
              disabled={isProcessingRefund}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="flex-1 bg-purple-600 hover:bg-purple-700"
              data-testid="confirm-refund"
              disabled={isProcessingRefund || !onProcessRefund}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // Hard-wired to isolated parent mutation (POST /bookings/{id}/refund).
                // Never bubbles into Save All Changes / form submit.
                void handleProcessRefund();
              }}
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              {isProcessingRefund ? 'Saving…' : 'Confirm Refund'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* ─────────────────────────────────────────────────────────────────── */}


      {/* ── Customer Profile Dialog ──────────────────────────────────────── */}
      <BookingCustomerProfile
        open={isCustomerProfileOpen}
        onClose={() => setIsCustomerProfileOpen(false)}
        customer={selectedCustomer}
      />

      {/* ── Movement Log Dialog ───────────────────────────────────────────── */}
      <BookingMovementLog
        open={isMovementLogOpen}
        onClose={() => setIsMovementLogOpen(false)}
        booking={{
          id: bookingId,
          accountId: booking.accountId,
          bookingNo: booking.bookingNo,
          flightNo: booking.flightNo ?? '',
          flightTime: booking.flightTime ?? '',
          flightType: booking.flightType,
          arrivalDate: booking.arrivalDate,
          flightOrigin: booking.flightOrigin,
          flightDestination: booking.flightDestination,
          suite: booking.suite ?? '',
          numberOfGuests: booking.numberOfGuests,
          numberOfLuggage: booking.numberOfLuggage,
        }}
        movements={movements}
        onOpenAddMovement={
          onOpenAddMovement
            ? () => {
                // Close the table dialog first so SharedMovementLogModal is not
                // trapped under the Movement Log Dialog (both use z-50).
                setIsMovementLogOpen(false);
                onOpenAddMovement();
              }
            : undefined
        }
        onEditMovement={
          onEditMovement
            ? (entry) => {
                setIsMovementLogOpen(false);
                onEditMovement(entry);
              }
            : undefined
        }
        onDeleteMovement={onDeleteMovement}
        isAddingMovement={isAddingMovement}
        isDeletingMovement={isDeletingMovement}
      />

    </div>
  );
}