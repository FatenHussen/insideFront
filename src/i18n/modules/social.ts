/** Strings of this section, under `social.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'طلبات المكاتب نشر عقاراتها على حسابات INSIDE: جدولة المنشور ثم تسجيل رابطه',
  empty: 'لا توجد طلبات نشر',
  publish: 'تسجيل النشر',
  schedule: 'جدولة',
  reschedule: 'إعادة الجدولة',
  postUrl: 'رابط المنشور',
  openPost: 'فتح المنشور',
  postUrlHint: 'رابط يبدأ بـ https:// (حتى 500 حرف). يصل المكتب إشعار به.',
  urlInvalid: 'اكتب رابطًا كاملًا يبدأ بـ https://',
  publishTitle: 'تسجيل نشر الطلب {{reference}}',
  publishHint: 'يُسجَّل الطلب منشورًا ويُرسل الرابط إلى المكتب، ولا يمكن التراجع.',
  scheduleTitle: 'جدولة الطلب {{reference}}',
  scheduleHint: 'يصل المكتب إشعار بموعد النشر. كل جدولة تستبدل الملاحظة السابقة.',
  scheduledFor: 'موعد النشر',
  mustBeFuture: 'اختر موعدًا في المستقبل.',
  noteHint: 'لفريق INSIDE فقط ولا يراها المكتب (حتى 1000 حرف).',
  tabs: { list: 'النشر على التواصل' },
  cols: { reference: 'المرجع', listing: 'العقار', when: 'الموعد', handledBy: 'الموظف' },
  status: { new: 'جديد', scheduled: 'مجدول', published: 'منشور', cancelled: 'ملغى' },
};

export const en: typeof ar = {
  subtitle: 'Office requests to publish a listing on the INSIDE accounts: schedule the post, then record its link',
  empty: 'No publication requests',
  publish: 'Mark published',
  schedule: 'Schedule',
  reschedule: 'Reschedule',
  postUrl: 'Post URL',
  openPost: 'Open post',
  postUrlHint: 'A link starting with https:// (up to 500 characters). The office is notified with it.',
  urlInvalid: 'Enter a full link starting with https://',
  publishTitle: 'Mark request {{reference}} as published',
  publishHint: 'The request is recorded as published and the link is sent to the office. This cannot be undone.',
  scheduleTitle: 'Schedule request {{reference}}',
  scheduleHint: 'The office is notified of the publication time. Each scheduling replaces the previous note.',
  scheduledFor: 'Publication time',
  mustBeFuture: 'Pick a time in the future.',
  noteHint: 'For the INSIDE team only; the office never sees it (up to 1000 characters).',
  tabs: { list: 'Social publications' },
  cols: { reference: 'Reference', listing: 'Listing', when: 'Time', handledBy: 'Staff' },
  status: { new: 'New', scheduled: 'Scheduled', published: 'Published', cancelled: 'Cancelled' },
};

export const errorsAr: Record<string, string> = {
  SOCIAL_PUBLICATION_INVALID_TRANSITION: 'هذا الطلب منشور أو ملغى، فلا يمكن جدولته أو نشره.',
};
export const errorsEn: Record<string, string> = {
  SOCIAL_PUBLICATION_INVALID_TRANSITION: 'This request is already published or cancelled, so it cannot be scheduled or published.',
};
