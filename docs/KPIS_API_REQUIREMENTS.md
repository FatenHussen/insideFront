# INSIDE — واجهات صفحة المؤشرات والمخططات

**التاريخ:** 2026-12-22  
**الجمهور:** فريق الباك وفريق اللوحة.  
**الشاشة:** `/kpis` — `FR-ADM-10`  
**البادئة:** `/api/v1/admin`  
**المرجع الحالي:** `inside-backend/docs/DASHBOARD_API.md` §7.2 و§20.1 و§26 و§27

هذا الملف يحدد كل رقم وكل مخطط تحتاجه صفحة المؤشرات، والمسار الذي يغذّيه، وشكل الاستجابة. المسارات الموجودة اليوم تكفي لبطاقات الفترة والمقارنة والأهداف واللقطة. **المخططات اليومية والأسبوعية تحتاج مساراً جديداً** لأن `GET /metrics` يعيد مجاميع الفترة فقط، بلا نقاط زمنية.

---

## 1. الجواب المختصر

| الحالة | المسارات |
| --- | --- |
| موجودة اليوم وتستخدمها الشاشة | `GET /dashboard/capabilities` · `GET /dashboard/overview` · `GET /notifications/counters` · `GET /reviews/summary` · `GET /metrics` · `GET /metrics/export` |
| مطلوبة من الباك لإكمال المخططات الاحترافية | `GET /metrics/series` |
| اختيارية لاحقاً، غير لازمة لإطلاق المخططات | `GET /metrics/breakdown` |

اللوحة ترسم اليوم كل مخطط يمكن اشتقاقه من المجاميع الحالية: الأهداف، المقارنة، مسارات التحويل، المعدلات، العمولات لكل عملة، زمن الاستجابة، طابور العمل، طوابير المراجعة، واللقطة. مخطط الاتجاه اليومي يظهر في وضع التجربة، ويختفي على الإنتاج إلى أن يُنشر `GET /metrics/series`. اللوحة لا تختلق نقاطاً يومية من المجموع.

---

## 2. عقد مشترك

نفس عقد بقية لوحة التحكم:

| البند | المطلوب |
| --- | --- |
| المصادقة | `Authorization: Bearer <access token>` بعد MFA |
| الغلاف | نجاح `{ success, data, meta }` · فشل `{ success: false, error: { code, message, details } }` |
| التواريخ | `from` و`to` تواريخ `YYYY-MM-DD`. `from` من بداية اليوم، `to` حتى نهاية اليوم |
| الفترة الافتراضية | آخر 30 يوماً |
| الحد الأقصى | 400 يوماً، وإلا `422 VALIDATION_ERROR` |
| الإطلاق | إن ضُبط `INSIDE_LAUNCH_AT` يُقصّ `from` إلى تاريخ الإطلاق |
| الفترة السابقة | نفس الطول مباشرة قبل `from`، مقصوصة عند الإطلاق. إن لم يبقَ منها شيء: `previous_period` و`previous_metrics` = `null` |
| المال | نصوص عشرية لكل عملة. لا تحويل ولا جمع بين العملات |
| الصفر والغياب | في `/metrics` الصفر رقم حقيقي. في `/dashboard/overview` و`/notifications/counters` و`/reviews/summary` غياب المفتاح يعني لا صلاحية، وليس صفراً |
| بوابات D2/D3 | مفاتيح الدفع والاستثمار تغيب كلياً ما دامت البوابة مغلقة |

صلاحيات الشاشة:

| الصلاحية | الأثر |
| --- | --- |
| موظف مصادَق | يرى `/kpis` وعدّادات `overview` المسموح له بها |
| `analytics.view` | تقرير الفترة والمخططات المشتقة منه، وسلسلة `/metrics/series` عند وجودها |
| `analytics.export` | زر تصدير CSV |
| `listings.review` | مخطط طوابير المراجعة من `/reviews/summary` |

---

## 3. المسارات الموجودة التي تستهلكها الشاشة

