// Who to contact about privacy. Set PUBLIC_CONTACT_EMAIL as a build variable (Cloudflare Workers Builds,
// or .env locally) so the address isn't kept in the repo. Empty means the privacy page leaves the line out.
export const CONTACT_EMAIL: string = import.meta.env.PUBLIC_CONTACT_EMAIL ?? '';
export const POLICY_UPDATED = '14 December 2026';
