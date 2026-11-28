import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Flag,
  KeyRound,
  ListChecks,
  MessageCircle,
  ReceiptText,
  Scale,
  ShieldCheck,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications';
import { t } from '../i18n';

const TYPE_ICON = {
  NEW_MESSAGE: MessageCircle,
  LISTING_APPROVED: CheckCircle2,
  LISTING_REJECTED: XCircle,
  DEPOSIT_REQUEST: Wallet,
  RENTAL_CONFIRMED: KeyRound,
  DEPOSIT_PAID: Wallet,
  DEPOSIT_COMPLETED: CheckCircle2,
  DEPOSIT_CANCELLED: XCircle,
  DEPOSIT_DISPUTED: AlertTriangle,
  DEPOSIT_RESOLVED: Scale,
  TOPUP_SUCCESS: Wallet,
  TOPUP_FAILED: AlertTriangle,
  BOOST_PURCHASED: Zap,
  BOOST_EXPIRING: Clock,
  LISTING_PENDING: ListChecks,
  IDENTITY_SUBMITTED: ShieldCheck,
  IDENTITY_APPROVED: ShieldCheck,
  IDENTITY_REJECTED: XCircle,
  LISTING_REPORTED: Flag,
  LISTING_TAKEN_DOWN: XCircle,
  REPORT_RESOLVED: Flag,
  TENANCY_STARTED: KeyRound,
  TENANCY_ENDED: KeyRound,
  RENT_BILL_ISSUED: ReceiptText,
  RENT_BILL_DUE_SOON: Clock,
  RENT_BILL_OVERDUE: AlertTriangle,
  RENT_TRANSFER_REPORTED: Wallet,
  RENT_TRANSFER_NOT_RECEIVED: AlertTriangle,
  RENT_BILL_PAID: CheckCircle2,
  RENT_BILL_CANCELLED: XCircle,
  RENT_BILLING_DUE: ReceiptText,
};

function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return t('Vừa xong');
  if (mins < 60) return t('{0} phút trước', [mins]);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('{0} giờ trước', [hours]);
  return t('{0} ngày trước', [Math.floor(hours / 24)]);
}

export default function NotificationBell() {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unreadCount > 0 ? t('Thông báo, {0} chưa đọc', [unreadCount]) : t('Thông báo')}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-20 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_24px_48px_-24px_rgba(20,79,112,0.4)]">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <p className="font-semibold text-gray-900">{t('Thông báo')}</p>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-sm link-accent"
                >{t('Đánh dấu đã đọc')}</button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto">
              {notifications.length === 0 && (
                <p className="px-4 py-10 text-center text-sm text-gray-500">{t('Chưa có thông báo nào.')}</p>
              )}
              {notifications.map((n) => {
                const Icon = TYPE_ICON[n.type] || Bell;
                return (
                  <Link
                    key={n.id}
                    to={n.link || '#'}
                    onClick={() => {
                      setOpen(false);
                      if (!n.read) markRead(n.id);
                    }}
                    className="flex items-start gap-3 border-b border-gray-100 px-4 py-3 text-sm transition-colors last:border-0 hover:bg-gray-50"
                  >
                    <Icon size={16} className={`mt-0.5 flex-shrink-0 ${!n.read ? 'text-blue-700' : 'text-gray-400'}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`line-clamp-2 ${!n.read ? 'font-medium text-gray-900' : 'text-gray-600'}`}>
                        {n.message}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-blue-700" aria-label={t('Chưa đọc')} />}
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