### 3.1 `GET /dashboard/capabilities`

يبني صلاحيات الحساب. قسم `analytics` يظهر عند `analytics.view`. إجراء `export` يظهر عند `analytics.export`.

### 3.2 `GET /dashboard/overview`

اللقطة الحالية. كل مفتاح يظهر فقط مع صلاحيته.

```json
{
  "data": {
    "metrics": {
      "staff_active": 12,
      "staff_suspended": 1,
      "roles_total": 7,
      "customers_active": 4210,
      "customers_suspended": 9,
      "organizations_verified": 85,
      "organizations_suspended": 2,
      "organization_verifications_pending": 6,
      "subscriptions_active": 70,
      "promotions_active": 4
    }
  }
}
```

| المفتاح | الصلاحية | استخدام المخطط |
| --- | --- | --- |
| `staff_active`, `staff_suspended` | `staff.view` | حلقة الفريق: نشط / موقوف |
| `roles_total` | `roles.view` | بطاقة الأدوار |
| `customers_active`, `customers_suspended` | `customers.view` | حلقة العملاء |
| `organizations_verified`, `organizations_suspended` | `organizations.view` | حلقة المكاتب |
| `organization_verifications_pending` | `organizations.review` | شارة الانتظار |
| `subscriptions_active` | `subscriptions.view` | بطاقة الاشتراكات |
| `promotions_active` | `promotions.view` | بطاقة الترويج |

### 3.3 `GET /notifications/counters`

يغذي طابور العمل وشاراته. غياب المفتاح يخفي الصف.

| مفتاح اللوحة | المصدر |
| --- | --- |
| المراجعة | `reviews_pending` + `duplicates_pending` + `reports_pending` + `office_verifications_pending` |
| العقارات | `listing_contact_tasks` |
| صندوق الطلبات | `property_requests_pending_review` + `property_requests_new_responses` + `property_requests_no_response` |
| الاستفسارات | `inquiries_unassigned` + `inquiries_assigned_open` |
| الخدمات | `service_requests_unassigned` + `service_requests_assigned_open` |
| الاستثمار | `investment_reviews_pending` + `capability_requests_pending` عند بوابة D3 |

### 3.4 `GET /reviews/summary`

مخطط تكوين طابور المراجعة. الصلاحية `listings.review`.

```json
{
  "data": {
    "queues": { "new": 12, "edited": 4, "duplicates": 3, "reported": 2, "offices": 5 }
  }
}
```

`reported` يظهر فقط مع `listing_reports.manage`. `offices` يظهر فقط مع `organizations.review`. المفتاح الغائب لا يُرسم.

### 3.5 `GET /metrics?from&to`

المصدر الأساسي لإحصاءات الفترة. الصلاحية `analytics.view`. الاستجابة الحالية في §27.1 تبقى كما هي.

كل مفتاح في `metrics` و`previous_metrics` يُعرض كبطاقة رقم مع نسبة التغيّر، ويدخل مخطط المقارنة بين الفترتين.

