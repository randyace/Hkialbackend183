import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Filter, Download, Eye, Edit2, Trash2, X, Clock, User, AlertCircle, Plane, Car, ShoppingBag, CreditCard, Mail, FileText, CheckCircle, XCircle, RotateCcw, UserCheck, DollarSign, BadgePercent, Building2, Info, Loader2, Gem, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { BirthdayCakeBadge } from '../../../../ui/BirthdayCakeBadge';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { StringDatePicker } from '../../../../ui/CustomDatePicker';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from './ui/pagination';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from './ui/tooltip';
import { BOOKING_STATUS_FILTER_OPTIONS } from '@/lib/bookingStatuses';

function ymdLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Served booking with no Movement Log rows — matches API `movement_log_status=missing`. */
function showMissingMovementLogBadge(booking: {
  status: string;
  dateTime: string;
  hasMovementLogs?: boolean;
}): boolean {
  if (booking.hasMovementLogs) return false;
  if (booking.status === 'Completed' || booking.status === 'Checked In') return true;
  const excluded = new Set([
    'Cancelled',
    'Rejected',
    'Pending for Review',
    'Pending for Approval',
    'No-show',
    'Incomplete (No-show)',
  ]);
  if (excluded.has(booking.status)) return false;
  const raw = booking.dateTime?.trim() ?? '';
  if (!raw) return false;
  const dt = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() < Date.now();
}


interface Booking {
  id: number;
  bookingNo: string;
  guestName: string;
  accountNo: string;
  suite: string;
  dateTime: string;
  flightNo: string;
  flightTime: string;
  flightOrigin?: string;
  flightDestination?: string;
  flightType: 'Arrival' | 'Departure' | 'Transit';
  bookingCategory: 'Agent Booking' | 'Corporate Booking' | 'Individual Booking' | 'Membership Booking' | 'AA Booking';
  status:
    | 'Pending for Review'
    | 'Pending for Approval'
    | 'Approved'
    | 'Confirmed'
    | 'Checked In'
    | 'Completed'
    | 'Rejected'
    | 'Cancelled'
    | 'No-show'
    | 'Incomplete (No-show)';
  paymentStatus:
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
  services: string[];
  amount: string | 'Pending Calculation' | 'Re-calculation' | 'Manual Adjustment';
  numberOfGuests?: number;
  nonFlyingGuests?: number;
  isAdHoc?: boolean;
  /** From API `has_movement_logs` — false when staff still need to fill Movement Log. */
  hasMovementLogs?: boolean;
  hasLimousine?: boolean;
  hasShopping?: boolean;
  cutoffHours?: number;
  accountType?: 'Individual' | 'Corporate' | 'Agency';
  paymentMode?: 'Upfront' | 'On-Credit' | 'Monthly Invoice';
  rejectionReason?: string;
  bookingType: 'Online' | 'Email/Call to HKIAL';
  // Travel Agency discount fields
  agencyName?: string;
  agencyDiscountRate?: number;
  originalAmountValue?: number;
  finalAmountValue?: number;
  /** Round 6.2.137 — membership free PS/LD waiver label for list Amount column. */
  membershipBenefitLabel?: string;
  // 2026-06-25 — PS / LD assignment signals. The Suite
  // column renders "Pending" when neither is assigned, and a
  // small chip (PS / LD count) otherwise. Mirrors the booking
  // detail's assignedSuiteNames / assignedLoungeNames badge
  // pattern but compact (single-chip per kind).
  premiereSuites?: number;
  loungeDeluxeVip?: number;
  loungeDeluxeNonFlying?: number;
  /**
   * 2026-07-15 PR7 — request-type badge under booking no. (New / Edit / Cancel).
   * Set by the parent wrapper from open_change_request / pending ladder status.
   * Optional so mock data and standalone previews stay valid.
   */
  requestType?: 'New' | 'Edit' | 'Cancel';
  /** True when the booking has a pending change request or is in the staff/supervisor approval queue. */
  isUnderApproval?: boolean;
  /**
   * 2026-08-19 — round 6.2.169 task 8 (Cirium flight schedule
   * auto-poll). Number of pending flight changes detected by the
   * Cirium poller. When > 0, the row renders a yellow-dot
   * badge with a tooltip ("1 pending flight change" /
   * "N pending flight changes"). The wrapper populates this
   * from the list endpoint's per-row
   * `pending_flight_changes_count` column; optional so mock
   * data and standalone previews stay valid.
   */
  pendingFlightChangesCount?: number;
  /** Birthday reminder — account or spouse birthday this month or within 3 days. */
  hasUpcomingBirthday?: boolean;
  /** Two-tier cake badge from API (`current_month` | `next_month_soon`). */
  birthdayBadgeStatus?: 'current_month' | 'next_month_soon' | null;
  /** Kind I last write — wrapper formats as `YYYY-MM-DD HH:MM` HKT. */
  updatedAt?: string;
  /** Booking refund workflow status (e.g. due, pending_amount, partial). */
  refundStatus?: string | null;
  /** Outstanding refund amount when known. */
  refundDue?: number | null;
}

// Travel Agency master data with default discount rates
const TRAVEL_AGENCY_DATA = [
  { name: 'Wings Travel Agency',  code: 'TA-WG-001', discountRate: 15 },
  { name: 'EGL Tours',            code: 'TA-EG-001', discountRate: 20 },
  { name: 'Hong Thai Travel',     code: 'TA-HT-001', discountRate: 10 },
  { name: 'Wing On Travel',       code: 'TA-WO-001', discountRate: 12 },
  { name: 'Klook Travel',         code: 'TA-KL-001', discountRate: 8  },
  { name: 'CTrip Hong Kong',      code: 'TA-CT-001', discountRate: 18 },
  { name: 'Jetour Holidays',      code: 'TA-JT-001', discountRate: 5  },
];

