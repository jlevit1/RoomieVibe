import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  KeyRound,
  LayoutDashboard,
  LayoutList,
  LogOut,
  Menu,
  MessageCircle,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMyIdentityVerification } from '../services/identityService';
import NotificationBell from './NotificationBell';
import LanguageSwitch from './LanguageSwitch';
import { t } from '../i18n';

const PRIMARY_LINKS = [
  { to: '/search', label: t('Phòng trọ'), isActive: (path) => path === '/search' || /^\/listings\/\d+$/.test(path) },
  { to: '/roommates', label: t('Ở ghép'), isActive: (path) => path.startsWith('/roommates') },
  { to: '/ai-search', label: t('Trợ lý AI'), isActive: (path) => path === '/ai-search' },
];

const ROLE_LABELS = { LANDLORD: t('Chủ nhà'), USER: t('Người thuê'), ADMIN: t('Quản trị viên') };

function accountGroups(user) {
  return [
    ...(user.role === 'LANDLORD'
      ? [
          {
            label: t('Cho thuê'),
            items: [
              { to: '/listings/mine', label: t('Tin đăng của tôi'), icon: LayoutList },
              { to: '/billing', label: t('Thu tiền phòng'), icon: ReceiptText },
              { to: '/account/verify', label: t('Xác minh danh tính'), icon: ShieldCheck, verify: true },
            ],
          },
        ]
      : []),
    ...(user.role === 'ADMIN'
      ? [{ label: t('Quản trị'), items: [{ to: '/admin', label: t('Trang quản trị'), icon: LayoutDashboard }] }]
      : []),
    {
      label: t('Cá nhân'),
      items: [
        { to: '/favorites', label: t('Phòng đã lưu'), icon: Heart },
        { to: '/messages', label: t('Tin nhắn'), icon: MessageCircle },
        { to: '/wallet', label: t('Ví của tôi'), icon: Wallet },
        ...(user.role === 'USER' ? [{ to: '/bills', label: t('Hóa đơn tiền phòng'), icon: ReceiptText }] : []),
        { to: '/roommates/profile', label: t('Hồ sơ ở ghép'), icon: Users },
      ],
    },
  ];
}

const VERIFY_PILLS = {
  APPROVED: { text: t('Đã xác minh'), className: 'bg-emerald-50 text-emerald-700' },
  NONE: { text: t('Chưa xác minh'), className: 'bg-amber-50 text-amber-700' },
};