| المفتاح | البطاقة | المخطط المشتق من المجموع |
| --- | --- | --- |
| `requests_submitted` | طلبات مُرسلة | مقارنة الفترتين، مسار الطلب المُرسل ← الحقيقي |
| `genuine_requests` | طلبات حقيقية | مقارنة، قبول الطلبات = الحقيقي ÷ المُرسل، هدف البرنامج |
| `listings_published` | عقارات منشورة | مقارنة، تواصل لكل عقار = النقرات ÷ المنشور |
| `office_contact_clicks` | نقرات التواصل | مقارنة، معدل التواصل |
| `inquiries` | استفسارات | مقارنة، مسار الاستفسار ← الصفقة |
| `deals` | صفقات | مقارنة، تحويل الاستفسار = الصفقات ÷ الاستفسارات |
| `commissions_collected` | عمولة لكل عملة | أعمدة المقارنة لكل عملة على حدة |
| `offices_verified` | مكاتب وُثّقت | مقارنة، مسار المكاتب |
| `trials_started` | تجارب بدأت | مقارنة، تحويل التجربة = التحويل ÷ التجارب |
| `subscriptions_activated` | اشتراكات فُعّلت | مقارنة |
| `trial_conversions` | تحويل من التجربة | مقارنة ومعدل التحويل |
| `average_review_seconds` | متوسط زمن المراجعة | عمودا الحالية والسابقة. `null` = لا بيانات |
| `average_first_offer_seconds` | متوسط زمن أول عرض | عمودا الحالية والسابقة. `null` = لا بيانات |
| `service_requests` | طلبات خدمات | مقارنة |
| `payments_succeeded` | دفعات ناجحة · بوابة `payments` | مقارنة |
| `payments_collected` | محصّل لكل عملة · بوابة `payments` | أعمدة لكل عملة |
| `payments_by_purpose` | عدد الدفعات لكل غرض · بوابة `payments` | حلقة الأغراض: `subscription_new`، `subscription_renewal`، `listing_featuring`، `promotion` |
| `investment_projects_published` | مشاريع منشورة · بوابة `investments` | مقارنة |
| `investment_opportunities_published` | فرص منشورة · بوابة `investments` | مقارنة |
| `investment_interests` | تسجيلات اهتمام · بوابة `investments` | مقارنة |

الأهداف من نفس الاستجابة، تراكمية حتى `to`:

| المفتاح | الهدف | المخطط |
| --- | --- | --- |
| `targets.genuine_requests` | 1000 | قوس التقدّم + المتبقي |
| `targets.subscribed_offices` | 50 | قوس التقدّم + المتبقي |

### 3.6 `GET /metrics/export?from&to`

تصدير CSV الحالي في §27.2 يبقى كما هو. الصلاحية `analytics.export`. الأعمدة: `metric, current, previous`.

---

## 4. المسار الجديد المطلوب: `GET /metrics/series`

هذا المسار هو ما ينقص المخططات اليومية. بدونه لا يمكن رسم اتجاه الطلب أو التحويل أو العمولة أو زمن الاستجابة عبر أيام الفترة.

`GET /admin/metrics/series`  
**الصلاحية:** `analytics.view`  
**بلا ترقيم**

### 4.1 Query

| الحقل | القواعد |
| --- | --- |
| `from` | اختياري، تاريخ. نفس قواعد §27.0 |
| `to` | اختياري، تاريخ بعد `from`. نفس قواعد §27.0 |
| `interval` | اختياري: `day` أو `week`. الافتراضي: `day` إذا كان طول الفترة ≤ 45 يوماً، وإلا `week` |

قواعد الفترة والمقارنة والإطلاق والحد الأقصى 400 يوم مطابقة لـ `GET /metrics`.

### 4.2 الاستجابة

```json
{
  "data": {
    "period": { "from": "2026-11-22T00:00:00.000000Z", "to": "2026-12-22T23:59:59.999999Z" },
    "previous_period": { "from": "2026-10-23T00:00:00.000000Z", "to": "2026-11-22T00:00:00.000000Z" },
    "launch_at": "2026-10-01T00:00:00.000000Z",
    "interval": "day",
    "points": [
      {
        "start": "2026-11-22T00:00:00.000000Z",
        "end": "2026-11-22T23:59:59.999999Z",
        "metrics": {
          "genuine_requests": 4,
          "requests_submitted": 6,
          "listings_published": 3,
          "office_contact_clicks": 14,
          "inquiries": 2,
          "deals": 0,
          "commissions_collected": { "SYP": "150000.0000" },
          "offices_verified": 0,
          "trials_started": 1,
          "subscriptions_activated": 0,
          "trial_conversions": 0,
          "average_review_seconds": 1620,
          "average_first_offer_seconds": null,
          "service_requests": 1
        }
      }
    ],
    "previous_points": [
      {
        "start": "2026-10-23T00:00:00.000000Z",
        "end": "2026-10-23T23:59:59.999999Z",
        "metrics": { "genuine_requests": 3, "requests_submitted": 5 }
      }
    ]
  }
}
```

