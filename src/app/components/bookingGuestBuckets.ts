export type GuestServiceBucket = 'PS' | 'LD';

export interface PersonNameInput {
  firstName?: string | null;
  lastName?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
}

function normalizeLetters(value: string): string {
  return value.toLowerCase().replace(/[^a-z\u00c0-\u024f\u4e00-\u9fff]/g, '');
}

/**
 * Canonical name keys for matching a guest row against the true account /
 * membership owner (mirrors createBookingMembership.ts::memberNameKeys).
 */
export function personNameKeys(person: PersonNameInput | null | undefined): string[] {
  if (!person) return [];
  const first = String(person.firstName ?? person.first_name ?? '').trim();
  const last = String(person.lastName ?? person.last_name ?? '').trim();
  const full = String(person.name ?? '').trim();
  const keys = new Set<string>();

  const addPair = (f: string, l: string) => {
    const fl = normalizeLetters(f);
    const ll = normalizeLetters(l);
    if (!fl || !ll) return;
    keys.add(fl + ll);
    keys.add(ll + fl);
    const firstToken = normalizeLetters(f.split(/\s+/)[0] ?? '');
    if (firstToken && firstToken !== fl) {
      keys.add(firstToken + ll);
      keys.add(ll + firstToken);
    }
  };

  addPair(first, last);
  if (full) {
    const parts = full.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      addPair(parts.slice(0, -1).join(' '), parts[parts.length - 1]);
      addPair(parts[0], parts.slice(1).join(' '));
    } else {
      // Single-token CJK name (e.g. "陳大文")
      const letters = normalizeLetters(full);
      if (letters && /[\u4e00-\u9fff]/.test(letters)) {
        keys.add(letters);
      }
    }
  }

  return [...keys];
}

export function personNamesMatch(
  holder: PersonNameInput | null | undefined,
  guest: { firstName?: string | null; lastName?: string | null } | null | undefined,
): boolean {
  if (!holder || !guest) return false;
  const holderKeys = personNameKeys(holder);
  if (holderKeys.length === 0) return false;
  const guestKeys = personNameKeys({
    firstName: guest.firstName,
    lastName: guest.lastName,
  });
  if (guestKeys.length === 0) return false;
  const holderSet = new Set(holderKeys);
  return guestKeys.some((k) => holderSet.has(k));
}

export interface MoveGuestRowParams<T> {
  rows: T[];
  index: number;
  targetBucket: GuestServiceBucket;
  psCount: number;
  ldCount: number;
  /** Guest count of the OTHER kind in Premiere Suite (e.g. nonFlyingPS when moving a VIP, or vipPS when moving an NFG). */
  otherKindPsCount: number;
  numPremiereSuites: number;
}

export interface MoveGuestRowResult<T> {
  rows: T[];
  psCount: number;
  ldCount: number;
  numPremiereSuites: number;
  clearAssignedSuites: boolean;
}

/**
 * Move a single VIP Passenger or Non-Flying Guest card between Premiere Suite ('PS')
 * and Lounge Deluxe ('LD'), keeping `[...psRows, ...ldRows]` ordering intact and
 * auto-syncing `numPremiereSuites` (`0 -> 1` on first PS guest, `-> 0` when last PS guest leaves).
 */
