// Simulation only. Normalised facts must come from a trusted server-side
// verifier. This module never verifies a passkey, issues a grant or dispatches.
const fields = ['id', 'account', 'venue', 'direction', 'amount', 'hash', 'maxFee', 'expires', 'destination'];
const named = (value) => typeof value === 'string' && value.length > 0 && value.trim() === value;
export function canReserve(intent, approval, policy, now) {
  if (!intent || !approval || !policy || !Number.isSafeInteger(now) || now <= 0) return false;
  if (
    !fields.every((k) => intent[k] === approval[k]) ||
    !['id', 'account', 'venue', 'hash', 'destination'].every((k) => named(intent[k])) ||
    !Number.isSafeInteger(intent.amount) ||
    intent.amount <= 0 ||
    !Number.isSafeInteger(intent.maxFee) ||
    intent.maxFee < 0 ||
    !Number.isSafeInteger(intent.expires) ||
    intent.expires <= now ||
    approval.userVerified !== true ||
    approval.revoked !== false ||
    policy.account !== intent.account ||
    policy.venue !== intent.venue
  )
    return false;
  if (intent.direction === 'withdrawal') {
    return (
      policy.withdrawal === true &&
      approval.channel === 'venue-hosted' &&
      intent.destination === policy.walletDestination
    );
  }
  return (
    intent.direction === 'deposit' &&
    policy.mode === 'active' &&
    policy.deposit === true &&
    approval.channel === 'wallet-passkey' &&
    intent.destination === policy.venueDestination
  );
}
export function canUseGrant(grant, policy, operation, now) {
  if (
    !grant ||
    !policy ||
    !named(grant.account) ||
    !named(grant.venue) ||
    grant.account !== policy.account ||
    grant.venue !== policy.venue ||
    grant.revoked !== false ||
    !Number.isSafeInteger(now) ||
    now <= 0 ||
    !Number.isSafeInteger(grant.expires) ||
    grant.expires <= now ||
    !Array.isArray(grant.scopes) ||
    !grant.scopes.every((s) => ['read', 'open', 'reduce'].includes(s)) ||
    !grant.scopes.includes(operation)
  )
    return false;
  if (policy.mode === 'active') return true;
  if (policy.mode === 'reduce-only') return operation !== 'open';
  return policy.mode === 'withdrawal-only' && operation === 'read';
}
