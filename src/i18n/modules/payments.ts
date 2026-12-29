/** Strings of this section, under `payments.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'الدفعات وحركات الحساب وإعدادات التحصيل',
  reconcile: 'مطابقة',
  fulfil: 'تنفيذ الاستحقاق',
  method: 'وسيلة الدفع',
  reconciliation: 'المطابقة',
  fulfilError: 'خطأ التنفيذ',
  gatewayCurrency: 'عملة البوابة',
  checkoutExpiry: 'انتهاء جلسة الدفع (دقائق)',
  featuring: 'خيارات التمييز',
  methods: 'الوسائل',
  tabs: { payments: 'الدفعات', transactions: 'حركات الحساب', settings: 'إعدادات الدفع' },
  cols: { reference: 'المرجع', purpose: 'الغرض', amount: 'المبلغ', type: 'النوع' },
};

export const en: typeof ar = {
  subtitle: 'Payments, account transactions, and collection settings',
  reconcile: 'Reconcile',
  fulfil: 'Fulfil entitlement',
  method: 'Payment method',
  reconciliation: 'Reconciliation',
  fulfilError: 'Fulfilment error',
  gatewayCurrency: 'Gateway currency',
  checkoutExpiry: 'Checkout expiry (minutes)',
  featuring: 'Featuring options',
  methods: 'Methods',
  tabs: { payments: 'Payments', transactions: 'Account transactions', settings: 'Payment settings' },
  cols: { reference: 'Reference', purpose: 'Purpose', amount: 'Amount', type: 'Type' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
