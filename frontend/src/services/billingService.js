import api from './api';

// ---------- Landlord ----------

export function getBankAccount() {
  return api.get('/billing/bank-account').then((res) => res.data);
}

export function updateBankAccount(data) {
  return api.put('/billing/bank-account', data).then((res) => res.data);
}

export function getLandlordTenancies() {
  return api.get('/billing/tenancies').then((res) => res.data);
}

export function createTenancy(data) {
  return api.post('/billing/tenancies', data).then((res) => res.data);
}

export function endTenancy(id) {
  return api.patch(`/billing/tenancies/${id}/end`).then((res) => res.data);
}

export function issueBill(tenancyId, data) {
  return api.post(`/billing/tenancies/${tenancyId}/bills`, data).then((res) => res.data);
}

export function confirmBillPaid(billId, method) {
  return api.patch(`/billing/bills/${billId}/confirm-paid`, { method }).then((res) => res.data);
}

export function markTransferNotReceived(billId) {
  return api.patch(`/billing/bills/${billId}/transfer-not-received`).then((res) => res.data);
}

export function cancelBill(billId) {
  return api.patch(`/billing/bills/${billId}/cancel`).then((res) => res.data);
}

/** People who messaged the landlord about this listing: the only ones who can be billed for it. */
export function getTenantCandidates(listingId) {
  return api.get(`/listings/${listingId}/tenant-candidates`).then((res) => res.data);
}

// ---------- Tenant ----------

export function getMyTenancies() {
  return api.get('/billing/my-tenancies').then((res) => res.data);
}

export function payBillWithWallet(billId) {
  return api.post(`/billing/bills/${billId}/pay-wallet`).then((res) => res.data);
}

export function reportBillTransfer(billId) {
  return api.post(`/billing/bills/${billId}/report-transfer`).then((res) => res.data);
}

export function getBill(billId) {
  return api.get(`/billing/bills/${billId}`).then((res) => res.data);
}

// ---------- Test clock (only when the backend runs with app.billing.test-clock=true) ----------

export function getTestClock() {
  return api.get('/billing/test-clock').then((res) => res.data);
}

export function advanceTestClock({ months = 0, days = 0 }) {
  return api.post('/billing/test-clock/advance', null, { params: { months, days } }).then((res) => res.data);
}

export function resetTestClock() {
  return api.post('/billing/test-clock/reset').then((res) => res.data);
}