const generateMockBookings = (): Booking[] => {
  const names = ['John Smith', 'Mary Johnson', 'David Lee', 'Sarah Chen', 'Robert Wang', 'Emma Wilson', 'Michael Brown', 'Lisa Taylor', 'James Anderson', 'Sophia Martinez'];
  const suites = ['VIP Suite A', 'VIP Suite B', 'Executive Suite', 'Business Suite', 'Premier Suite', 'Open Lounge'];
  const statuses: Booking['status'][] = [
    'Pending for Review',
    'Pending for Approval',
    'Approved',
    'Confirmed',
    'Checked In',
    'Completed',
    'Rejected',
    'Cancelled',
    'Incomplete (No-show)',
  ];
  const paymentStatuses: Booking['paymentStatus'][] = ['Not Required', 'Pending', 'Payment Link Sent', 'Paid', 'Overdue', 'Refunded'];
  const airlines = ['CX', 'BA', 'NH', 'SQ', 'QF', 'EK', 'LH'];
  const origins = ['LHR', 'NRT', 'SIN', 'SYD', 'LAX', 'DXB', 'FRA'];
  const destinations = ['TPE', 'ICN', 'BKK', 'SIN', 'NRT', 'PVG', 'KIX'];
  const accountTypes: Booking['accountType'][] = ['Individual', 'Corporate', 'Agency'];
  const paymentModes: Booking['paymentMode'][] = ['Upfront', 'On-Credit'];
  const flightTypes: Booking['flightType'][] = ['Arrival', 'Departure', 'Transit'];

  const bookings: Booking[] = [];
  for (let i = 1; i <= 48; i++) {
    const date = new Date(2024, 9, 25 + Math.floor(i / 10));
    const hour = 8 + (i % 12);
    const status = statuses[i % statuses.length];
    const paymentMode = paymentModes[i % paymentModes.length];
    const accountType = accountTypes[i % accountTypes.length];
    const flightType = flightTypes[i % flightTypes.length];

    // Booking number prefix based on flight type
    const prefix = flightType === 'Arrival' ? 'A' : flightType === 'Departure' ? 'D' : 'T';
    // Middle part: yyyymmdd
    const dateStr = ymdLocal(date).replace(/-/g, '');
    const bookingNo = `${prefix}-${dateStr}-${String(i + 1).padStart(6, '0')}`;

    // Booking category based on account type
    let bookingCategory: Booking['bookingCategory'];
    if (accountType === 'Agency') {
      bookingCategory = 'Agent Booking';
    } else if (accountType === 'Corporate') {
      bookingCategory = 'Corporate Booking';
    } else {
      // Individual: distribute across Individual, Membership, AA Booking
      const mod = i % 5;
      if (mod === 0 || mod === 1) bookingCategory = 'Individual Booking';
      else if (mod === 2 || mod === 3) bookingCategory = 'Membership Booking';
      else bookingCategory = 'AA Booking';
    }

    // Flight origin/destination based on flightType
    let flightOrigin: string | undefined;
    let flightDestination: string | undefined;
    if (flightType === 'Arrival') {
      flightOrigin = origins[i % origins.length];
      flightDestination = 'HKG';
    } else if (flightType === 'Departure') {
      flightOrigin = 'HKG';
      flightDestination = destinations[i % destinations.length];
    } else {
      // Transit: passing through HKG
      flightOrigin = origins[i % origins.length];
      flightDestination = destinations[(i + 2) % destinations.length];
    }

    // Determine payment status based on booking status and payment mode
    let paymentStatus: Booking['paymentStatus'] = 'Not Required';
    if (paymentMode === 'Upfront') {
      if (status === 'Confirmed') paymentStatus = 'Paid';
      else if (status === 'Approved') paymentStatus = i % 3 === 0 ? 'Payment Link Sent' : 'Pending';
      else if (status === 'Cancelled') {
        if (i % 4 === 0) paymentStatus = 'Refunded';
        else if (i % 3 === 0) paymentStatus = 'Paid';
        else if (i % 5 === 0) paymentStatus = 'Payment Link Sent';
        else paymentStatus = 'Pending';
      }
      else if (status === 'Pending for Approval') paymentStatus = 'Pending';
    }
    
    const services: string[] = [];
    if (i % 3 === 0) services.push('Limousine Transfer');
    if (i % 4 === 0) services.push('In-lounge Shopping');
    if (i % 7 === 0) services.push('Wheelchair Assistance');
    if (i % 9 === 0) services.push('Private Sales');
    
    // Base numeric amount
    const baseAmount = 2500 + (i * 123) % 5000;

    // Determine amount string and agency discount
    let amount: Booking['amount'];
    let agencyName: string | undefined;
    let agencyDiscountRate: number | undefined;
    let originalAmountValue: number | undefined;
    let finalAmountValue: number | undefined;

    if (i % 13 === 0) {
      amount = 'Pending Calculation';
    } else if (i % 17 === 0) {
      amount = 'Re-calculation';
    } else if (i % 19 === 0) {
      amount = 'Manual Adjustment';
    } else {
      if (accountType === 'Agency') {
        // Auto-apply the agency's default discount rate
        const agency = TRAVEL_AGENCY_DATA[i % TRAVEL_AGENCY_DATA.length];
        agencyName = agency.name;
        agencyDiscountRate = agency.discountRate;
        originalAmountValue = baseAmount;
        finalAmountValue = Math.round(baseAmount * (1 - agency.discountRate / 100));
        amount = `HK$${finalAmountValue.toLocaleString()}`;
      } else {
        amount = `HK$${baseAmount.toLocaleString()}`;
      }
    }
    
    bookings.push({
      id: i,
      bookingNo,
      bookingCategory,
      flightType,
      guestName: names[i % names.length],
      accountNo: `ACC-20${23 + (i % 2)}-${String(1000 + i).slice(-4)}`,
      suite: suites[i % suites.length],
      dateTime: `${ymdLocal(date)} ${String(hour).padStart(2, '0')}:${i % 2 === 0 ? '30' : '00'}`,
      flightNo: `${airlines[i % airlines.length]}${String(100 + i * 17).slice(-3)}`,
      flightTime: `${String(hour + 3).padStart(2, '0')}:${i % 2 === 0 ? '45' : '15'}`,
      flightOrigin,
      flightDestination,
      status,
      paymentStatus,
      services,
      amount,
      numberOfGuests: 1 + (i % 4),
      nonFlyingGuests: i % 5 === 0 ? 1 + (i % 2) : 0,
      isAdHoc: i % 8 === 0,
      hasLimousine: i % 3 === 0,
      hasShopping: i % 4 === 0,
      cutoffHours: i % 8 === 0 ? (12 + i % 36) : undefined,
      accountType,
      paymentMode,
      rejectionReason: status === 'Rejected' ? 'Suite not available for requested time slot' : undefined,
      bookingType: i % 2 === 0 ? 'Online' : 'Email/Call to HKIAL',
      agencyName,
      agencyDiscountRate,
      originalAmountValue,
      finalAmountValue,
    });
  }

  // ── Add explicit "Confirmed + Paid" bookings so they appear on page 1 ────────
  // These are pushed at high IDs so they sort to the top (descending order).
  const paidBookings: Booking[] = [
    {
      id: 55, bookingNo: 'D-20261015-000055', guestName: 'Catherine Wong', accountNo: 'ACC-2024-0055',
      suite: 'VIP Suite A', dateTime: '2026-10-15 10:30', flightNo: 'CX101', flightTime: '13:45',
      flightOrigin: 'HKG', flightDestination: 'NRT', flightType: 'Departure',
      bookingCategory: 'Individual Booking', status: 'Confirmed', paymentStatus: 'Paid',
      services: ['Limousine Transfer'], amount: 'HK$5,400', numberOfGuests: 3, nonFlyingGuests: 0,
      isAdHoc: false, hasLimousine: true, hasShopping: false, accountType: 'Individual',
      paymentMode: 'Upfront', bookingType: 'Online', originalAmountValue: 5400, finalAmountValue: 5400,
    },
    {
      id: 54, bookingNo: 'A-20261014-000054', guestName: 'Thomas Hughes', accountNo: 'ACC-2023-0054',
      suite: 'Executive Suite', dateTime: '2026-10-14 09:00', flightNo: 'BA027', flightTime: '12:15',
      flightOrigin: 'LHR', flightDestination: 'HKG', flightType: 'Arrival',
      bookingCategory: 'Membership Booking', status: 'Confirmed', paymentStatus: 'Paid',
      services: ['In-lounge Shopping'], amount: 'HK$3,800', numberOfGuests: 2, nonFlyingGuests: 0,
      isAdHoc: false, hasLimousine: false, hasShopping: true, accountType: 'Individual',
      paymentMode: 'Upfront', bookingType: 'Online', originalAmountValue: 3800, finalAmountValue: 3800,
    },
    {
      id: 53, bookingNo: 'T-20261013-000053', guestName: 'HSBC Group', accountNo: 'ACC-2023-0004',
      suite: 'Business Suite', dateTime: '2026-10-13 14:30', flightNo: 'SQ001', flightTime: '17:45',
      flightOrigin: 'SIN', flightDestination: 'NRT', flightType: 'Transit',
      bookingCategory: 'Corporate Booking', status: 'Confirmed', paymentStatus: 'Paid',
      services: ['Limousine Transfer', 'In-lounge Shopping'], amount: 'HK$8,700', numberOfGuests: 4, nonFlyingGuests: 1,
      isAdHoc: false, hasLimousine: true, hasShopping: true, accountType: 'Corporate',
      paymentMode: 'Upfront', bookingType: 'Email/Call to HKIAL', originalAmountValue: 8700, finalAmountValue: 8700,
    },
    {
      id: 52, bookingNo: 'D-20261012-000052', guestName: 'Helen Yuen', accountNo: 'ACC-2024-0052',
      suite: 'Premier Suite', dateTime: '2026-10-12 11:00', flightNo: 'QF108', flightTime: '14:30',
      flightOrigin: 'HKG', flightDestination: 'SYD', flightType: 'Departure',
      bookingCategory: 'AA Booking', status: 'Confirmed', paymentStatus: 'Paid',
      services: [], amount: 'HK$2,400', numberOfGuests: 2, nonFlyingGuests: 0,
      isAdHoc: false, hasLimousine: false, hasShopping: false, accountType: 'Individual',
      paymentMode: 'Upfront', bookingType: 'Online', originalAmountValue: 2400, finalAmountValue: 2400,
    },
    {
      id: 51, bookingNo: 'A-20261011-000051', guestName: 'EGL Tours Ltd', accountNo: 'ACC-2023-0005',
      suite: 'Open Lounge', dateTime: '2026-10-11 08:30', flightNo: 'EK384', flightTime: '11:15',
      flightOrigin: 'DXB', flightDestination: 'HKG', flightType: 'Arrival',
      bookingCategory: 'Agent Booking', status: 'Confirmed', paymentStatus: 'Paid',
      services: ['Limousine Transfer'], amount: 'HK$4,590',
      numberOfGuests: 3, nonFlyingGuests: 0, isAdHoc: false, hasLimousine: true, hasShopping: false,
      accountType: 'Agency', paymentMode: 'Upfront', bookingType: 'Email/Call to HKIAL',
      agencyName: 'EGL Tours', agencyDiscountRate: 20, originalAmountValue: 5738, finalAmountValue: 4590,
    },
  ];
  bookings.push(...paidBookings);

  return bookings;
};

