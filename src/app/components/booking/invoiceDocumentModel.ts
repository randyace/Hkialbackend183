/**
 * Helpers for the official Service Summary / Invoice document preview.
 * Mirrors `ReceiptPdfService` grouping + `DocumentInvoiceLineMapper` columns
 * so the in-modal preview matches the PDF/Excel export layout.
 *
 * Discount column = monetary amount saved: (unit × qty) − net subtotal,
 * formatted as −HK$… — never percentage strings or label parsing.
 */

export interface InvoiceBreakdownLine {
  key: string;
  label: string;
  qty: number;
  unit_price: number;
  subtotal: number;
  product?: string;
  component_key?: string;
  note?: string;
  quantity?: number;
  /** Catalog unit before staff override (preferred for Unit Price column). */
  original_unit_price?: number | null;
  /** Staff line discount as HK$ (from advanced_details.line_discounts). */
  line_discount?: number | null;
  discount_pct?: number | null;
  discount_percent?: number | null;
  pct?: number | null;
}

export interface InvoicePreviewLine {
  description: string;
  qty: number;
  unitPrice: number | null;
  discountText: string;
  total: number;
  detail?: string | null;
}

export interface InvoicePreviewGroup {
  title: string;
  product: string;
  lines: InvoicePreviewLine[];
}

export function formatDocumentMoney(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) {
    return '—';
  }
  const rounded = Math.round(amount);
  const absLabel = Math.abs(rounded).toLocaleString('en-US');
  return rounded < 0 ? `-$${absLabel}` : `$${absLabel}`;
}

/**
 * Discount column: −HK$9,000 when amount saved &gt; 0, else —.
 */
export function formatInvoiceDiscountAmount(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) {
    return '—';
  }
  const rounded = Math.round(amount);
  return `-HK$${Math.abs(rounded).toLocaleString('en-US')}`;
}

export function formatDocumentDate(value?: string | null): string {
  if (!value) {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  const datePart = value.split(/[,\s]/)[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [y, m, d] = datePart.split('-');
    return `${d}/${m}/${y}`;
  }
  return datePart || value;
}

function extractAirportCode(value?: string | null): string | null {
  if (!value || !String(value).trim()) return null;
  const trimmed = String(value).trim();
  const paren = trimmed.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  if (/^[A-Z]{3}$/.test(trimmed)) return trimmed;
  const cn = trimmed.match(/^CN-([A-Z]{3})$/);
  if (cn) return cn[1];
  return trimmed.length <= 8 ? trimmed : null;
}

export function formatFlightDisplay(input: {
  flightNo?: string | null;
  flightOrigin?: string | null;
  flightDestination?: string | null;
}): string {
  const origin = extractAirportCode(input.flightOrigin);
  const destination = extractAirportCode(input.flightDestination);
  const flightNo = String(input.flightNo ?? '').trim();
  let route = '';
  if (origin && destination) route = `${origin}/${destination}`;
  else if (origin || destination) route = origin || destination || '';
  return [route, flightNo].filter(Boolean).join(' ').trim() || 'N/A';
}

/**
 * Resolve the billed quantity for a line. Prefer positive `qty` /
 * `quantity`; if both are missing/zero but unit×amount imply a count,
 * derive it. Never display `0` next to a non-zero amount.
 */
export function resolveBilledQuantity(line: InvoiceBreakdownLine): number {
  const candidates = [line.qty, line.quantity];
  for (const raw of candidates) {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(n) && n > 0) {
      return n;
    }
  }

  const unit = Number(line.unit_price);
  const subtotal = Number(line.subtotal);
  if (Number.isFinite(unit) && unit > 0 && Number.isFinite(subtotal) && subtotal !== 0) {
    const derived = Math.abs(Math.round(subtotal / unit));
    if (derived > 0) return derived;
  }

  return 1;
}

/** Catalog / charged unit for the Unit Price column (positive only). */
export function resolveInvoiceUnitPrice(line: InvoiceBreakdownLine): number | null {
  for (const raw of [line.original_unit_price, line.unit_price]) {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(n) && n > 0) {
      return Math.round(n * 100) / 100;
    }
  }
  return null;
}

