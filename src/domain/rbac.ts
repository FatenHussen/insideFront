/**
 * Role-based access control for the Inside team control panel.
 *
 * Source of truth: SRS §3.9 "مصفوفة صلاحيات فريق Inside".
 * Each permission maps 1:1 to a row of that matrix, so a change in the SRS
 * is a change in exactly one line here. The Laravel API must enforce the
 * same matrix (NFR-SEC-02); the UI only uses it to shape what is shown.
 */

export const ROLES = ['admin', 'reviewer', 'followup', 'support', 'sales'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'kpis.view',               // الاطلاع على المؤشرات والتقارير
  'listings.review',         // مراجعة الإعلانات (جديدة، معدّلة، مكررة، مبلّغ عنها)
  'accounts.verify',         // توثيق المكاتب والمطوّرين والشركات
  'projects.review',         // مراجعة المشاريع والفرص وتحديثاتها
  'requests.decide',         // قبول الطلبات ورفضها ودمجها
  'requests.assign',         // إسناد الطلبات والاستفسارات
  'requests.offer',          // إرسال العروض ومتابعة الطلبات المسندة
  'inquiries.manage',        // متابعة الاستفسارات وتسجيل الصفقات والعمولات
  'commissions.collect',     // تغيير العمولة إلى «محصّلة»
  'pii.phone.reveal',        // كشف رقم باحث أو مالك (مع تسجيل الاطلاع)
  'pii.documents.view',      // الاطلاع على وثائق المكاتب (مع تسجيل الاطلاع)
  'services.manage',         // طلبات الخدمات المضافة وحالاتها
  'social.manage',           // طلبات النشر على السوشال ميديا
  'users.manage',            // دعم المستخدمين وإيقافهم وتفعيلهم
  'discounts.manage',        // عروض الخصم الخاصة
  'offices.view',            // الاطلاع على المكاتب وباقاتها (قراءة)
  'packages.manage',         // إنشاء الباقات وتعديلها والتجارب
  'promotion.manage',        // التفعيل والترويج اليدوي
  'catalog.manage',          // أنواع العقارات والصفات والأحياء وسعر الصرف
  'terms.manage',            // شروط الوساطة وإصداراتها
  'broadcast.manage',        // الإشعارات الموجّهة والرسائل الجماعية والبانرات
  'payments.view',           // الدفعات والإيصالات وحركات الحسابات
  'investment.manage',       // نشر مشاريع وفرص باسم Inside وتصدير تسجيلات الاهتمام
  'team.manage',             // إدارة أعضاء الفريق وأدوارهم
  'audit.view',              // سجل الإجراءات وسجل الاطلاع
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  admin: ALL,
  reviewer: new Set(['listings.review', 'accounts.verify', 'projects.review', 'pii.documents.view']),
  followup: new Set([
    'requests.decide', 'requests.offer', 'inquiries.manage', 'commissions.collect', 'pii.phone.reveal',
  ]),
  support: new Set([
    'pii.phone.reveal', 'services.manage', 'social.manage', 'users.manage', 'offices.view',
  ]),
  sales: new Set(['discounts.manage', 'offices.view']),
};

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && ROLE_PERMISSIONS[role].has(permission);
}

export function canAny(role: Role | undefined, permissions: readonly Permission[]): boolean {
  return permissions.some((p) => can(role, p));
}
