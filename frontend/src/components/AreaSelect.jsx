import SearchableSelect from './SearchableSelect';
import { areaOptions, areaValue, foldVietnamese, parseAreaValue, stripUnitPrefix, useAdminUnits } from '../data/adminUnits';
import { t } from '../i18n';

// Ward-or-old-district picker for search filters. Calls onChange({ ward, district }) with one of them set.
export default function AreaSelect({ id, city, ward, district, onChange, className, placeholder }) {
  const units = useAdminUnits();
  const options = areaOptions(units, city);
  const withAll = options.length > 0 ? [{ value: '', label: t('Tất cả khu vực') }, ...options] : options;

  // Old links and the AI search pass bare names ("Cầu Giấy"); show them as the matching option.
  let value = areaValue({ ward, district });
  if (value && options.length > 0 && !options.some((o) => o.value === value)) {
    const bare = foldVietnamese(stripUnitPrefix(ward || district));
    const prefix = ward ? 'ward:' : 'district:';
    const match = options.find((o) => o.value.startsWith(prefix) && foldVietnamese(stripUnitPrefix(o.label)) === bare);
    if (match) value = match.value;
  }
  // Still loading, or a name the list doesn't know: show the plain name rather than "district:...".
  if (value && !withAll.some((o) => o.value === value)) {
    withAll.push({ value, label: ward || district });
  }

  return (
    <SearchableSelect
      id={id}
      name="area"
      value={value}
      onChange={(e) => onChange(parseAreaValue(e.target.value))}
      options={withAll}
      placeholder={city ? placeholder || t('Tất cả phường/xã') : t('Chọn tỉnh/thành trước')}
      disabled={!city}
      className={className}
    />
  );
}
