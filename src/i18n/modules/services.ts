/** Strings of this section, under `services.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'طلبات الخدمات المضافة وأنواعها',
  claim: 'استلام الطلب',
  phone: 'هاتف مقدّم الطلب',
  tabs: { queue: 'الطلبات', catalog: 'أنواع الخدمات' },
  cols: { reference: 'المرجع', type: 'الخدمة', requester: 'مقدّم الطلب', code: 'الرمز', price: 'السعر' },
  status: { new: 'جديد', contacted: 'تم التواصل', scheduled: 'مجدول', executed: 'منفَّذ', cancelled: 'ملغى' },
};

export const en: typeof ar = {
  subtitle: 'Add-on service requests and their types',
  claim: 'Claim request',
  phone: 'Requester phone',
  tabs: { queue: 'Requests', catalog: 'Service types' },
  cols: { reference: 'Reference', type: 'Service', requester: 'Requester', code: 'Code', price: 'Price' },
  status: { new: 'New', contacted: 'Contacted', scheduled: 'Scheduled', executed: 'Executed', cancelled: 'Cancelled' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
