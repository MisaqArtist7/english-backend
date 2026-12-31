export type NotificationEventType =
  | 'placement_request_created'
  | 'placement_instructor_assigned'
  | 'placement_status_changed'
  | 'placement_completed'
  | 'order_paid'
  | 'order_rejected'
  | 'payment_failed'
  | 'class_reminder'
  | 'booking_cancelled';

export interface NotificationTemplateResult {
  title: string;
  body: string;
}

export function renderNotificationTemplate(
  eventType: NotificationEventType,
  params: Record<string, string | number | undefined> = {},
): NotificationTemplateResult {
  switch (eventType) {
    case 'placement_request_created':
      return {
        title: 'درخواست تعیین سطح کامل ثبت شد',
        body: `درخواست تعیین سطح #${params.requestId ?? ''} از طریق ${params.platform === 'eitaa' ? 'ایتا' : 'بله'} ثبت شد و در صف تخصیص استاد قرار گرفت.`,
      };
    case 'placement_instructor_assigned':
      return {
        title: 'استاد ارزیاب تعیین سطح مشخص شد',
        body: `استاد ارزیاب به درخواست تعیین سطح #${params.requestId ?? ''} تخصیص یافت. لطفاً دستورالعمل پیام‌رسان را در پنل دانشجو مشاهده کنید.`,
      };
    case 'placement_status_changed':
      return {
        title: 'به‌روزرسانی وضعیت تعیین سطح',
        body: `وضعیت درخواست تعیین سطح #${params.requestId ?? ''} به «${params.statusLabel ?? params.status ?? ''}» تغییر یافت.`,
      };
    case 'placement_completed':
      return {
        title: 'نتیجه نهایی تعیین سطح شما آماده است',
        body: `ارزیابی کامل شما توسط استاد تکمیل شد. سطح تاییدشده شما: ${params.finalLevel ?? ''}. جزئیات کامل را در پنل دانشجو ببینید.`,
      };
    case 'order_paid':
      return {
        title: 'پرداخت سفارش تایید شد',
        body: `سفارش #${params.orderId ?? ''} با موفقیت تایید و ثبت‌نام شما فعال شد.`,
      };
    case 'order_rejected':
      return {
        title: 'نیاز به بررسی مجدد فیش واریزی',
        body: `فیش ارسالی برای سفارش #${params.orderId ?? ''} تایید نشد. لطفاً توضیحات ادمین را در پنل دانشجو بررسی کنید.`,
      };
    case 'payment_failed':
      return {
        title: 'پرداخت ناموفق بود',
        body: `تراکنش سفارش #${params.orderId ?? ''} تکمیل نشد. در صورت کسر وجه، مبلغ به‌صورت خودکار توسط بانک بازگشت داده می‌شود.`,
      };
    case 'class_reminder':
      return {
        title: 'یادآوری جلسه آنلاین',
        body: `جلسه «${params.title ?? ''}» به‌زودی آغاز می‌شود.`,
      };
    case 'booking_cancelled':
      return {
        title: 'لغو رزرو جلسه',
        body: `رزرو جلسه «${params.title ?? ''}» لغو شد و اعتبار شما بازگردانده شد.`,
      };
  }
}
