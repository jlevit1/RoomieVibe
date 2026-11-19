import api from './api';

export function submitIdentityVerification(idFront, selfie) {
  const form = new FormData();
  form.append('idFront', idFront, 'id-front.jpg');
  form.append('selfie', selfie, 'selfie.jpg');
  return api.post('/identity-verification', form).then((res) => res.data);
}

/** Latest check of the signed-in landlord, or null if they never submitted one. */
export function getMyIdentityVerification() {
  return api.get('/identity-verification/me').then((res) => res.data || null);
}

export function getPendingIdentityVerifications() {
  return api.get('/admin/identity-verifications').then((res) => res.data);
}

export function getPendingIdentityCount() {
  return api.get('/admin/identity-verifications/count').then((res) => res.data.count);
}

/** The photos need the admin's token, so they are fetched as blobs instead of plain <img src>. */
export function getIdentityImage(id, kind) {
  return api
    .get(`/admin/identity-verifications/${id}/images/${kind}`, { responseType: 'blob' })
    .then((res) => URL.createObjectURL(res.data));
}

export function approveIdentity(id) {
  return api.patch(`/admin/identity-verifications/${id}/approve`).then((res) => res.data);
}

export function rejectIdentity(id, reason) {
  return api.patch(`/admin/identity-verifications/${id}/reject`, { reason }).then((res) => res.data);
}
