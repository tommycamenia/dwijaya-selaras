export const roles = ['sales', 'warehouse', 'purchasing', 'finance', 'manager', 'division-admin', 'project-service'];
export const divisions = ['material-handling', 'water-technology', 'landscape'];

export const hasAdminAccess = identity => identity?.kind === 'super-admin';
export const managedDivisions = identity => identity?.kind === 'staff' && !identity.mustChange
  ? identity.assignments.filter(entry => entry.role === 'division-admin').map(entry => entry.division) : [];

export function canSell(identity) {
  return hasAdminAccess(identity) || salesDivisions(identity).length > 0;
}

export function salesDivisions(identity) {
  return identity?.kind === 'staff' && !identity.mustChange
    ? identity.assignments.filter(entry => entry.role === 'sales').map(entry => entry.division) : [];
}

const operations = {
  sales: { views: ['requests', 'orders', 'items', 'projects', 'projectCandidates'], actions: ['order', 'project_open'] },
  warehouse: { views: ['orders', 'items', 'purchases'], actions: ['item', 'stock_in', 'reserve', 'release', 'receive', 'ship'] },
  purchasing: { views: ['orders', 'items', 'suppliers', 'purchases'], actions: ['supplier', 'purchase'] },
  finance: { views: ['orders', 'invoices', 'report', 'projects'], actions: ['invoice', 'payment'] },
  manager: { views: ['report', 'projects', 'services'], actions: [] },
  'project-service': {
    views: ['orders', 'projects', 'projectCandidates', 'services', 'projectActivity'],
    actions: ['project_open', 'project_progress', 'service_open', 'service_update'],
  },
};

export function materialPermissions(identity) {
  if (hasAdminAccess(identity)) return { owner: true, financial: true };
  if (identity?.kind !== 'staff' || identity.mustChange) return null;
  const assigned = identity.assignments.filter(entry => entry.division === 'material-handling' &&
    Object.hasOwn(operations, entry.role)).map(entry => entry.role);
  return assigned.length ? {
    views: [...new Set(assigned.flatMap(role => operations[role].views))],
    actions: [...new Set(assigned.flatMap(role => operations[role].actions))],
    financial: assigned.includes('finance'),
    purchaseCosts: assigned.includes('purchasing'),
  } : null;
}