/** Net Total = final line subtotal after discounts. */
export function resolveInvoiceNetTotal(
  line: InvoiceBreakdownLine,
  unit: number | null = resolveInvoiceUnitPrice(line),
  qty: number = resolveBilledQuantity(line),
): number {
  const sub = Number(line.subtotal);
  if (Number.isFinite(sub)) {
    return Math.round(sub * 100) / 100;
  }
  if (unit != null && unit > 0) {
    return Math.round(unit * qty * 100) / 100;
  }
  return 0;
}

/** Discount Amount = (Unit Price × Qty) − Net Total. */
export function resolveInvoiceDiscountAmount(
  unit: number | null,
  qty: number,
  netTotal: number,
): number {
  if (unit == null || unit <= 0) return 0;
  const gross = Math.round(unit * qty * 100) / 100;
  const saved = Math.round((gross - netTotal) * 100) / 100;
  return saved > 0 ? saved : 0;
}

/** Map one breakdown line to invoice preview columns (no merge / no label parsing). */
export function mapInvoiceLineColumns(line: InvoiceBreakdownLine): {
  qty: number;
  unitPrice: number | null;
  discountText: string;
  total: number;
} {
  const qty = resolveBilledQuantity(line);
  const unitPrice = resolveInvoiceUnitPrice(line);
  const total = resolveInvoiceNetTotal(line, unitPrice, qty);
  const discountAmount = resolveInvoiceDiscountAmount(unitPrice, qty, total);
  return {
    qty,
    unitPrice,
    discountText: formatInvoiceDiscountAmount(discountAmount),
    total,
  };
}

export function mapReceiptDescription(line: InvoiceBreakdownLine): string {
  const key = String(line.key ?? '');
  const label = String(line.label ?? key).trim();
  const product = String(line.product ?? '');
  const subtotal = Number(line.subtotal ?? 0);

  if (
    (Number.isFinite(subtotal) && subtotal < 0)
    || key.startsWith('membership_')
    || key.endsWith('_discount')
  ) {
    return label || 'Discount';
  }

  if (key === 'base' && product === 'premiere_suite') {
    return 'Basic Suite Service Rate';
  }
  if (key === 'base' && product === 'lounge_deluxe') {
    return 'VIP Passenger ( Adult )';
  }
  if (key === 'free_infant_under_2' || /infant|under\s*2/i.test(key) || /infant|under\s*2/i.test(label)) {
    return 'VIP Passenger ( Infant )';
  }
  if (/child/i.test(key) || /child/i.test(label)) {
    return 'VIP Passenger ( Children )';
  }
  // Align limousine display with Admin Service Items ("Limousine Transfer Service").
  // Other add-ons keep their own label (Wheelchair, Champagne, etc.).
  if (key === 'add_on_limousine' || /limousine/i.test(key) || /limousine/i.test(label)) {
    return 'Limousine Transfer Service';
  }
  return label || 'Item';
}

