/** Strings of this section, under `services.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'طلبات الخدمات المضافة وأنواعها',
  claim: 'استلام الطلب',
  phone: 'هاتف مقدّم الطلب',
  tabs: { queue: 'الطلبات', catalog: 'أنواع الخدمات' },
  cols: { reference: 'المرجع', type: 'الخدمة', requester: 'مقدّم الطلب', code: 'الرمز', price: 'السعر', order: 'الترتيب' },
  status: { new: 'جديد', contacted: 'تم التواصل', scheduled: 'مجدول', executed: 'منفَّذ', cancelled: 'ملغى' },
  types: {
    subtitle: 'الخدمات التي يطلبها العملاء من التطبيق. تُتابَع هاتفياً ولا دفع داخل التطبيق.',
    add: 'إضافة خدمة',
    createTitle: 'إضافة نوع خدمة',
    editTitle: 'تعديل «{{name}}»',
    code: 'الرمز',
    codeHint: 'يبدأ بحرف لاتيني صغير، ثم أحرف صغيرة وأرقام و _. لا يتغير بعد الإنشاء.',
    codeLocked: 'الرمز ثابت بعد الإنشاء.',
    nameAr: 'الاسم بالعربية', nameEn: 'الاسم بالإنجليزية',
    descriptionAr: 'الوصف بالعربية', descriptionEn: 'الوصف بالإنجليزية',
    priceAmount: 'السعر', priceCurrency: 'العملة',
    priceHint: 'اترك السعر فارغاً ليظهر في التطبيق «يحدد عند التواصل». السعر للعرض فقط.',
    currencyHint: '3 أحرف لاتينية كبيرة، مثل USD.',
    onContact: 'يحدد عند التواصل',
    order: 'ترتيب العرض',
    orderHint: 'من 0 إلى 100000، والأصغر يظهر أولاً.',
    active: 'نشطة',
    activeHint: 'الخدمة غير النشطة لا تظهر في التطبيق.',
    deleteTitle: 'حذف «{{name}}»؟',
    deleteHint: 'لا يمكن التراجع عن الحذف. النوع الذي له طلبات لا يُحذف؛ عطّله بدلاً من ذلك.',
  },
};

export const en: typeof ar = {
  subtitle: 'Add-on service requests and their types',
  claim: 'Claim request',
  phone: 'Requester phone',
  tabs: { queue: 'Requests', catalog: 'Service types' },
  cols: { reference: 'Reference', type: 'Service', requester: 'Requester', code: 'Code', price: 'Price', order: 'Order' },
  status: { new: 'New', contacted: 'Contacted', scheduled: 'Scheduled', executed: 'Executed', cancelled: 'Cancelled' },
  types: {
    subtitle: 'The services customers request from the app. They are followed up by phone; nothing is paid in the app.',
    add: 'Add service',
    createTitle: 'Add service type',
    editTitle: 'Edit “{{name}}”',
    code: 'Code',
    codeHint: 'Starts with a lowercase Latin letter, then lowercase letters, digits and _. It cannot change after creation.',
    codeLocked: 'The code is fixed after creation.',
    nameAr: 'Arabic name', nameEn: 'English name',
    descriptionAr: 'Arabic description', descriptionEn: 'English description',
    priceAmount: 'Price', priceCurrency: 'Currency',
    priceHint: 'Leave the price empty and the app shows “Set on contact”. The price is for display only.',
    currencyHint: '3 uppercase Latin letters, e.g. USD.',
    onContact: 'Set on contact',
    order: 'Display order',
    orderHint: '0 to 100000; lower shows first.',
    active: 'Active',
    activeHint: 'Inactive services are hidden from the app.',
    deleteTitle: 'Delete “{{name}}”?',
    deleteHint: 'Deleting cannot be undone. A type that has requests cannot be deleted; deactivate it instead.',
  },
};

export const errorsAr: Record<string, string> = {
  SERVICE_TYPE_IN_USE: 'لهذا النوع طلبات، فلا يمكن حذفه. عطّله بدلاً من ذلك.',
};
export const errorsEn: Record<string, string> = {
  SERVICE_TYPE_IN_USE: 'This type has requests, so it cannot be deleted. Deactivate it instead.',
};
