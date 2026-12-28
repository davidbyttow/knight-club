// Both the rendered page and the uncached endpoint identify the same deployment.
export function appVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.KNIGHT_CLUB_BUILD_ID || null;
}