const MOCK_BOOKINGS: Booking[] = generateMockBookings();

export interface BookingManagementProps {
  // Data
  bookings?: Booking[];
  isLoading?: boolean;
  loading?: boolean;
  error?: string | null;
  // Filter state
  searchTerm?: string;
  statusFilter?: string;
  paymentStatusFilter?: string;
  refundStatusFilter?: string;
  bookingCategoryFilter?: string;
  /** All | Missing Logs | Logs Completed — API `movement_log_status`. */
  movementLogFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  // Pagination
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  itemsPerPage?: number;
  startIndex?: number;
  endIndex?: number;
  paginationModel?: number[];
  // UI state
  deletingBookingId?: number | null;
  showDemoInfo?: boolean;
  // Callbacks
  onViewDetail?: (bookingId: number) => void;
  onEditBooking?: (bookingId: number) => void;
  onDeleteBooking?: (bookingId: number, bookingNo: string) => void;
  onExportReport?: () => void;
  isExporting?: boolean;
  /** When false, renders Guest Name as plain text instead of linking to `/customers/...`. */
  canViewCustomerProfile?: boolean;
  onSearchTermChange?: (value: string) => void;
  onStatusFilterChange?: (value: string) => void;
  onPaymentStatusFilterChange?: (value: string) => void;
  onRefundStatusFilterChange?: (value: string) => void;
  onBookingCategoryFilterChange?: (value: string) => void;
  onMovementLogFilterChange?: (value: string) => void;
  /** 2026-07-15 PR7 — filter by request type badge (New / Edit / Cancel). */
  requestTypeFilter?: string;
  onRequestTypeFilterChange?: (value: string) => void;
  onDateFromChange?: (value: string) => void;
  onDateToChange?: (value: string) => void;
  sortBy?: string | null;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
  onPageChange?: (page: number) => void;
  onPrevPage?: () => void;
  onNextPage?: () => void;
  onDismissDemoInfo?: () => void;
  // Color helper overrides (parent can supply; falls back to defaults below)
  getStatusColor?: (status: string) => string;
  getPaymentStatusColor?: (status: string) => string;
  getBookingCategoryColor?: (category: string) => string;
  getFlightTypeColor?: (type: string) => string;
}