### 4.3 قواعد النقاط

- كل نقطة تغطي فترة نصف مفتوحة `[start, end)` داخل الفترة المطلوبة، بنفس تعريف مؤشرات §27.1.
- `interval=day`: نقطة لكل يوم تقويمي داخل الفترة بعد قصّ الإطلاق. يوم بلا أحداث يعيد أصفاراً، والمتوسطات `null`.
- `interval=week`: نقطة لكل أسبوع يبدأ يوم الاثنين UTC، مع قصّ أول وآخر نقطة على حدود الفترة.
- مجموع نقاط العدّ داخل الفترة يجب أن يساوي نفس المفتاح في `GET /metrics` لنفس `from`/`to`. هذا شرط قبول للمسار.
- `commissions_collected` و`payments_collected` كائنات عملة ← نص. العملة الغائبة في يوم معيّن لا تُرسل، واللوحة تعاملها كصفر عند الرسم.
- مفاتيح D2/D3 تظهر في كل نقطة فقط حين تكون بوابتها مفتوحة، كما في التقرير.
- `previous_points` بنفس `interval` ونفس طول الفترة السابقة. إن كانت `previous_period = null` تكون `previous_points = null`.
- لا تُملأ الأيام بقيم تقديرية. اليوم الفارغ صفر أو `null` حسب نوع المؤشر.
- الترتيب تصاعدي حسب `start`.

### 4.4 الأخطاء

| الحالة | الرمز |
| --- | --- |
| بلا توكن أو توكن منتهٍ | `401` |
| بلا `analytics.view` | `403 FORBIDDEN` |
| `to` ≤ `from` أو تاريخ غير صالح أو `interval` غير معروف | `422 VALIDATION_ERROR` |
| الفترة أطول من 400 يوم | `422 VALIDATION_ERROR` بلا `details` |

### 4.5 المخططات التي يعتمد عليها هذا المسار

| المخطط | المفاتيح في كل نقطة |
| --- | --- |
| اتجاه الطلب والعرض | `requests_submitted`, `genuine_requests`, `listings_published`, `office_contact_clicks`, `inquiries`, `service_requests` |
| اتجاه التحويل | `inquiries`, `deals`, `trials_started`, `subscriptions_activated`, `trial_conversions`, `offices_verified` |
| اتجاه العمولة | `commissions_collected` لكل عملة على حدة |
| اتجاه زمن الاستجابة | `average_review_seconds`, `average_first_offer_seconds` |
| اتجاه الدفع · D2 | `payments_succeeded`, `payments_collected` |
| اتجاه الاستثمار · D3 | `investment_projects_published`, `investment_opportunities_published`, `investment_interests` |
| مقارنة الاتجاه مع الفترة السابقة | نفس المفتاح في `previous_points` بمحاذاة ترتيب النقطة، لا بمحاذاة التاريخ التقويمي |

إلى أن يُنشر المسار: اللوحة تستدعيه، وإن عاد `404` تخفي مخططات الاتجاه وتُبقي مخططات المجاميع. لا تعتبر 404 خطأ صفحة.

---

## 5. مسار اختياري لاحقاً: `GET /metrics/breakdown`

غير مطلوب لإطلاق المخططات الحالية. يفيد إن أردنا لاحقاً توزيع الفترة حسب المنطقة أو نوع العرض أو الباقة.

`GET /admin/metrics/breakdown?from&to&dimension=`  
**الصلاحية:** `analytics.view`

| `dimension` | الصفوف |
| --- | --- |
| `region` | كل منطقة في الكتالوج |
| `listing_purpose` | بيع / إيجار |
| `package` | كل باقة اشتراك |

كل صف: `key`, `label`, ونفس مفاتيح العدّ ذات الصلة. المبالغ تبقى لكل عملة. لا يُبنى في اللوحة قبل تثبيت العقد.

---

## 6. خريطة الشاشة: كل كتلة ومصدرها

