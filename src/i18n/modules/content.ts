/** Strings of this section, under `content.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'اللافتات وشاشات الافتتاح والحملات',
  placement: 'الموضع',
  startsAt: 'يبدأ في',
  endsAt: 'ينتهي في',
  link: 'الرابط',
  category: 'التصنيف',
  recipients: 'المستلمون',
  body: 'النص',
  send: 'إرسال',
  cancel: 'إلغاء الحملة',
  tabs: { banners: 'اللافتات', screens: 'شاشات الافتتاح', campaigns: 'الحملات' },
  screens: {
    subtitle: 'صور ونصوص شاشة البداية وشاشة الترحيب في التطبيق',
    splash: { title: 'شاشة البداية', hint: 'أول شاشة تظهر عند فتح التطبيق' },
    welcome: { title: 'شاشة الترحيب', hint: 'تظهر قبل إنشاء الحساب أو تسجيل الدخول' },
    image: 'صورة الخلفية',
    noImage: 'لم تُرفع صورة بعد، فيعرض التطبيق صورته الافتراضية.',
    uploadImage: 'رفع صورة الخلفية',
    replaceImage: 'استبدال صورة الخلفية',
    imageHint: 'JPG أو PNG أو WebP حتى 8 ميغابايت. يُفضّل مقاس عمودي.',
    lang: { ar: 'عربي', en: 'إنجليزي' },
    fields: {
      tagline: 'الشعار النصي', location: 'الموقع', headline: 'العنوان', body: 'الوصف',
      primary_cta: 'زر إنشاء الحساب', secondary_cta: 'زر التصفح كزائر', tertiary_cta: 'رابط تسجيل الدخول',
    },
  },
  cols: { title: 'العنوان' },
  bannerStatus: { inactive: 'غير نشط', scheduled: 'مجدول', live: 'ظاهر', expired: 'منتهٍ' },
};

export const en: typeof ar = {
  subtitle: 'Banners, launch screens and campaigns',
  placement: 'Placement',
  startsAt: 'Starts at',
  endsAt: 'Ends at',
  link: 'Link',
  category: 'Category',
  recipients: 'Recipients',
  body: 'Body',
  send: 'Send',
  cancel: 'Cancel campaign',
  tabs: { banners: 'Banners', screens: 'Launch screens', campaigns: 'Campaigns' },
  screens: {
    subtitle: 'Images and copy for the app’s splash and welcome screens',
    splash: { title: 'Splash screen', hint: 'The first screen shown when the app opens' },
    welcome: { title: 'Welcome screen', hint: 'Shown before creating an account or signing in' },
    image: 'Background image',
    noImage: 'No image uploaded yet, so the app shows its built-in image.',
    uploadImage: 'Upload background image',
    replaceImage: 'Replace background image',
    imageHint: 'JPG, PNG or WebP up to 8 MB. Portrait works best.',
    lang: { ar: 'Arabic', en: 'English' },
    fields: {
      tagline: 'Tagline', location: 'Location', headline: 'Headline', body: 'Description',
      primary_cta: 'Create account button', secondary_cta: 'Browse as guest button', tertiary_cta: 'Sign-in link',
    },
  },
  cols: { title: 'Title' },
  bannerStatus: { inactive: 'Inactive', scheduled: 'Scheduled', live: 'Live', expired: 'Expired' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
