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
