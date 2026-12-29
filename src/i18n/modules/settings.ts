/** Strings of this section, under `settings.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'الكتالوج، المصادقة، أسعار الصرف، وإعدادات مطابقة الطلبات',
  matchMargin: 'هامش ميزانية المطابقة (%)',
  tabs: { auth: 'المصادقة', rates: 'أسعار الصرف', requests: 'مطابقة الطلبات' },
  catalog: {
    regions: 'المناطق', neighborhoods: 'الأحياء', 'property-types': 'أنواع العقار',
    'property-purposes': 'أغراض العقار', attributes: 'الخصائص', 'attribute-options': 'خيارات الخصائص',
  },
  cols: { code: 'الرمز', name: 'الاسم', pair: 'الزوج', rate: 'السعر', effective: 'ساري من' },
  auth: {
    otp_length: 'طول رمز التحقق',
    otp_expiration_seconds: 'انتهاء رمز التحقق (ثوانٍ)',
    otp_resend_cooldown_seconds: 'مهلة إعادة الإرسال (ثوانٍ)',
    otp_attempt_limit: 'حد محاولات الرمز',
    otp_hourly_limit: 'حد الرموز في الساعة',
    otp_daily_limit: 'حد الرموز في اليوم',
    otp_lockout_seconds: 'مدة القفل (ثوانٍ)',
    otp_ip_hourly_limit: 'حد العنوان في الساعة',
    otp_device_hourly_limit: 'حد الجهاز في الساعة',
    staff_login_attempt_limit: 'حد محاولات دخول الموظف',
    staff_login_lockout_seconds: 'قفل دخول الموظف (ثوانٍ)',
    staff_session_inactivity_seconds: 'انتهاء الجلسة بالخمول (ثوانٍ)',
  },
};

export const en: typeof ar = {
  subtitle: 'Catalog, authentication, exchange rates, and request matching',
  matchMargin: 'Match budget margin (%)',
  tabs: { auth: 'Authentication', rates: 'Exchange rates', requests: 'Request matching' },
  catalog: {
    regions: 'Regions', neighborhoods: 'Neighborhoods', 'property-types': 'Property types',
    'property-purposes': 'Property purposes', attributes: 'Attributes', 'attribute-options': 'Attribute options',
  },
  cols: { code: 'Code', name: 'Name', pair: 'Pair', rate: 'Rate', effective: 'Effective from' },
  auth: {
    otp_length: 'OTP length',
    otp_expiration_seconds: 'OTP expiry (seconds)',
    otp_resend_cooldown_seconds: 'OTP resend cooldown (seconds)',
    otp_attempt_limit: 'OTP attempt limit',
    otp_hourly_limit: 'OTP hourly limit',
    otp_daily_limit: 'OTP daily limit',
    otp_lockout_seconds: 'Lockout (seconds)',
    otp_ip_hourly_limit: 'IP hourly limit',
    otp_device_hourly_limit: 'Device hourly limit',
    staff_login_attempt_limit: 'Staff login attempt limit',
    staff_login_lockout_seconds: 'Staff login lockout (seconds)',
    staff_session_inactivity_seconds: 'Session inactivity (seconds)',
  },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