export function productGroupTitle(product: string): string {
  if (product === 'premiere_suite') return 'Premiere Suite';
  if (product === 'lounge_deluxe') return 'Lounge Deluxe';
  if (product === 'pos_fnb' || product === '') return 'Others';
  return product
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function buildVipPassengerSummary(
  passengers?: Array<{
    title?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  }> | null,
): string | null {
  if (!Array.isArray(passengers) || passengers.length === 0) return null;
  const names = passengers
    .map((p) => {
      const parts = [p.title, p.firstName, p.lastName]
        .map((part) => (typeof part === 'string' ? part.trim() : ''))
        .filter(Boolean);
      return parts.join(' ');
    })
    .filter(Boolean);
  if (names.length === 0) return null;
  return `(VIP: ${names.join(', ')})`;
}

const ROOM_OR_GUEST_LINE_KEYS = new Set([
  'base',
  'add_on_flying_guest',
  'add_on_non_flying_guest',
  'add_on_child_2_11_1_2',
  'add_on_child_2_11_3_plus',
  'free_child_2_11',
  'free_infant_under_2',
  'add_on_additional_hour',
  'additional_hour',
  'membership_flying_guest_discount',
  'membership_non_flying_guest_discount',
]);

export interface ComplimentaryGuestInvoiceContext {
  premiereSuites?: number | null;
  vipPassengersInPremiereSuite?: number | null;
  vipPassengersInLoungeDeluxe?: number | null;
  premiereChildrenAge2To11?: number | null;
  premiereChildrenUnder2?: number | null;
  loungeChildrenAge2To11?: number | null;
  loungeChildrenUnder2?: number | null;
  childrenAge2To11?: number | null;
  childrenUnder2?: number | null;
  passengers?: Array<{ ageGroup?: string | null }> | null;
}

function countAgeBandInSlice(
  rows: Array<{ ageGroup?: string | null }>,
  band: 'child' | 'infant',
): number {
  let count = 0;
  for (const row of rows) {
    const ag = String(row?.ageGroup ?? '').trim();
    if (!ag) continue;
    const isInfant = /infant|under\s*2|0\s*[-–]\s*1/i.test(ag);
    if (band === 'infant' && isInfant) {
      count += 1;
    } else if (band === 'child' && !isInfant && /child|2\s*[-–]\s*11/i.test(ag)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Idempotently insert $0 complimentary flying child (`VIP Passenger ( Children )`
 * for Premiere Suite 1st–2nd child aged 2–11 per suite) and flying infant
 * (`VIP Passenger ( Infant )` for Premiere Suite & Lounge Deluxe infants aged 0–1)
 * lines into an invoice preview breakdown, matching `BookingDocumentPayload::appendComplimentaryGuestLines`.
 */
export function appendComplimentaryGuestInvoiceLines(
  breakdown: InvoiceBreakdownLine[] | undefined,
  ctx?: ComplimentaryGuestInvoiceContext,
): InvoiceBreakdownLine[] {
  const lines = Array.isArray(breakdown) ? breakdown : [];
  if (lines.length === 0 || !ctx) {
    return lines;
  }

  if (lines.every((l) => String(l?.key ?? '') === 'pos_fnb_item')) {
    return lines;
  }

  let suiteCount = Math.max(0, Number(ctx.premiereSuites ?? 0) || 0);
  if (suiteCount === 0) {
    for (const line of lines) {
      if (String(line.key ?? '') === 'base' && resolveInvoiceLineProduct(line, lines) === 'premiere_suite') {
        suiteCount = Math.max(1, resolveBilledQuantity(line));
        break;
      }
    }
  }
  const vipPs = Math.max(0, Number(ctx.vipPassengersInPremiereSuite ?? 0) || 0);
  const vipLd = Math.max(0, Number(ctx.vipPassengersInLoungeDeluxe ?? 0) || 0);
  if (suiteCount === 0 && vipPs > 0) {
    suiteCount = 1;
  }

  let hasLdSignal = vipLd > 0;
  if (!hasLdSignal) {
    for (const line of lines) {
      if (String(line.key ?? '') === 'base' && resolveInvoiceLineProduct(line, lines) === 'lounge_deluxe') {
        hasLdSignal = true;
        break;
      }
    }
  }

  let psKids = Math.max(0, Number(ctx.premiereChildrenAge2To11 ?? 0) || 0);
  let psInfants = Math.max(0, Number(ctx.premiereChildrenUnder2 ?? 0) || 0);
  let ldKids = Math.max(0, Number(ctx.loungeChildrenAge2To11 ?? 0) || 0);
  let ldInfants = Math.max(0, Number(ctx.loungeChildrenUnder2 ?? 0) || 0);

  const pax = Array.isArray(ctx.passengers) ? ctx.passengers : [];
  const hasExplicitPaxAgeGroups = pax.some((p) => String(p?.ageGroup ?? '').trim() !== '');
  const hasPerKindPaxSplit = vipPs > 0 || vipLd > 0;

  if (hasExplicitPaxAgeGroups && hasPerKindPaxSplit) {
    const psSlice = pax.slice(0, vipPs);
    const ldSlice = pax.slice(vipPs, vipPs + vipLd);
    psKids = countAgeBandInSlice(psSlice, 'child');
    psInfants = countAgeBandInSlice(psSlice, 'infant');
    ldKids = countAgeBandInSlice(ldSlice, 'child');
    ldInfants = countAgeBandInSlice(ldSlice, 'infant');
  } else {
    if (psKids === 0 && ldKids === 0) {
      const globalKids = Math.max(
        0,
        Number(ctx.childrenAge2To11 ?? 0) || (hasExplicitPaxAgeGroups ? countAgeBandInSlice(pax, 'child') : 0),
      );
      if (globalKids > 0) {
        if (suiteCount > 0 && !hasLdSignal) psKids = globalKids;
        else if (hasLdSignal && suiteCount === 0) ldKids = globalKids;
      }
    }
    if (psInfants === 0 && ldInfants === 0) {
      const globalInfants = Math.max(
        0,
        Number(ctx.childrenUnder2 ?? 0) || (hasExplicitPaxAgeGroups ? countAgeBandInSlice(pax, 'infant') : 0),
      );
      if (globalInfants > 0) {
        if (suiteCount > 0 && !hasLdSignal) psInfants = globalInfants;
        else if (hasLdSignal && suiteCount === 0) ldInfants = globalInfants;
      }
    }
  }

  let hasPsFreeChildLine = false;
  let hasPsInfantLine = false;
  let hasLdInfantLine = false;
  for (const line of lines) {
    const k = String(line.key ?? '');
    const p = resolveInvoiceLineProduct(line, lines);
    if (p === 'premiere_suite' && (k === 'free_child_2_11' || k === 'add_on_child_2_11_1_2')) {
      hasPsFreeChildLine = true;
    }
    if (p === 'premiere_suite' && k === 'free_infant_under_2') {
      hasPsInfantLine = true;
    }
    if (p === 'lounge_deluxe' && k === 'free_infant_under_2') {
      hasLdInfantLine = true;
    }
  }

  const freePsChildren = suiteCount > 0 && !hasPsFreeChildLine
    ? Math.min(2 * suiteCount, psKids)
    : 0;
  const freePsInfants = suiteCount > 0 && !hasPsInfantLine ? psInfants : 0;
  const freeLdInfants = hasLdSignal && !hasLdInfantLine ? ldInfants : 0;

  if (freePsChildren <= 0 && freePsInfants <= 0 && freeLdInfants <= 0) {
    return lines;
  }

  const insertForProduct = (
    arr: InvoiceBreakdownLine[],
    targetProduct: 'premiere_suite' | 'lounge_deluxe',
    newLine: InvoiceBreakdownLine,
    insertBeforeKeys: string[],
    insertAfterKeys: string[],
  ): InvoiceBreakdownLine[] => {
    const next = [...arr];
    for (let i = 0; i < next.length; i += 1) {
      if (resolveInvoiceLineProduct(next[i], next) !== targetProduct) continue;
      if (insertBeforeKeys.includes(String(next[i].key ?? ''))) {
        next.splice(i, 0, newLine);
        return next;
      }
    }
    let afterIdx = -1;
    for (let i = 0; i < next.length; i += 1) {
      if (resolveInvoiceLineProduct(next[i], next) !== targetProduct) continue;
      if (insertAfterKeys.includes(String(next[i].key ?? ''))) {
        afterIdx = i;
      }
    }
    if (afterIdx >= 0) {
      next.splice(afterIdx + 1, 0, newLine);
      return next;
    }
    next.push(newLine);
    return next;
  };

  let out = [...lines];
  if (freePsChildren > 0) {
    out = insertForProduct(
      out,
      'premiere_suite',
      {
        key: 'free_child_2_11',
        product: 'premiere_suite',
        label: 'VIP Passenger ( Children )',
        qty: freePsChildren,
        unit_price: 0,
        subtotal: 0,
      },
      ['add_on_child_2_11_3_plus'],
      ['base', 'add_on_flying_guest', 'add_on_non_flying_guest'],
    );
  }
  if (freePsInfants > 0) {
    out = insertForProduct(
      out,
      'premiere_suite',
      {
        key: 'free_infant_under_2',
        product: 'premiere_suite',
        label: 'VIP Passenger ( Infant )',
        qty: freePsInfants,
        unit_price: 0,
        subtotal: 0,
      },
      [],
      ['free_child_2_11', 'add_on_child_2_11_1_2', 'add_on_child_2_11_3_plus', 'base', 'add_on_flying_guest', 'add_on_non_flying_guest'],
    );
  }
  if (freeLdInfants > 0) {
    out = insertForProduct(
      out,
      'lounge_deluxe',
      {
        key: 'free_infant_under_2',
        product: 'lounge_deluxe',
        label: 'VIP Passenger ( Infant )',
        qty: freeLdInfants,
        unit_price: 0,
        subtotal: 0,
      },
      [],
      ['add_on_child_2_11_1_2', 'add_on_child_2_11_3_plus', 'base'],
    );
  }

  return out;
}

export function resolveInvoiceLineProduct(
  line: InvoiceBreakdownLine,
  allLines: InvoiceBreakdownLine[],
): string {
  const explicit = String(line.product ?? '').trim();
  if (explicit) return explicit;

  const key = String(line.key ?? '');
  const label = String(line.label ?? '');

  if (
    key === 'addons'
    || key === 'add_on_limousine'
    || key === 'membership_limousine_discount'
    || key === 'pos_fnb_item'
  ) {
    return '';
  }
  if (key === 'membership_ps_free' || key === 'membership_ps_discount') {
    return 'premiere_suite';
  }
  if (key === 'membership_ld_free' || key === 'membership_ld_guest_entry_discount') {
    return 'lounge_deluxe';
  }
  if (key === 'promo_discount') {
    if (/Promo free suite|\bPS fee/i.test(label)) return 'premiere_suite';
    if (/Promo free lounge|\bLD fee/i.test(label)) return 'lounge_deluxe';
    return '';
  }

  if (!ROOM_OR_GUEST_LINE_KEYS.has(key)) {
    return '';
  }

  if (/Premiere Suite/i.test(label)) return 'premiere_suite';
  if (/Lounge Deluxe/i.test(label)) return 'lounge_deluxe';

  const taggedProducts = new Set<string>();
  for (const other of allLines) {
    const p = String(other?.product ?? '').trim();
    if (p === 'premiere_suite' || p === 'lounge_deluxe') {
      taggedProducts.add(p);
    }
  }
  if (taggedProducts.size === 1) {
    return [...taggedProducts][0];
  }

  return '';
}

function sortGroupLinesChargesFirst(lines: InvoicePreviewLine[]): InvoicePreviewLine[] {
  const charges: InvoicePreviewLine[] = [];
  const discounts: InvoicePreviewLine[] = [];
  for (const line of lines) {
    if (line.total < 0) {
      discounts.push(line);
    } else {
      charges.push(line);
    }
  }
  return [...charges, ...discounts];
}

/**
 * Group invoice snapshot lines by product category, matching the
 * PDF `buildReceiptSuiteGroupsFromProducts` fallback order, and ensure
 * positive/zero charges always appear ahead of negative discounts.
 */
export function groupInvoiceBreakdownLines(
  breakdown: InvoiceBreakdownLine[] | undefined,
  options?: { vipSummary?: string | null; invoiceType?: string },
): InvoicePreviewGroup[] {
  const lines = Array.isArray(breakdown) ? breakdown : [];
  if (lines.length === 0) {
    return [];
  }

  const toPreview = (line: InvoiceBreakdownLine): InvoicePreviewLine => {
    const columns = mapInvoiceLineColumns(line);
    return {
      description: mapReceiptDescription(line),
      qty: columns.qty,
      unitPrice: columns.unitPrice,
      discountText: columns.discountText,
      total: columns.total,
      detail: null,
    };
  };

  if (options?.invoiceType === 'pos_fnb') {
    return [{
      title: 'Food & Beverage',
      product: 'pos_fnb',
      lines: lines.map(toPreview),
    }];
  }

  const groups: InvoicePreviewGroup[] = [
    { title: 'Premiere Suite', product: 'premiere_suite', lines: [] },
    { title: 'Lounge Deluxe', product: 'lounge_deluxe', lines: [] },
  ];
  const others: InvoicePreviewLine[] = [];

  for (const line of lines) {
    const product = resolveInvoiceLineProduct(line, lines);
    const resolvedLine = product ? { ...line, product } : line;
    const mapped = toPreview(resolvedLine);
    if (product === 'premiere_suite') {
      groups[0].lines.push(mapped);
    } else if (product === 'lounge_deluxe') {
      groups[1].lines.push(mapped);
    } else {
      others.push(mapped);
    }
  }

  const result = groups
    .filter((g) => g.lines.length > 0)
    .map((g) => ({ ...g, lines: sortGroupLinesChargesFirst(g.lines) }));
  if (others.length > 0) {
    result.push({ title: 'Others', product: '', lines: sortGroupLinesChargesFirst(others) });
  }
  return result;
}
