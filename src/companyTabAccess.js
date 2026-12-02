export function confirmedCompanyTabPolicy(snapshot) {
  if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return null;
  return snapshot.data() || { defaultEnabled: true };
}

export function allowsCompanyTab(policy, id) {
  if (!policy) return false;
  return (policy.tabs?.[id] ?? policy.defaultEnabled) === true;
}
