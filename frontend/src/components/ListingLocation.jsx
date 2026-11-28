import { useState } from 'react';
import { Navigation, ExternalLink, LoaderCircle, Motorbike } from 'lucide-react';
import ListingMap from './ListingMap';
import { getDirections } from '../services/goongService';
import { formatAddress } from '../data/adminUnits';
import { t } from '../i18n';

function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;
}

function formatDuration(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return t('{0} phút', [minutes]);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? t('{0} giờ {1} phút', [hours, rest]) : t('{0} giờ', [hours]);
}

function googleMapsDirectionsUrl(listing) {
  const destination =
    listing.latitude != null && listing.longitude != null
      ? `${listing.latitude},${listing.longitude}`
      : formatAddress(listing);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=two-wheeler`;
}

export default function ListingLocation({ listing }) {
  const [route, setRoute] = useState(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const hasCoords = listing.latitude != null && listing.longitude != null;

  function showRoute() {
    if (!navigator.geolocation) {
      setError(t(
        'Trình duyệt của bạn không hỗ trợ định vị. Hãy mở Google Maps để xem đường đi.'
      ));
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const origin = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        try {
          const result = await getDirections(origin, { latitude: listing.latitude, longitude: listing.longitude });
          if (!result) throw new Error('no route');
          setRoute({ ...result, origin });
        } catch {
          setError(t('Không tìm được đường đi từ vị trí của bạn. Hãy thử mở Google Maps.'));
        } finally {
          setLocating(false);
        }
      },
      (geoError) => {
        setError(
          geoError.code === geoError.PERMISSION_DENIED
            ? t(
            'Bạn chưa cho phép truy cập vị trí. Hãy bật quyền vị trí cho trang này hoặc mở Google Maps.'
          )
            : t('Không lấy được vị trí hiện tại của bạn, thử lại sau nhé.'),
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">{t('Vị trí')}</h2>
        <div className="flex flex-wrap gap-2">
          {hasCoords && (
            <button type="button" onClick={showRoute} disabled={locating} className="btn-secondary py-2">
              {locating ? <LoaderCircle size={15} className="animate-spin" /> : <Navigation size={15} />}
              {route ? t('Cập nhật đường đi') : t('Chỉ đường từ vị trí của tôi')}
            </button>
          )}
          <a
            href={googleMapsDirectionsUrl(listing)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary py-2"
          >
            <ExternalLink size={15} />{t(' Mở Google Maps')}</a>
        </div>
      </div>
      {route && (
        <p className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-gray-700">
          <Motorbike size={16} className="text-blue-700" />{t('Khoảng ')}<span className="font-semibold">{formatDistance(route.distanceMeters)}</span> ·{' '}
          <span className="font-semibold">{formatDuration(route.durationSeconds)}</span>{t(' đi xe máy từ vị trí của bạn')}</p>
      )}
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      <ListingMap latitude={listing.latitude} longitude={listing.longitude} route={route} className="h-72 w-full" />
    </div>
  );
}
