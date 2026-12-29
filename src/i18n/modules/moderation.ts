/** Strings of this section, under `moderation.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'كل الإعلانات، مهام التواصل مع المالك، وإعدادات التوفر والتمييز',
  search: 'بحث بالمرجع أو العنوان…',
  visibility: 'الظهور',
  perPage: 'عدد الصفوف',
  publisher: 'الناشر',
  hide: 'إخفاء الإعلان',
  unhide: 'إظهار الإعلان',
  resolve: 'إغلاق المهمة',
  tabs: { list: 'الإعلانات', tasks: 'مهام التواصل', settings: 'الإعدادات' },
  cols: { reference: 'المرجع', title: 'العنوان', price: 'السعر' },
  status: {
    draft: 'مسودة', pending_review: 'بانتظار المراجعة', published: 'منشور',
    rejected: 'مرفوض', changes_requested: 'طُلبت تعديلات',
  },
  vis: { public: 'ظاهر', hidden: 'مخفي', archived: 'مؤرشف' },
  settings: {
    availability_interval_days: 'فترة تأكيد التوفر (أيام)',
    availability_response_days: 'مهلة الرد على التوفر (أيام)',
    featured_duration_days: 'مدة التمييز (أيام)',
  },
};

export const en: typeof ar = {
  subtitle: 'All listings, owner contact tasks, and availability and featuring settings',
  search: 'Search by reference or title…',
  visibility: 'Visibility',
  perPage: 'Rows',
  publisher: 'Publisher',
  hide: 'Hide listing',
  unhide: 'Unhide listing',
  resolve: 'Resolve task',
  tabs: { list: 'Listings', tasks: 'Contact tasks', settings: 'Settings' },
  cols: { reference: 'Reference', title: 'Title', price: 'Price' },
  status: {
    draft: 'Draft', pending_review: 'Pending review', published: 'Published',
    rejected: 'Rejected', changes_requested: 'Changes requested',
  },
  vis: { public: 'Public', hidden: 'Hidden', archived: 'Archived' },
  settings: {
    availability_interval_days: 'Availability interval (days)',
    availability_response_days: 'Availability response window (days)',
    featured_duration_days: 'Featuring duration (days)',
  },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
