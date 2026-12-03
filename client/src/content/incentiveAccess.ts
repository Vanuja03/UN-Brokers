const incentiveEditors = ['un@unibro.lk', 'vinnathvanuja@gmail.com'];

export function canManageIncentives(email?: string) {
  return incentiveEditors.includes((email || '').trim().toLowerCase());
}