export function moveGuestRowBetweenBuckets<T>(
  params: MoveGuestRowParams<T>,
): MoveGuestRowResult<T> {
  const {
    rows,
    index,
    targetBucket,
    psCount,
    ldCount,
    otherKindPsCount,
    numPremiereSuites,
  } = params;

  const safePs = Math.max(0, psCount);
  const safeLd = Math.max(0, ldCount);
  const actualPsLen = Math.min(safePs, rows.length);

  if (index < 0 || index >= rows.length) {
    return {
      rows,
      psCount: safePs,
      ldCount: safeLd,
      numPremiereSuites,
      clearAssignedSuites: false,
    };
  }

  const currentBucket: GuestServiceBucket = index < actualPsLen ? 'PS' : 'LD';
  if (currentBucket === targetBucket) {
    return {
      rows,
      psCount: safePs,
      ldCount: safeLd,
      numPremiereSuites,
      clearAssignedSuites: false,
    };
  }

  const psRows = rows.slice(0, actualPsLen);
  const ldRows = rows.slice(actualPsLen);

  if (targetBucket === 'PS') {
    // LD -> PS: place moved card at the end of PS bucket (at the PS/LD boundary).
    const ldIdx = index - actualPsLen;
    const moved = ldRows[ldIdx];
    const nextLdRows = ldRows.filter((_, i) => i !== ldIdx);
    const nextPsRows = [...psRows, moved];
    const nextPsCount = safePs + 1;
    const nextLdCount = Math.max(0, safeLd - 1);
    const nextNumSuites =
      numPremiereSuites === 0 && nextPsCount + Math.max(0, otherKindPsCount) > 0
        ? 1
        : numPremiereSuites;

    return {
      rows: [...nextPsRows, ...nextLdRows],
      psCount: nextPsCount,
      ldCount: nextLdCount,
      numPremiereSuites: nextNumSuites,
      clearAssignedSuites: false,
    };
  }

  // PS -> LD: place moved card at the start of LD bucket (at the PS/LD boundary,
  // preserving index 0 Account Owner position when moving the sole PS card to LD).
  const moved = psRows[index];
  const nextPsRows = psRows.filter((_, i) => i !== index);
  const nextLdRows = [moved, ...ldRows];
  const nextPsCount = Math.max(0, safePs - 1);
  const nextLdCount = safeLd + 1;
  const totalRemainingInPs = nextPsCount + Math.max(0, otherKindPsCount);
  const shouldZeroSuites = totalRemainingInPs === 0 && numPremiereSuites > 0;

  return {
    rows: [...nextPsRows, ...nextLdRows],
    psCount: nextPsCount,
    ldCount: nextLdCount,
    numPremiereSuites: shouldZeroSuites ? 0 : numPremiereSuites,
    clearAssignedSuites: shouldZeroSuites,
  };
}

export interface ResizeGuestBucketParams<T> {
  rows: T[];
  prevPsCount: number;
  prevLdCount: number;
  section: GuestServiceBucket;
  nextSectionCount: number;
  createEmpty: () => T;
  isFilled: (row: T) => boolean;
}

export type ResizeGuestBucketResult<T> =
  | {
      status: 'applied';
      rows: T[];
      psCount: number;
      ldCount: number;
    }
  | {
      status: 'needs_confirmation';
      /** Intermediate rows after automatically stripping any empty rows in the target bucket. */
      rows: T[];
      /** Intermediate count for the target section after empty rows were stripped. */
      intermediateSectionCount: number;
      psCount: number;
      ldCount: number;
      section: GuestServiceBucket;
      targetSectionCount: number;
      removeFilledCount: number;
      /** Offset of the target bucket inside `rows` (0 for PS, psCount for LD). */
      bucketOffset: number;
      bucketRows: T[];
    };

function stripTrailingEmptyRows<T>(
  bucket: T[],
  maxToRemove: number,
  isFilled: (row: T) => boolean,
): { nextBucket: T[]; removed: number } {
  if (maxToRemove <= 0 || bucket.length === 0) {
    return { nextBucket: bucket, removed: 0 };
  }
  const keepFlags = bucket.map(() => true);
  let removed = 0;
  for (let i = bucket.length - 1; i >= 0 && removed < maxToRemove; i--) {
    if (!isFilled(bucket[i])) {
      keepFlags[i] = false;
      removed++;
    }
  }
  if (removed === 0) {
    return { nextBucket: bucket, removed: 0 };
  }
  return {
    nextBucket: bucket.filter((_, i) => keepFlags[i]),
    removed,
  };
}

/**
 * Deterministically resize either the Premiere Suite ('PS') or Lounge Deluxe ('LD')
 * guest bucket without relying on asynchronous useEffect + mutable prevRef deltas.
 *
 * - Growing a bucket appends empty rows to THAT bucket (preserving PS/LD boundary).
 * - Shrinking a bucket automatically strips empty rows in THAT bucket first (preventing
 *   Firefox rapid up/down spinbutton clicks from stranding ghost empty rows).
 * - Only when filled rows would be lost does it return `status: 'needs_confirmation'`
 *   so the caller can prompt staff to pick which filled guest(s) to remove.
 */
