const PORTAL = { to: '/admin', label: 'Quản trị' };
const WORKSPACES = { admin: PORTAL, manager: PORTAL, staff: { to: '/staff/check-in', label: 'Soát vé' } };

/** The area where a role does its work, or null for customers and guests. */
export function workspaceFor(role) {
  return Object.hasOwn(WORKSPACES, role ?? '') ? WORKSPACES[role] : null;
}

const AUTH_PAGES = /^\/(login|register|verify-email|forgot-password|reset-password)(?=[/?]|$)/;
const TASK_PAGES = /^\/(admin|staff|account|booking)(?=[/?]|$)/;

/**
 * Where to go after signing in. `returnTo` is a path of this app that the page which sent the
 * visitor to the login page put in the router state; anything else is ignored.
 */
export function pathAfterSignIn(returnTo, role) {
  const home = workspaceFor(role)?.to;
  const usable = typeof returnTo === 'string' && /^\/(?![/\\])/.test(returnTo) && !AUTH_PAGES.test(returnTo);
  if (!usable) return home ?? '/';
  // Someone who works here goes to their own area, unless they were in the middle of something.
  return home && !TASK_PAGES.test(returnTo) ? home : returnTo;
}
