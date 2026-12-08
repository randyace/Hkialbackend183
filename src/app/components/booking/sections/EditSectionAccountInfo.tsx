/**
 * EditSectionAccountInfo.tsx
 *
 * 2026-06-28 round 6.2.72 — section component for Account
 * Settings (membership tier / discount % / promo code /
 * booking channel / account remark). The detail page's
 * inline "Save Edit Booking" card pre-6.2.71 didn't exist
 * — these fields were read-only. Per Q1 of round 6.2.72's
 * pivot, the detail page becomes the sole edit surface;
 * this section is the slot inside the master Save form.
 *
 * Pattern: section receives `formData` (full BookingFormData)
 * + `onFormChange` (controlled inputs). The orchestrator
 * `BookingEditView.tsx` holds lifted state and merges patches.
 *
 * Pre-6.2.72 these fields were embedded in `BookingEditView.tsx`
 * around line 687-749 (Card "Account Settings"). Now extracted.
 */

import { useEffect, useState } from 'react';
import { Award, Minus, Plus, Tag, X } from 'lucide-react';
import {
  maxSelectableMembershipQuota,
  multiPromoCoveredLdCount,
} from '../../../../../../../lib/promoMembershipOverlap';
import { Card } from '../../ui/card';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../ui/select';
import type {
  BookingFormData, EditMembershipTier, EditBookingChannel,
} from '../BookingEditView';

export function hasEditPromoCodeApplied(formData: Pick<BookingFormData, 'promoCodeId' | 'promoCodeIds' | 'promoCode'>): boolean {
  if (Array.isArray(formData.promoCodeIds) && formData.promoCodeIds.length > 0) {
    return true;
  }
  if (formData.promoCodeId != null && Number.isFinite(Number(formData.promoCodeId))) {
    return true;
  }
  return Boolean(String(formData.promoCode ?? '').trim());
}

export interface EditSectionAccountInfoProps {
  formData: BookingFormData;
  onFormChange: (patch: Partial<BookingFormData>) => void;
  // 2026-06-29 (round 6.2.80, Bug #6 / Pilot 2 Bug 3) — the
  // parent wrapper (`BookingDetail.tsx`) loads the active
  // promo-code list via `promoCodeService.getPromoCodes({status:
  // 'active', per_page: 100})` on mount and forwards the
  // options here so the Promo Code dropdown can show real
  // codes instead of a free-text field. Optional — falls back
  // to a disabled `<input>` placeholder when the wrapper hasn't
  // loaded yet (mirrors the existing `staffOptions` /
  // `suiteOptions` prop pattern).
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
   * Wrapper-owned membership eligibility. When omitted, standalone Figma
   * previews retain the legacy checkbox behavior.
   */
  membershipControls?: {
    canUseLdFree: boolean;
    canUsePsFree: boolean;
    maxLdUnits?: number;
  };
}