export function resizeGuestBucket<T>(
  params: ResizeGuestBucketParams<T>,
): ResizeGuestBucketResult<T> {
  const {
    rows,
    prevPsCount,
    prevLdCount,
    section,
    nextSectionCount,
    createEmpty,
    isFilled,
  } = params;

  const safePrevPs = Math.max(0, prevPsCount);
  const safePrevLd = Math.max(0, prevLdCount);
  const target = Math.max(0, nextSectionCount);

  const actualPsLen = Math.min(safePrevPs, rows.length);
  let psRows = rows.slice(0, actualPsLen);
  let ldRows = rows.slice(actualPsLen);

  // Clean up any pre-existing stray empty tail rows beyond safePrevLd before resizing
  if (ldRows.length > safePrevLd) {
    const excess = ldRows.length - safePrevLd;
    ldRows = stripTrailingEmptyRows(ldRows, excess, isFilled).nextBucket;
  }

  if (section === 'PS') {
    if (target >= psRows.length) {
      const toAdd = target - psRows.length;
      if (toAdd > 0) {
        psRows = [...psRows, ...Array.from({ length: toAdd }, createEmpty)];
      }
      // Also ensure ldRows matches safePrevLd if user started editing a under-hydrated row list
      if (ldRows.length < safePrevLd) {
        ldRows = [...ldRows, ...Array.from({ length: safePrevLd - ldRows.length }, createEmpty)];
      }
      return {
        status: 'applied',
        rows: [...psRows, ...ldRows],
        psCount: target,
        ldCount: ldRows.length,
      };
    }

    // Shrinking PS bucket: strip empty PS rows from right to left first
    const needToRemove = psRows.length - target;
    const stripped = stripTrailingEmptyRows(psRows, needToRemove, isFilled);
    psRows = stripped.nextBucket;
    const remainingToRemove = psRows.length - target;

    if (remainingToRemove <= 0) {
      return {
        status: 'applied',
        rows: [...psRows, ...ldRows],
        psCount: target,
        ldCount: safePrevLd,
      };
    }

    return {
      status: 'needs_confirmation',
      rows: [...psRows, ...ldRows],
      intermediateSectionCount: psRows.length,
      psCount: psRows.length,
      ldCount: safePrevLd,
      section: 'PS',
      targetSectionCount: target,
      removeFilledCount: remainingToRemove,
      bucketOffset: 0,
      bucketRows: psRows,
    };
  }

  // section === 'LD'
  // Ensure psRows is padded up to safePrevPs if under-hydrated before editing LD
  if (psRows.length < safePrevPs) {
    psRows = [...psRows, ...Array.from({ length: safePrevPs - psRows.length }, createEmpty)];
  }

  if (target >= ldRows.length) {
    const toAdd = target - ldRows.length;
    if (toAdd > 0) {
      ldRows = [...ldRows, ...Array.from({ length: toAdd }, createEmpty)];
    }
    return {
      status: 'applied',
      rows: [...psRows, ...ldRows],
      psCount: psRows.length,
      ldCount: target,
    };
  }

  // Shrinking LD bucket: strip empty LD rows from right to left first
  const needToRemove = ldRows.length - target;
  const stripped = stripTrailingEmptyRows(ldRows, needToRemove, isFilled);
  ldRows = stripped.nextBucket;
  const remainingToRemove = ldRows.length - target;

  if (remainingToRemove <= 0) {
    return {
      status: 'applied',
      rows: [...psRows, ...ldRows],
      psCount: psRows.length,
      ldCount: target,
    };
  }

  return {
    status: 'needs_confirmation',
    rows: [...psRows, ...ldRows],
    intermediateSectionCount: ldRows.length,
    psCount: psRows.length,
    ldCount: ldRows.length,
    section: 'LD',
    targetSectionCount: target,
    removeFilledCount: remainingToRemove,
    bucketOffset: psRows.length,
    bucketRows: ldRows,
  };
}
