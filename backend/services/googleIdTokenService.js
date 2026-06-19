const { OAuth2Client } = require('google-auth-library');

/**
 * Verify a Google Sign-In ID token (OAuth), e.g. from Expo AuthSession.
 * Set GOOGLE_OAUTH_WEB_CLIENT_ID (Web application client in Google Cloud Console).
 * Optionally set GOOGLE_OAUTH_IOS_CLIENT_ID / GOOGLE_OAUTH_ANDROID_CLIENT_ID as audiences.
 */
async function verifyGoogleIdToken(idToken) {
  const web = String(process.env.GOOGLE_OAUTH_WEB_CLIENT_ID || '').trim();
  if (!web) {
    const err = new Error('GOOGLE_OAUTH_WEB_CLIENT_ID is not set on the server.');
    err.code = 'GOOGLE_NOT_CONFIGURED';
    throw err;
  }

  const client = new OAuth2Client(web);
  const audience = [
    web,
    process.env.GOOGLE_OAUTH_IOS_CLIENT_ID,
    process.env.GOOGLE_OAUTH_ANDROID_CLIENT_ID,
  ]
    .filter(Boolean)
    .map(s => String(s).trim());

  const ticket = await client.verifyIdToken({ idToken, audience });
  const p = ticket.getPayload();
  if (!p?.sub) throw new Error('Invalid Google token payload.');

  return {
    sub: p.sub,
    email: (p.email || '').toLowerCase().trim(),
    name: p.name || '',
    emailVerified: !!p.email_verified,
  };
}

module.exports = { verifyGoogleIdToken };
