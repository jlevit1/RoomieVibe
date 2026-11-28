import { t } from '../i18n';
// Phone photos are often 4-10 MB; the ID reader only needs ~1600 px and caps uploads at 5 MB.
// Re-encode in the browser so uploads stay small and fast.
export async function resizeImage(file, maxSize = 1600, quality = 0.88) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('Không xử lý được ảnh')))), 'image/jpeg', quality);
  });
}
