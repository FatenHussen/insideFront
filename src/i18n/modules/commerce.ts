/** Strings of this section, under `commerce.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  price: 'السعر',
  duration: 'المدة (أيام)',
  listingLimit: 'حد الإعلانات',
  endsAt: 'ينتهي في',
  scheduled: 'تغيير مجدول',
  cancelScheduled: 'إلغاء التخفيض المجدول',
  discountType: 'الخصم',
  uses: 'الاستخدام',
  validUntil: 'صالح حتى',
  revoke: 'إلغاء الخصم',
  source: 'المصدر',
  placement: 'الموضع',
  cancel: 'إلغاء الترويج',
  cols: { code: 'الرمز', name: 'الاسم', package: 'الباقة', organization: 'المكتب', target: 'الهدف' },
  sources: { manual: 'يدوي', paid: 'مدفوع' },
};

export const en: typeof ar = {
  price: 'Price',
  duration: 'Duration (days)',
  listingLimit: 'Listing limit',
  endsAt: 'Ends at',
  scheduled: 'Scheduled change',
  cancelScheduled: 'Cancel scheduled downgrade',
  discountType: 'Discount',
  uses: 'Uses',
  validUntil: 'Valid until',
  revoke: 'Revoke discount',
  source: 'Source',
  placement: 'Placement',
  cancel: 'Cancel promotion',
  cols: { code: 'Code', name: 'Name', package: 'Package', organization: 'Office', target: 'Target' },
  sources: { manual: 'Manual', paid: 'Paid' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