| كتلة الشاشة | المصدر اليوم | يحتاج `/metrics/series` |
| --- | --- | --- |
| فلاتر الفترة والتصدير | `GET /metrics` + `GET /metrics/export` | لا |
| طابور العمل | `GET /notifications/counters` | لا |
| تكوين طوابير المراجعة | `GET /reviews/summary` | لا |
| أقواس أهداف البرنامج | `GET /metrics` → `targets` | لا |
| بطاقات الطلب والعرض والتحويل مع نسبة التغيّر | `GET /metrics` | لا |
| أعمدة الفترة الحالية مقابل السابقة | `GET /metrics` | لا |
| معدلات القبول والتحويل والتواصل | مشتقة في اللوحة من مجاميع `GET /metrics` | لا |
| مسارا التحويل | مشتقان من مجاميع `GET /metrics` | لا |
| أعمدة العمولة لكل عملة | `GET /metrics` → `commissions_collected` | لا |
| أعمدة زمن المراجعة وأول عرض | `GET /metrics` | لا |
| حلقات الدفع حسب الغرض | `payments_by_purpose` عند فتح البوابة | لا |
| بطاقات الاستثمار | مفاتيح الاستثمار عند فتح البوابة | لا |
| حلقات اللقطة الحالية | `GET /dashboard/overview` | لا |
| اتجاه يومي/أسبوعي لكل المؤشرات أعلاه | غير متوفر | نعم |

المعدلات تُحسب في اللوحة ولا تُطلب من الباك:

- قبول الطلبات = `genuine_requests / requests_submitted`
- تحويل الاستفسار = `deals / inquiries`
- تحويل التجربة = `trial_conversions / trials_started`
- تواصل لكل عقار = `office_contact_clicks / listings_published`

إن كان المقام صفراً يظهر `—`.

---

## 7. ما لا تحتاجه اللوحة من الباك

- لا مسار منفصل لكل مخطط. تقرير واحد وسلسلة واحدة يكفيان.
- لا تحويل عملات ولا مجموع عبر العملات.
- لا تقدير أو تعبئة للأيام الفارغة.
- لا تجميع يومي داخل المتصفح عبر استدعاء `GET /metrics` مرة لكل يوم.
- لا إخفاء مؤشر داخل `/metrics` حسب صلاحية جزئية. حامل `analytics.view` يرى كل مفاتيح المرحلة المفتوحة.

---

## 8. قائمة تحقق للباك

- [ ] `GET /metrics` و`GET /metrics/export` يعملان كما في §27 على البيئة التي تتصل بها اللوحة.
- [ ] `GET /metrics/series` يعيد نقاطاً مرتبة، ومجموع العدّ يطابق `GET /metrics` لنفس الفترة.
- [ ] الفترة السابقة في السلسلة بنفس الطول، أو `null` بعد الإطلاق.
- [ ] المتوسطات `null` في النقطة التي لا بيانات فيها.
- [ ] المال لكل عملة كنص، بلا تحويل.
- [ ] مفاتيح الدفع والاستثمار تغيب مع البوابة المغلقة، وتظهر في التقرير والسلسلة معاً عند فتحها.
- [ ] بلا `analytics.view` يعيد المساران `403`.
- [ ] فترة أطول من 400 يوم تعيد `422`.
- [ ] حساب التجربة يملك `analytics.view` و`analytics.export` حتى تظهر الفلاتر والتصدير والمخططات.

---

## 9. وضع اللوحة إلى حين نشر السلسلة

| البيئة | السلوك |
| --- | --- |
| التجربة (`VITE_API_MODE=mock`) | السلسلة مولَّدة محلياً، وكل المخططات ظاهرة |
| الإنتاج قبل نشر المسار | مخططات المجاميع تعمل من `GET /metrics`. مخطط الاتجاه يختفي بعد `404` |
| الإنتاج بعد نشر المسار | مخطط الاتجاه يظهر بلا تغيير في عقد `GET /metrics` |