export function BookingManagement({
  bookings: bookingsProp,
  isLoading,
  loading: loadingProp,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  error,
  searchTerm: searchTermProp,
  statusFilter: statusFilterProp,
  paymentStatusFilter: paymentStatusFilterProp,
  refundStatusFilter: refundStatusFilterProp,
  bookingCategoryFilter: bookingCategoryFilterProp,
  movementLogFilter: movementLogFilterProp,
  requestTypeFilter: requestTypeFilterProp,
  dateFrom: dateFromProp,
  dateTo: dateToProp,
  currentPage: currentPageProp,
  totalPages: totalPagesProp,
  totalCount: totalCountProp,
  itemsPerPage: itemsPerPageProp,
  startIndex: startIndexProp,
  endIndex: endIndexProp,
  paginationModel: paginationModelProp,
  deletingBookingId: deletingBookingIdProp,
  showDemoInfo: showDemoInfoProp,
  onViewDetail,
  onEditBooking,
  onDeleteBooking,
  onExportReport,
  isExporting = false,
  canViewCustomerProfile = true,
  onSearchTermChange,
  onStatusFilterChange,
  onPaymentStatusFilterChange,
  onRefundStatusFilterChange,
  onBookingCategoryFilterChange,
  onMovementLogFilterChange,
  onRequestTypeFilterChange,
  onDateFromChange,
  onDateToChange,
  sortBy: sortByProp,
  sortDir: sortDirProp,
  onSortChange,
  onPageChange,
  onPrevPage,
  onNextPage,
  onDismissDemoInfo,
  getStatusColor: getStatusColorProp,
  getPaymentStatusColor: getPaymentStatusColorProp,
  getBookingCategoryColor: getBookingCategoryColorProp,
  getFlightTypeColor: getFlightTypeColorProp,
}: BookingManagementProps = {}) {
  const [internalSearchTerm, setInternalSearchTerm] = useState('');
  const [internalStatusFilter, setInternalStatusFilter] = useState('all');
  const [internalPaymentStatusFilter, setInternalPaymentStatusFilter] = useState('all');
  const [internalRefundStatusFilter, setInternalRefundStatusFilter] = useState('all');
  const [internalBookingCategoryFilter, setInternalBookingCategoryFilter] = useState('all');
  const [internalMovementLogFilter, setInternalMovementLogFilter] = useState('all');
  const [internalRequestTypeFilter, setInternalRequestTypeFilter] = useState('all');
  const [internalDateFrom, setInternalDateFrom] = useState('');
  const [internalDateTo, setInternalDateTo] = useState('');
  const [internalCurrentPage, setInternalCurrentPage] = useState(1);
  const [internalShowDemoInfo, setInternalShowDemoInfo] = useState(false);
  const [internalSortBy, setInternalSortBy] = useState<string | null>(null);
  const [internalSortDir, setInternalSortDir] = useState<'asc' | 'desc'>('desc');

  const searchTerm = searchTermProp ?? internalSearchTerm;
  const statusFilter = statusFilterProp ?? internalStatusFilter;
  const paymentStatusFilter = paymentStatusFilterProp ?? internalPaymentStatusFilter;
  const refundStatusFilter = refundStatusFilterProp ?? internalRefundStatusFilter;
  const requestTypeFilter = requestTypeFilterProp ?? internalRequestTypeFilter;
  const bookingCategoryFilter = bookingCategoryFilterProp ?? internalBookingCategoryFilter;
  const movementLogFilter = movementLogFilterProp ?? internalMovementLogFilter;
  const dateFrom = dateFromProp ?? internalDateFrom;
  const dateTo = dateToProp ?? internalDateTo;
  const currentPage = currentPageProp ?? internalCurrentPage;
  const showDemoInfo = showDemoInfoProp ?? internalShowDemoInfo;
  const sortBy = sortByProp !== undefined ? sortByProp : internalSortBy;
  const sortDir = sortDirProp ?? internalSortDir;
  const loading = loadingProp ?? isLoading ?? false;
  const deletingBookingId = deletingBookingIdProp ?? null;

  const setSearchTerm = onSearchTermChange ?? setInternalSearchTerm;
  const setStatusFilter = onStatusFilterChange ?? setInternalStatusFilter;
  const setPaymentStatusFilter = onPaymentStatusFilterChange ?? setInternalPaymentStatusFilter;
  const setRefundStatusFilter = onRefundStatusFilterChange ?? setInternalRefundStatusFilter;
  const setBookingCategoryFilter = onBookingCategoryFilterChange ?? setInternalBookingCategoryFilter;
  const setMovementLogFilter = onMovementLogFilterChange ?? setInternalMovementLogFilter;
  const setRequestTypeFilter = onRequestTypeFilterChange ?? setInternalRequestTypeFilter;
  const setDateFrom = onDateFromChange ?? setInternalDateFrom;
  const setDateTo = onDateToChange ?? setInternalDateTo;
  const setCurrentPage = onPageChange ?? setInternalCurrentPage;
  const dismissDemoInfo = () => {
    if (onDismissDemoInfo) onDismissDemoInfo();
    else setInternalShowDemoInfo(false);
  };

  const handleHeaderSort = (field: string) => {
    if (onSortChange) {
      onSortChange(field);
      return;
    }
    if (internalSortBy === field) {
      setInternalSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setInternalSortBy(field);
      setInternalSortDir('asc');
    }
    setCurrentPage(1);
  };

  const itemsPerPage = itemsPerPageProp ?? 10;
  const isServerPaginated = currentPageProp !== undefined;

  const bookings: Booking[] = bookingsProp !== undefined ? bookingsProp : MOCK_BOOKINGS;

  const getStatusColor = (status: string) => {
    if (getStatusColorProp) return getStatusColorProp(status);
    const colors: Record<string, string> = {
      'Pending for Review': 'bg-yellow-100 text-yellow-800 border border-yellow-200',
      'Pending for Approval': 'bg-blue-100 text-blue-800 border border-blue-200',
      'Approved': 'bg-green-100 text-green-800 border border-green-200',
      'Confirmed': 'bg-green-100 text-green-800 border border-green-200',
      'Checked In': 'bg-teal-100 text-teal-800 border border-teal-200',
      'Completed': 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      'Rejected': 'bg-red-100 text-red-800 border border-red-200',
      'Cancelled': 'bg-gray-100 text-gray-800 border border-gray-200',
      'No-show': 'bg-orange-100 text-orange-800 border border-orange-200',
      'Incomplete (No-show)': 'bg-orange-100 text-orange-800 border border-orange-200',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  const getPaymentStatusColor = (status: string) => {
    if (getPaymentStatusColorProp) return getPaymentStatusColorProp(status);
    const colors: Record<string, string> = {
      'Not Required': 'bg-gray-100 text-gray-600',
      'Pending': 'bg-yellow-100 text-yellow-700',
      'Invoice Sent': 'bg-amber-100 text-amber-800',
      'Payment Link Sent': 'bg-blue-100 text-blue-700',
      'Payment Failed': 'bg-red-100 text-red-700',
      'Paid': 'bg-green-100 text-green-700',
      'Overdue': 'bg-red-100 text-red-700',
      'Refunded': 'bg-purple-100 text-purple-700',
      'Partially Refunded': 'bg-purple-100 text-purple-700',
      'Non Paid': 'bg-orange-100 text-orange-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  const getBookingCategoryColor = (category: string) => {
    if (getBookingCategoryColorProp) return getBookingCategoryColorProp(category);
    const colors: Record<string, string> = {
      'Agent Booking':      'bg-purple-100 text-purple-700',
      'Corporate Booking':  'bg-blue-100 text-blue-700',
      'Individual Booking': 'bg-teal-100 text-teal-700',
      'Membership Booking': 'bg-indigo-100 text-indigo-700',
      'AA Booking':         'bg-orange-100 text-orange-700',
    };
    return colors[category] || 'bg-gray-100 text-gray-700';
  };

  const getFlightTypeColor = (type: string) => {
    if (getFlightTypeColorProp) return getFlightTypeColorProp(type);
    const colors: Record<string, string> = {
      'Arrival':   'bg-emerald-100 text-emerald-700',
      'Departure': 'bg-rose-100 text-rose-700',
      'Transit':   'bg-sky-100 text-sky-700',
    };
    return colors[type] || 'bg-gray-100 text-gray-700';
  };

  // When the wrapper drives server pagination (`currentPage` prop set),
  // trust API filters — do not re-hide rows via accountType/date/requestType.
  // Standalone/mock mode still applies local filters for preview.
  const filteredBookings = (isServerPaginated
    ? bookings
    : bookings.filter(booking => {
      const matchesSearch = booking.bookingNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           booking.guestName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           booking.accountNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           booking.flightNo.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' || booking.status === statusFilter;
      const matchesPaymentStatus = paymentStatusFilter === 'all' || booking.paymentStatus === paymentStatusFilter;
      const refundActionRequired =
        booking.refundStatus === 'due'
        || booking.refundStatus === 'pending_amount'
        || booking.refundStatus === 'partial'
        || (Number(booking.refundDue) || 0) > 0;
      const matchesRefundStatus =
        refundStatusFilter === 'all'
        || (refundStatusFilter === 'action_required' && refundActionRequired)
        || (refundStatusFilter === 'no_action_required' && !refundActionRequired);

      let matchesBookingCategory = true;
      if (bookingCategoryFilter !== 'all') {
        if (bookingCategoryFilter === 'Agent Booking') {
          matchesBookingCategory = booking.accountType === 'Agency';
        } else if (bookingCategoryFilter === 'Corporate Booking') {
          matchesBookingCategory = booking.accountType === 'Corporate';
        } else if (bookingCategoryFilter === 'Individual Booking') {
          matchesBookingCategory = booking.accountType === 'Individual';
        }
      }

      const matchesDateRange = !dateFrom || !dateTo || (new Date(booking.dateTime.split(' ')[0]) >= new Date(dateFrom) && new Date(booking.dateTime.split(' ')[0]) <= new Date(dateTo));
      const matchesRequestType =
        requestTypeFilter === 'all' || booking.requestType === requestTypeFilter;
      return matchesSearch && matchesStatus && matchesPaymentStatus && matchesRefundStatus && matchesBookingCategory && matchesDateRange && matchesRequestType;
    })
  );

  const parseNumericAmount = (b: Booking): number => {
    if (typeof b.finalAmountValue === 'number' && Number.isFinite(b.finalAmountValue)) {
      return b.finalAmountValue;
    }
    const n = Number(String(b.amount ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : -1;
  };

  const sortedBookings = isServerPaginated
    ? filteredBookings
    : filteredBookings.slice().sort((a, b) => {
        if (!sortBy) return b.id - a.id;
        const mult = sortDir === 'asc' ? 1 : -1;
        let cmp = 0;
        switch (sortBy) {
          case 'booking_no':
            cmp = a.bookingNo.localeCompare(b.bookingNo);
            break;
          case 'guest_name':
            cmp = a.guestName.localeCompare(b.guestName);
            break;
          case 'suite': {
            const psA = a.premiereSuites ?? 0;
            const psB = b.premiereSuites ?? 0;
            cmp = psA - psB;
            if (cmp === 0) {
              const ldA = (a.loungeDeluxeVip ?? 0) + (a.loungeDeluxeNonFlying ?? 0);
              const ldB = (b.loungeDeluxeVip ?? 0) + (b.loungeDeluxeNonFlying ?? 0);
              cmp = ldA - ldB;
            }
            break;
          }
          case 'flight_info': {
            const dateA = a.dateTime.split(' ')[0] || '';
            const dateB = b.dateTime.split(' ')[0] || '';
            cmp = dateA.localeCompare(dateB);
            if (cmp === 0) {
              cmp = (a.flightTime || '').localeCompare(b.flightTime || '');
            }
            break;
          }
          case 'guests':
            cmp = (a.numberOfGuests ?? 0) - (b.numberOfGuests ?? 0);
            if (cmp === 0) {
              cmp = (a.nonFlyingGuests ?? 0) - (b.nonFlyingGuests ?? 0);
            }
            break;
          case 'services': {
            const sA = (a.hasLimousine ? 1 : 0) + (a.hasShopping ? 1 : 0);
            const sB = (b.hasLimousine ? 1 : 0) + (b.hasShopping ? 1 : 0);
            cmp = sA - sB;
            break;
          }
          case 'status':
            cmp = a.status.localeCompare(b.status);
            break;
          case 'payment':
            cmp = a.paymentStatus.localeCompare(b.paymentStatus);
            break;
          case 'amount':
            cmp = parseNumericAmount(a) - parseNumericAmount(b);
            break;
          case 'updated_at':
            cmp = (a.updatedAt || '').localeCompare(b.updatedAt || '');
            break;
          default:
            return b.id - a.id;
        }
        return cmp !== 0 ? cmp * mult : b.id - a.id;
      });

  const localTotalPages = Math.ceil(sortedBookings.length / itemsPerPage);
  const localStartIndex = (currentPage - 1) * itemsPerPage;
  const localEndIndex = localStartIndex + itemsPerPage;
  const totalPages = totalPagesProp ?? localTotalPages;
  const totalCount = totalCountProp ?? sortedBookings.length;
  const startIndex = startIndexProp ?? localStartIndex;
  const endIndex = endIndexProp ?? localEndIndex;
  const paginatedBookings = isServerPaginated
    ? sortedBookings
    : sortedBookings.slice(localStartIndex, localEndIndex);

  const renderPagination = () => {
    const pages: number[] = [];
    const maxVisiblePages = 5;

    if (paginationModelProp) {
      pages.push(...paginationModelProp);
    } else if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, -1, totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, -1, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, -1, currentPage - 1, currentPage, currentPage + 1, -2, totalPages);
      }
    }

    return (
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={() => {
                if (onPrevPage) onPrevPage();
                else setCurrentPage(Math.max(1, currentPage - 1));
              }}
              className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
            />
          </PaginationItem>
          {pages.map((page, index) => {
            if (page === -1 || page === -2) {
              return (
                <PaginationItem key={`ellipsis-${index}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              );
            }
            return (
              <PaginationItem key={page}>
                <PaginationLink
                  onClick={() => setCurrentPage(page)}
                  isActive={currentPage === page}
                  className="cursor-pointer"
                >
                  {page}
                </PaginationLink>
              </PaginationItem>
            );
          })}
          <PaginationItem>
            <PaginationNext
              onClick={() => {
                if (onNextPage) onNextPage();
                else setCurrentPage(Math.min(totalPages, currentPage + 1));
              }}
              className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1>Booking Management</h1>
          <p className="text-gray-600">Manage and review all lounge bookings</p>
        </div>
        <div className="flex items-center gap-2">
          {loading && <span className="text-xs text-gray-500">Refreshing…</span>}
          {(onExportReport || bookingsProp === undefined) && (
            <Button
              onClick={onExportReport}
              disabled={isExporting || !onExportReport}
              data-testid="booking-management-export-report"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              {isExporting ? 'Exporting...' : 'Export Report'}
            </Button>
          )}
        </div>
      </div>

      {/* ── Client Demo Info Banner ─────────────────────────────────────────── */}
      {showDemoInfo && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <div className="flex items-start gap-3">
            <BadgePercent className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-green-800 mb-1 flex items-center gap-2">
                Agency Auto-Discount — Sample Demonstration
                <span className="text-xs font-normal bg-green-200 text-green-800 px-2 py-0.5 rounded-full">For Client Review</span>
              </p>
              <p className="text-sm text-green-700 mb-3">
                Bookings made under an Agency account automatically apply the agency's pre-configured default discount rate.
                The <strong>Amount column</strong> below shows the original price (struck through) and the discounted final amount with a badge.
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {[
                  { agency: 'Wings Travel Agency',  code: 'TA-WG-001', rate: 15 },
                  { agency: 'EGL Tours',            code: 'TA-EG-001', rate: 20 },
                  { agency: 'CTrip Hong Kong',      code: 'TA-CT-001', rate: 18 },
                  { agency: 'Wing On Travel',       code: 'TA-WO-001', rate: 12 },
                ].map(a => (
                  <div key={a.code} className="bg-white border border-green-200 rounded-md px-3 py-2">
                    <div className="flex items-center gap-1 mb-1">
                      <Building2 className="w-3 h-3 text-green-600" />
                      <span className="font-medium text-green-900 truncate">{a.agency}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">{a.code}</span>
                      <span className="bg-green-100 text-green-800 px-1.5 py-0.5 rounded font-semibold">{a.rate}% off</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-green-600 mt-3 flex items-center gap-1">
                <Info className="w-3 h-3" />
                Filter by <strong>"Agent Booking"</strong> in the Booking Category dropdown to see only Agency bookings with auto-discounts.
              </p>
            </div>
            <button
              onClick={dismissDemoInfo}
              className="text-green-600 hover:text-green-800 flex-shrink-0 ml-2"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search by booking number, guest name, account number, or flight number..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-4">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-56">
                <SelectValue placeholder="Booking Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Booking Status</SelectItem>
                {BOOKING_STATUS_FILTER_OPTIONS.map((option) => (
                  <SelectItem key={option.wire} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={paymentStatusFilter} onValueChange={setPaymentStatusFilter}>
              <SelectTrigger className="w-full md:w-56">
                <SelectValue placeholder="Payment Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Payment Status</SelectItem>
                <SelectItem value="Not Required">Not Required</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Invoice Sent">Invoice Sent</SelectItem>
                <SelectItem value="Payment Link Sent">Payment Link Sent</SelectItem>
                <SelectItem value="Payment Failed">Payment Failed</SelectItem>
                <SelectItem value="Paid">Paid</SelectItem>
                <SelectItem value="Overdue">Overdue</SelectItem>
                <SelectItem value="Refunded">Refunded</SelectItem>
                <SelectItem value="Partially Refunded">Partially Refunded</SelectItem>
                <SelectItem value="Non Paid">Non Paid</SelectItem>
              </SelectContent>
            </Select>
            <Select value={refundStatusFilter} onValueChange={setRefundStatusFilter}>
              <SelectTrigger className="w-full md:w-56" data-testid="refund-status-filter">
                <SelectValue placeholder="Refund Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Refund Status</SelectItem>
                <SelectItem value="action_required">Action Required</SelectItem>
                <SelectItem value="no_action_required">No action required</SelectItem>
              </SelectContent>
            </Select>
            <Select value={bookingCategoryFilter} onValueChange={setBookingCategoryFilter}>
              <SelectTrigger className="w-full md:w-56">
                <SelectValue placeholder="Booking Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Booking Category</SelectItem>
                <SelectItem value="Agent Booking">Agent Booking</SelectItem>
                <SelectItem value="Corporate Booking">Corporate Booking</SelectItem>
                <SelectItem value="Individual Booking">Individual Booking</SelectItem>
                <SelectItem value="Membership Booking">Membership Booking</SelectItem>
                <SelectItem value="AA Booking">AA Booking</SelectItem>
              </SelectContent>
            </Select>
            <Select value={movementLogFilter} onValueChange={setMovementLogFilter}>
              <SelectTrigger className="w-full md:w-56" data-testid="movement-log-filter">
                <SelectValue placeholder="Movement Log" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Movement Logs</SelectItem>
                <SelectItem value="missing">Missing Logs</SelectItem>
                <SelectItem value="completed">Logs Completed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={requestTypeFilter} onValueChange={setRequestTypeFilter}>
              <SelectTrigger className="w-full md:w-48" data-testid="request-type-filter">
                <SelectValue placeholder="Request Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Request Types</SelectItem>
                <SelectItem value="New">New</SelectItem>
                <SelectItem value="Edit">Edit</SelectItem>
                <SelectItem value="Cancel">Cancel</SelectItem>
              </SelectContent>
            </Select>
            <StringDatePicker
              value={dateFrom}
              onChange={setDateFrom}
              className="flex-1"
            />
            <StringDatePicker
              value={dateTo}
              onChange={setDateTo}
              className="flex-1"
            />
          </div>
        </div>
      </Card>

      {/* Bookings Table */}
      <Card>
        <div className="p-4 border-b flex items-center justify-between">
          <div className="text-sm text-gray-500">
            Showing {startIndex + 1}-{Math.min(endIndex, totalCount)} of {totalCount} bookings
          </div>
          <div>
            {renderPagination()}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                {([
                  { key: 'booking_no', label: 'Booking No.' },
                  { key: 'guest_name', label: 'Guest Name' },
                  { key: 'suite', label: 'Suite' },
                  { key: 'flight_info', label: 'Flight Info' },
                  { key: 'guests', label: 'Guests' },
                  { key: 'services', label: 'Services' },
                  { key: 'status', label: 'Status' },
                  { key: 'payment', label: 'Payment' },
                  { key: 'amount', label: 'Amount' },
                  { key: 'updated_at', label: 'Updated At' },
                ] as const).map((col) => {
                  const isActive = sortBy === col.key;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={isActive ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className="px-6 py-3 text-left text-xs text-gray-500 uppercase tracking-wider select-none"
                    >
                      <button
                        type="button"
                        onClick={() => handleHeaderSort(col.key)}
                        data-testid={`bookings-sort-${col.key}`}
                        className={`inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-gray-900 transition-colors cursor-pointer ${
                          isActive ? 'text-gray-900 font-semibold' : 'text-gray-500 font-medium'
                        }`}
                      >
                        <span>{col.label}</span>
                        {isActive ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-gray-900 shrink-0" aria-hidden />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-gray-900 shrink-0" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 text-gray-400 shrink-0" aria-hidden />
                        )}
                      </button>
                    </th>
                  );
                })}
                <th className="px-6 py-3 text-right text-xs text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedBookings.map((booking) => (
                <tr key={booking.id} className={`hover:bg-gray-50 ${booking.isAdHoc ? 'bg-amber-50' : ''}`}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="flex items-start gap-2">
                      {booking.isAdHoc && (
                        <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" title="Ad-hoc booking (<48hrs)" />
                      )}
                      <div>
                        {/* 2026-08-19 — round 6.2.169 task 8 (Cirium flight
                            poll). Yellow-dot badge inline with the booking
                            no. when the wrapper populates
                            `pendingFlightChangesCount > 0`. The wrapper
                            reads the per-row `pending_flight_changes_count`
                            column from the list endpoint. Tooltip text
                            pluralizes the count. */}
                        {booking.pendingFlightChangesCount !== undefined &&
                          booking.pendingFlightChangesCount > 0 && (
                            <span
                              data-testid={`bookings-list-row-${booking.id}-pending-badge`}
                              className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1.5 align-middle"
                              title={`${booking.pendingFlightChangesCount} pending flight change${booking.pendingFlightChangesCount === 1 ? '' : 's'}`}
                            />
                          )}
                        {(onEditBooking || onViewDetail) ? (
                          <Link
                            to={`/bookings/${booking.id}`}
                            data-testid={`booking-no-link-${booking.id}`}
                            className="font-mono text-base font-semibold text-blue-600 hover:text-blue-800 hover:underline text-left"
                            title="View Booking"
                          >
                            {booking.bookingNo}
                          </Link>
                        ) : (
                          <div className="font-mono text-base font-semibold text-gray-900">{booking.bookingNo}</div>
                        )}
                        {/* PR7 — New / Edit / Cancel request-type badge (matches approval queue) */}
                        {booking.requestType && (
                          <div className="mt-1">
                            <span
                              data-testid={`request-type-badge-${booking.id}`}
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${
                                booking.requestType === 'New'
                                  ? 'bg-green-100 text-green-800 border-green-200'
                                  : booking.requestType === 'Edit'
                                    ? 'bg-orange-100 text-orange-800 border-orange-200'
                                    : 'bg-red-100 text-red-800 border-red-200'
                              }`}
                            >
                              {booking.requestType}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs ${getFlightTypeColor(booking.flightType)}`}>
                            {booking.flightType}
                          </span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs ${getBookingCategoryColor(booking.bookingCategory)}`}>
                            {booking.bookingCategory}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="inline-flex items-center gap-1.5">
                      {canViewCustomerProfile ? (
                        <Link
                          to={`/customers/${encodeURIComponent(booking.accountNo)}`}
                          data-testid={`guest-name-link-${booking.id}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                          title="View Customer"
                        >
                          {booking.guestName}
                        </Link>
                      ) : (
                        <span
                          data-testid={`guest-name-text-${booking.id}`}
                          className="text-gray-900 font-medium"
                        >
                          {booking.guestName}
                        </span>
                      )}
                      <BirthdayCakeBadge
                        status={booking.birthdayBadgeStatus}
                        hasUpcomingBirthday={booking.hasUpcomingBirthday}
                      />
                    </div>
                    <div className="text-xs text-gray-500">{booking.accountNo}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {(() => {
                      const psCount = booking.premiereSuites ?? 0;
                      const ldCount = (booking.loungeDeluxeVip ?? 0) + (booking.loungeDeluxeNonFlying ?? 0);
                      if (psCount === 0 && ldCount === 0) {
                        return (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200">
                            Pending
                          </span>
                        );
                      }
                      return (
                        <div className="flex gap-1 items-center">
                          {psCount > 0 && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800 border border-purple-200"
                              title={`${psCount} Premiere Suite${psCount === 1 ? '' : 's'}`}
                            >
                              PS {psCount}
                            </span>
                          )}
                          {ldCount > 0 && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 border border-blue-200"
                              title={`${ldCount} Lounge Deluxe entr${ldCount === 1 ? 'y' : 'ies'}`}
                            >
                              LD {ldCount}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="text-xs text-gray-500 mb-1">{booking.dateTime.split(' ')[0]}</div>
                    <div className="flex items-center gap-1">
                      <Plane className="w-3 h-3 text-gray-400" />
                      {booking.flightNo}
                    </div>
                    <div className="text-gray-600">{booking.flightTime}</div>
                    {(booking.flightOrigin || booking.flightDestination) && (
                      <div className="text-xs text-gray-500">
                        {booking.flightOrigin || '—'} → {booking.flightDestination || '—'}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div>{booking.numberOfGuests} pax</div>
                    {booking.nonFlyingGuests! > 0 && (
                      <div className="text-xs text-gray-600">{booking.nonFlyingGuests} non-flying</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex gap-1">
                      {booking.hasLimousine && (
                        <Car className="w-4 h-4 text-purple-600" title="Limousine Transfer" />
                      )}
                      {booking.hasShopping && (
                        <ShoppingBag className="w-4 h-4 text-green-600" title="In-lounge Shopping" />
                      )}
                      {!booking.hasLimousine && !booking.hasShopping && (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <Badge className={getStatusColor(booking.status)}>
                        {booking.status}
                      </Badge>
                      {(booking.isUnderApproval
                        ?? (
                          Boolean(booking.requestType)
                          || booking.status === 'Pending for Review'
                          || booking.status === 'Pending for Approval'
                        )) && (
                        <span
                          data-testid={`bookings-list-row-${booking.id}-under-approval`}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 text-[10px] font-medium"
                          title="This booking is currently awaiting staff or supervisor approval."
                        >
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          This booking is under approval
                        </span>
                      )}
                      {showMissingMovementLogBadge(booking) && (
                        <span
                          data-testid={`bookings-list-row-${booking.id}-missing-movement-log`}
                          className="inline-flex items-center gap-1 rounded-full bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 text-[10px] font-medium"
                          title="Movement log has not been filled out yet."
                        >
                          <AlertCircle className="w-3 h-3 flex-shrink-0" />
                          Missing Movement Log
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Badge className={getPaymentStatusColor(booking.paymentStatus)}>
                      {booking.paymentStatus}
                    </Badge>
                    <div className="text-xs text-gray-500 mt-1">{booking.paymentMode}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {(booking.agencyDiscountRate || booking.membershipBenefitLabel)
                      && booking.originalAmountValue != null
                      && booking.finalAmountValue != null
                      && booking.originalAmountValue > booking.finalAmountValue ? (
                      <div className="space-y-0.5">
                        <p className="text-gray-400 line-through text-xs leading-tight">
                          HK${booking.originalAmountValue.toLocaleString()}
                        </p>
                        <p className="text-green-700 font-medium">{booking.amount}</p>
                        {booking.agencyDiscountRate ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-100 text-green-700 text-xs">
                            <BadgePercent className="w-3 h-3" />
                            {booking.agencyDiscountRate}% off
                          </span>
                        ) : null}
                        {booking.membershipBenefitLabel ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span
                                className="inline-flex items-center justify-center rounded bg-indigo-100 text-indigo-700 p-1 cursor-help"
                                aria-label={booking.membershipBenefitLabel}
                              >
                                <Gem className="w-3 h-3" aria-hidden />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              sideOffset={6}
                              className="max-w-xs text-left leading-snug"
                            >
                              {booking.membershipBenefitLabel}
                            </TooltipContent>
                          </Tooltip>
                        ) : null}
                        {booking.agencyName && (
                          <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3" />{booking.agencyName}
                          </p>
                        )}
                        {(booking.refundStatus === 'due'
                          || booking.refundStatus === 'pending_amount'
                          || booking.refundStatus === 'partial'
                          || (Number(booking.refundDue) || 0) > 0) && (
                          <div className="text-red-500 font-bold text-xs mt-1">
                            (Pending Refund)
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <span>{booking.amount}</span>
                        {(booking.refundStatus === 'due'
                          || booking.refundStatus === 'pending_amount'
                          || booking.refundStatus === 'partial'
                          || (Number(booking.refundDue) || 0) > 0) && (
                          <div className="text-red-500 font-bold text-xs mt-1">
                            (Pending Refund)
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                    {booking.updatedAt ? (
                      <>
                        <div>{booking.updatedAt.split(' ')[0]}</div>
                        <div>{booking.updatedAt.split(' ')[1]}</div>
                      </>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onViewDetail?.(booking.id)}
                        className="h-8 w-8 p-0"
                        title="View Details"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {onEditBooking && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onEditBooking?.(booking.id)}
                          className="h-8 w-8 p-0"
                          title="Edit Booking"
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      )}
                      {onDeleteBooking && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeleteBooking?.(booking.id, booking.bookingNo)}
                          disabled={deletingBookingId === booking.id}
                          className="h-8 w-8 p-0 text-red-600 hover:text-red-800 hover:bg-red-50 disabled:opacity-50"
                          title="Delete Booking"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredBookings.length > 0 && (
          <div className="p-4 border-t flex justify-end">
            {renderPagination()}
          </div>
        )}
      </Card>
    </div>
  );
}