import { t } from '../i18n';
export const STATUS_LABELS = {
  HAS_ROOM: t('Đã có phòng, cần thêm người'),
  LOOKING_FOR_ROOM: t('Chưa có phòng, tìm bạn ghép trước'),
};

export const STATUS_SHORT_LABELS = {
  HAS_ROOM: t('Đã có phòng'),
  LOOKING_FOR_ROOM: t('Đang tìm phòng'),
};

export const GENDER_LABELS = {
  MALE: t('Nam'),
  FEMALE: t('Nữ'),
  OTHER: t('Khác'),
};

export const OCCUPATION_LABELS = {
  STUDENT: t('Sinh viên'),
  WORKING: t('Đi làm'),
  OTHER: t('Khác'),
};

export const SLEEP_LABELS = {
  EARLY: t('Ngủ sớm (trước 22h)'),
  NORMAL: t('Bình thường (22h-24h)'),
  LATE: t('Ngủ muộn (sau 0h)'),
};

export const CLEANLINESS_LABELS = {
  LOW: t('Thoải mái'),
  MEDIUM: t('Gọn gàng vừa phải'),
  HIGH: t('Rất gọn gàng'),
};