function CreditQuantityBar({
  value,
  max,
  onChange,
  accent,
  disabled,
  testId,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
  accent: string;
  disabled?: boolean;
  testId?: string;
}) {
  const cap = Math.max(0, max);
  const current = Math.min(Math.max(0, value), cap);
  const minusDisabled = disabled || current <= 0;
  const plusDisabled = disabled || current >= cap;
  return (
    <div
      className="flex items-center rounded-md overflow-hidden border border-gray-300 bg-white"
      data-testid={testId}
      data-selected={current > 0 ? 'true' : 'false'}
    >
      <button
        type="button"
        disabled={minusDisabled}
        data-testid={testId ? `${testId}-minus` : undefined}
        onClick={(e) => {
          e.preventDefault();
          if (!minusDisabled) onChange(current - 1);
        }}
        className="w-10 h-10 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Minus className="w-4 h-4" />
      </button>
      <div className="flex-1 text-center text-sm tabular-nums">
        <span style={{ color: accent }}>{current}</span>
        <span className="text-gray-500">{` / ${cap}`}</span>
      </div>
      <button
        type="button"
        disabled={plusDisabled}
        data-testid={testId ? `${testId}-plus` : undefined}
        onClick={(e) => {
          e.preventDefault();
          if (!plusDisabled) onChange(current + 1);
        }}
        className="w-10 h-10 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}

export function EditSectionAccountInfo({
  formData,
  onFormChange,
  promoCodeOptions = [],
  onAddPromoByCode,
  membershipControls,
}: EditSectionAccountInfoProps) {
  const [typedCode, setTypedCode] = useState('');
  const [addingCode, setAddingCode] = useState(false);

  const selectedIds: number[] = (() => {
    if (Array.isArray(formData.promoCodeIds)) {
      return formData.promoCodeIds.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    }
    if (formData.promoCodeId != null && Number.isFinite(Number(formData.promoCodeId))) {
      return [Number(formData.promoCodeId)];
    }
    return [];
  })();

  const selectedPromos = selectedIds
    .map((id) => promoCodeOptions.find((o) => o.id === id) ?? {
      id,
      code: id === formData.promoCodeId && formData.promoCode ? formData.promoCode : `Promo #${id}`,
      discountType: 'fixed' as const,
      discountValue: 0,
      freeSessions: 1,
      freeProduct: 'lounge_deluxe',
    });

  const totalLdGuests = Math.max(0, Math.trunc(formData.vipPassengersInLoungeDeluxe ?? 0));
  const eligibleSlots = membershipControls !== undefined
    ? (membershipControls.canUseLdFree ? (membershipControls.maxLdUnits ?? 1) : 0)
    : 1;
  const promoCovered = multiPromoCoveredLdCount(totalLdGuests, selectedPromos);
  // LD VIP seats drive free-lounge promo overlap. When there are no LD
  // VIPs (e.g. PS-only + LD credit for 40%), promo coverage does not
  // shrink membership slots.
  const maxSelectableLd = totalLdGuests > 0
    ? maxSelectableMembershipQuota({
        availableQuota: formData.ldEntriesRemaining,
        eligibleSlots,
        totalGuests: totalLdGuests,
        promoCoveredCount: promoCovered,
      })
    : (eligibleSlots > 0
      ? maxSelectableMembershipQuota({
          availableQuota: formData.ldEntriesRemaining,
          eligibleSlots,
          totalGuests: eligibleSlots,
          promoCoveredCount: 0,
        })
      : 0);
  const membershipLdDisabled =
    membershipControls !== undefined
      ? !membershipControls.canUseLdFree || maxSelectableLd < 1
      : maxSelectableLd < 1;
  const membershipPsDisabled =
    membershipControls !== undefined && !membershipControls.canUsePsFree;

  // Clamp selected units when promo coverage / eligibility shrinks the max.
  useEffect(() => {
    const current = formData.useMembershipLdUnits
      ?? (formData.useMembershipLdFree === false ? 0 : null);
    if (current == null) return;
    if (current <= maxSelectableLd) return;
    onFormChange({
      useMembershipLdUnits: maxSelectableLd,
      useMembershipLdFree: maxSelectableLd > 0,
      ...(maxSelectableLd <= 0 ? { useMembershipPsFree: false } : {}),
    });
  }, [
    maxSelectableLd,
    formData.useMembershipLdUnits,
    formData.useMembershipLdFree,
    onFormChange,
  ]);

  return (
    <Card className="p-5">
      <h3 className="text-sm uppercase tracking-wide text-gray-500 mb-4 flex items-center gap-2">
        <Award className="w-4 h-4" /> Account Settings
      </h3>
      <div className="grid grid-cols-3 gap-6">
        <div>
          <label className="block text-sm text-gray-600 mb-[10px]">Membership Tier</label>
          <Select
            value={formData.membershipTier || 'none'}
            onValueChange={v => onFormChange({
              membershipTier: v === 'none' ? undefined : (v as EditMembershipTier),
            })}
          >
            <SelectTrigger><SelectValue placeholder="— Select —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">— None —</SelectItem>
              <SelectItem value="Diamond">Diamond</SelectItem>
              <SelectItem value="Platinum">Platinum</SelectItem>
              <SelectItem value="Gold">Gold</SelectItem>
              <SelectItem value="Sapphire">Sapphire</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-[10px]">Account Discount %</label>
          <input
            type="number"
            min={0}
            max={100}
            value={typeof formData.accountDiscountPct === 'number' ? formData.accountDiscountPct : ''}
            onChange={e => onFormChange({
              accountDiscountPct: e.target.value === '' ? '' : Math.max(0, Math.min(100, parseInt(e.target.value) || 0)),
            })}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            placeholder="0"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-[10px]">
            <label className="block text-sm text-gray-600">Promo Codes</label>
            <span className="text-xs text-gray-400">{selectedIds.length} / 4</span>
          </div>
          {selectedPromos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {selectedPromos.map((opt) => (
                <span
                  key={opt.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-green-50 border border-green-200 text-xs text-green-800"
                >
                  <Tag className="w-3 h-3 text-green-600" />
                  <span className="font-mono font-medium">{opt.code}</span>
                  <span className="text-green-600">
                    {opt.discountType === 'percentage'
                      ? `(−${opt.discountValue}%)`
                      : (opt.freeSessions ?? 0) > 0 || Number(opt.discountValue) === 0
                        ? opt.freeProduct === 'premiere_suite'
                          ? `(Free ${opt.freeSessions ?? 1} PS)`
                          : `(Free ${opt.freeSessions ?? 1} LD)`
                        : `(−HK$${opt.discountValue})`}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${opt.code}`}
                    onClick={() => {
                      const nextIds = selectedIds.filter((id) => id !== opt.id);
                      const firstId = nextIds[0] ?? null;
                      const firstOpt = firstId != null ? promoCodeOptions.find((o) => o.id === firstId) : undefined;
                      onFormChange({
                        promoCodeIds: nextIds,
                        promoCodeId: firstId,
                        promoCode: firstOpt?.code ?? '',
                        promoDiscountPct:
                          firstOpt?.discountType === 'percentage'
                            ? Number(firstOpt.discountValue)
                            : undefined,
                      });
                    }}
                    className="ml-0.5 text-green-700 hover:text-red-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {selectedIds.length < 4 && (
            <div className="space-y-2">
              {onAddPromoByCode && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={typedCode}
                    onChange={(e) => setTypedCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && typedCode.trim()) {
                        e.preventDefault();
                        setAddingCode(true);
                        Promise.resolve(onAddPromoByCode(typedCode.trim()))
                          .then(() => setTypedCode(''))
                          .finally(() => setAddingCode(false));
                      }
                    }}
                    placeholder="Type promo code…"
                    disabled={addingCode}
                    className="flex-1 border border-gray-300 rounded-md px-2.5 py-1.5 text-xs uppercase"
                  />
                  <button
                    type="button"
                    disabled={addingCode || !typedCode.trim()}
                    onClick={() => {
                      if (!typedCode.trim()) return;
                      setAddingCode(true);
                      Promise.resolve(onAddPromoByCode(typedCode.trim()))
                        .then(() => setTypedCode(''))
                        .finally(() => setAddingCode(false));
                    }}
                    className="px-2.5 py-1.5 border border-gray-300 rounded-md text-xs font-medium bg-white hover:bg-gray-50 disabled:opacity-50"
                  >
                    {addingCode ? '…' : 'Apply'}
                  </button>
                </div>
              )}
              {promoCodeOptions.length > 0 ? (
                <Select
                  value="none"
                  onValueChange={v => {
                    if (v === 'none') return;
                    const pickedId = Number(v);
                    if (!Number.isFinite(pickedId) || selectedIds.includes(pickedId)) return;
                    const nextIds = [...selectedIds, pickedId].slice(0, 4);
                    const firstId = nextIds[0] ?? null;
                    const firstOpt = firstId != null ? promoCodeOptions.find((o) => o.id === firstId) : undefined;
                    onFormChange({
                      promoCodeIds: nextIds,
                      promoCodeId: firstId,
                      promoCode: firstOpt?.code ?? '',
                      promoDiscountPct:
                        firstOpt?.discountType === 'percentage'
                          ? Number(firstOpt.discountValue)
                          : undefined,
                    });
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="— Pick from active list —" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— Pick from active list —</SelectItem>
                    {promoCodeOptions
                      .filter((opt) => !selectedIds.includes(opt.id))
                      .map((opt) => (
                        <SelectItem key={opt.id} value={String(opt.id)}>
                          {opt.code}
                          {opt.discountType === 'percentage'
                            ? ` (−${opt.discountValue}%)`
                            : (opt.freeSessions ?? 0) > 0 || Number(opt.discountValue) === 0
                              ? opt.freeProduct === 'premiere_suite'
                                ? ` (Free ${opt.freeSessions ?? 1} PS)`
                                : ` (Free ${opt.freeSessions ?? 1} LD)`
                              : ` (−HK$${opt.discountValue})`}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : !onAddPromoByCode ? (
                <input
                  type="text"
                  value={formData.promoCode ?? ''}
                  onChange={e => onFormChange({ promoCode: e.target.value.toUpperCase() })}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm uppercase"
                  placeholder="e.g. SUMMER2024"
                  disabled
                />
              ) : null}
            </div>
          )}
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-[10px]">Booking Channel</label>
          <Select
            value={formData.bookingChannel ?? 'Email/Call to HKIAL'}
            onValueChange={v => onFormChange({ bookingChannel: v as EditBookingChannel })}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Online">Online</SelectItem>
              <SelectItem value="Email/Call to HKIAL">Email / Call to HKIAL</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <label className="block text-sm text-gray-600 mb-[10px]">Account Remark (staff internal note)</label>
          <input
            type="text"
            value={formData.accountRemark ?? ''}
            onChange={e => onFormChange({ accountRemark: e.target.value })}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            placeholder="e.g. VIP preferred seating near window"
          />
        </div>
      </div>

      {/* Bill To fields live in Manage Invoices / Receipts modal. */}

      {/* Round 6.2.139 — free LD / free PS credit opt-in on edit reprice */}
      {(formData.membershipTier || formData.ldEntriesRemaining != null || formData.psFreeUpgradesRemaining != null) && (
        <div className="mt-4 rounded-md border border-indigo-100 bg-indigo-50/60 px-4 py-3">
          <p className="text-sm font-medium text-[#0f2942] mb-2">Membership free credits</p>
          <div className="grid grid-cols-2 gap-3 text-sm mb-3">
            <div>
              <span className="text-gray-600">Free LD entries left</span>
              <p className="font-semibold text-[#0f2942]" data-testid="edit-membership-ld-remaining">
                {formatQuota(formData.ldEntriesRemaining)}
              </p>
            </div>
            <div>
              <span className="text-gray-600">Free PS upgrades left</span>
              <p className="font-semibold text-[#0f2942]" data-testid="edit-membership-ps-remaining">
                {formatQuota(formData.psFreeUpgradesRemaining)}
              </p>
            </div>
          </div>
          {promoCovered > 0 && (
            <p
              className="text-xs text-amber-800 mb-3"
              data-testid="edit-membership-promo-overlap-hint"
            >
              {maxSelectableLd < 1
                ? 'Promo Code already covers all Lounge Deluxe VIP seats — membership free entry is unavailable for this booking.'
                : `Promo Code covers ${promoCovered} Lounge Deluxe VIP seat(s). Membership free entry can still be applied to up to ${maxSelectableLd} remaining eligible seat(s).`}
            </p>
          )}
          <div className="space-y-4">
            {(() => {
              const maxLdUnits = maxSelectableLd;
              const ldValue = Math.min(
                formData.useMembershipLdUnits
                  ?? (formData.useMembershipLdFree === false ? 0 : maxLdUnits),
                maxLdUnits,
              );
              const includesPs = (formData.numPremiereSuites ?? 0) > 0
                || (formData.vipPassengersInPremiereSuite ?? 0) > 0
                || (formData.nonFlyingGuestsInPremiereSuite ?? 0) > 0;
              const psEnabled = !membershipPsDisabled && includesPs && ldValue > 0;
              const psValue = psEnabled && formData.useMembershipPsFree !== false ? 1 : 0;
              return (
                <>
                  <div className={membershipLdDisabled ? 'opacity-60' : ''}>
                    <p className="text-sm font-medium text-[#0f2942] mb-2">Use free LD entry credit</p>
                    <CreditQuantityBar
                      value={ldValue}
                      max={maxLdUnits}
                      disabled={membershipLdDisabled}
                      accent="rgb(220,181,21)"
                      testId="edit-use-membership-ld-free"
                      onChange={(next) => onFormChange({
                        useMembershipLdUnits: next,
                        useMembershipLdFree: next > 0,
                        ...(next <= 0 ? { useMembershipPsFree: false } : {}),
                      })}
                    />
                    <p className="text-xs text-gray-500 mt-1.5">
                      Required for pure LD free entry and for paid PS 40% off (burns 1 LD). Qty 0 → full PS base. Mixed + free PS: dual-quota ticket only, LD room stays charged.
                      {maxLdUnits > 1 ? ' Member and registered spouse can each use a credit when they sit in Lounge Deluxe or Premiere Suite. Choosing 1 of 2 uses the Lounge Deluxe seat first.' : ''}
                    </p>
                  </div>
                  <div className={psEnabled ? '' : 'opacity-60'}>
                    <p className="text-sm font-medium text-[#0f2942] mb-2">Use free PS upgrade credit</p>
                    <CreditQuantityBar
                      value={psValue}
                      max={psEnabled ? 1 : 0}
                      disabled={!psEnabled}
                      accent="rgb(22,163,74)"
                      testId="edit-use-membership-ps-free"
                      onChange={(next) => onFormChange({ useMembershipPsFree: next > 0 })}
                    />
                    <p className="text-xs text-gray-500 mt-1.5">
                      Only when this booking includes Premiere Suite, and only together with the LD credit (cannot use free PS alone).
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </Card>
  );
}

function formatQuota(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value === -1) return 'Unlimited';
  return String(value);
}