/* Shared by the desktop dropdown and the mobile panel so both list the same links. */
function AccountMenuItems({ user, verifyStatus, onLogout, itemClass }) {
  const pill = VERIFY_PILLS[verifyStatus];
  return (
    <>
      {accountGroups(user).map((group) => (
        <div key={group.label} className="py-1">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{group.label}</p>
          {group.items.map(({ to, label, icon: Icon, verify }) => (
            <Link key={to} to={to} role="menuitem" className={`${itemClass} text-gray-700 hover:text-gray-900`}>
              <Icon size={17} className="flex-shrink-0 text-gray-500" />
              <span className="flex-1 whitespace-nowrap">{label}</span>
              {verify && pill && (
                <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${pill.className}`}>{pill.text}</span>
              )}
            </Link>
          ))}
        </div>
      ))}
      <div className="mt-1 border-t border-gray-100 pt-1">
        <Link to="/account/password" role="menuitem" className={`${itemClass} text-gray-700 hover:text-gray-900`}>
          <KeyRound size={17} className="flex-shrink-0 text-gray-500" />
          <span className="flex-1">{t('Đổi mật khẩu')}</span>
        </Link>
        <button type="button" role="menuitem" onClick={onLogout} className={`${itemClass} w-full text-left text-red-600`}>
          <LogOut size={17} className="flex-shrink-0" />
          <span className="flex-1">{t('Đăng xuất')}</span>
        </button>
      </div>
    </>
  );
}

const PRIMARY_BUTTON_CLASS =
  'rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  // Refreshed on every open so the pill is right after the landlord comes back from /account/verify.
  useEffect(() => {
    if (user?.role !== 'LANDLORD' || !(menuOpen || mobileOpen)) return undefined;
    let cancelled = false;
    getMyIdentityVerification()
      .then((v) => {
        if (!cancelled) setVerifyStatus(v?.status === 'APPROVED' ? 'APPROVED' : 'NONE');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [menuOpen, mobileOpen, user?.role]);

  async function handleLogout() {
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/');
  }

  const initial = user?.fullName?.charAt(0)?.toUpperCase() || '?';
  const isLandlord = user?.role === 'LANDLORD';

  return (
    <nav className={`sticky top-0 ${mobileOpen ? 'z-50' : 'z-30'} border-b border-gray-200 bg-white/95 backdrop-blur-sm`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <div className="flex items-center gap-10">
          <Link to="/" className="text-xl font-bold tracking-tight text-blue-600">
            RoomieVibe
          </Link>

          <div className="hidden items-center gap-7 md:flex">
            {PRIMARY_LINKS.map(({ to, label, isActive }) => {
              const active = isActive(pathname);
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative text-sm font-medium transition-colors after:absolute after:-bottom-[22px] after:left-0 after:right-0 after:h-0.5 after:rounded-full ${
                    active ? 'text-gray-900 after:bg-blue-700' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="hidden items-center gap-5 md:flex">
          <LanguageSwitch />
          {!user && (
            <>
              <Link to="/register" className="text-sm font-medium text-gray-600 transition-colors hover:text-gray-900">{t('Đăng tin cho thuê')}</Link>
              <Link to="/login" className="text-sm font-medium text-gray-600 transition-colors hover:text-gray-900">{t('Đăng nhập')}</Link>
              <Link to="/register" className={PRIMARY_BUTTON_CLASS}>{t('Đăng ký')}</Link>
            </>
          )}

          {isLandlord && (
            <>
              <Link
                to="/listings/mine"
                className="hidden text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 lg:inline"
              >{t('Tin của tôi')}</Link>
              <Link to="/listings/new" className={PRIMARY_BUTTON_CLASS}>{t('Đăng tin')}</Link>
            </>
          )}

          {user?.role === 'ADMIN' && (
            <Link to="/admin" className="text-sm font-medium text-gray-600 transition-colors hover:text-gray-900">{t('Quản trị')}</Link>
          )}

          {user && <NotificationBell />}

          {user && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={t('Tài khoản')}
                className={`flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
                  menuOpen ? 'border-gray-300 bg-gray-50' : 'border-gray-200'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-700 text-sm font-semibold text-white">
                  {initial}
                </span>
                <ChevronDown size={14} className={`text-gray-500 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+10px)] w-80 rounded-2xl border border-gray-200 bg-white p-1.5 shadow-[0_20px_48px_-20px_rgba(20,79,112,0.35)]"
                >
                  <div className="flex items-center gap-3 rounded-xl bg-gray-50 px-3 py-3">
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-blue-700 font-semibold text-white">
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-900">{user.fullName}</p>
                      <p className="truncate text-xs text-gray-500">{user.email}</p>
                    </div>
                    <span className="flex-shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-600 ring-1 ring-gray-200">
                      {ROLE_LABELS[user.role] || ''}
                    </span>
                  </div>
                  <AccountMenuItems
                    user={user}
                    verifyStatus={verifyStatus}
                    onLogout={handleLogout}
                    itemClass="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-gray-100"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <LanguageSwitch className="mr-1" />
          {user && <NotificationBell />}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? t('Đóng menu') : t('Mở menu')}
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {mobileOpen && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-gray-200 bg-white px-4 pb-5 pt-2 md:hidden">
          <div className="divide-y divide-gray-100">
            {PRIMARY_LINKS.map(({ to, label, isActive }) => (
              <Link
                key={to}
                to={to}
                className={`block py-3 text-base font-medium ${isActive(pathname) ? 'text-blue-700' : 'text-gray-900'}`}
              >
                {label}
              </Link>
            ))}
          </div>

          {user ? (
            <div className="mt-3 rounded-2xl bg-gray-50 p-2">
              <div className="flex items-center gap-3 px-2 py-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-700 text-sm font-semibold text-white">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">{user.fullName}</p>
                  <p className="text-xs text-gray-500">{ROLE_LABELS[user.role] || ''}</p>
                </div>
              </div>
              {isLandlord && (
                <Link to="/listings/new" className="mx-2 my-2 block rounded-xl bg-blue-700 py-2.5 text-center text-sm font-semibold text-white">{t('Đăng tin')}</Link>
              )}
              <AccountMenuItems
                user={user}
                verifyStatus={verifyStatus}
                onLogout={handleLogout}
                itemClass="flex items-center gap-3 rounded-xl px-2 py-2.5 text-sm hover:bg-white"
              />
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              <div className="flex gap-2">
                <Link
                  to="/login"
                  className="flex-1 rounded-xl border border-gray-300 py-2.5 text-center text-sm font-semibold text-gray-800"
                >{t('Đăng nhập')}</Link>
                <Link to="/register" className="flex-1 rounded-xl bg-blue-700 py-2.5 text-center text-sm font-semibold text-white">{t('Đăng ký')}</Link>
              </div>
              <Link to="/register" className="block py-2 text-center text-sm font-medium text-gray-600">{t('Bạn là chủ nhà? Đăng tin cho thuê')}</Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
