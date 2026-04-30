/**
 * Optional Firebase Admin — set FIREBASE_SERVICE_ACCOUNT_JSON to a JSON string
 * of the service account (same project as the rider app's Firebase config).
 */
let admin = null;
let initError = null;

function loadAdmin() {
  if (admin !== null || initError) return;
  try {
    // eslint-disable-next-line global-require
    const firebaseAdmin = require('firebase-admin');
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw || !String(raw).trim()) {
      initError = new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not set.');
      return;
    }
    const cred = JSON.parse(raw);
    if (!firebaseAdmin.apps.length) {
      firebaseAdmin.initializeApp({ credential: firebaseAdmin.credential.cert(cred) });
    }
    admin = firebaseAdmin;
  } catch (e) {
    initError = e;
  }
}

async function verifyFirebaseToken(idToken) {
  loadAdmin();
  if (initError) throw initError;
  if (!admin) throw new Error('Firebase Admin not initialized.');
  return admin.auth().verifyIdToken(idToken);
}

function isFirebaseConfigured() {
  loadAdmin();
  return !!admin;
}

module.exports = { verifyFirebaseToken, isFirebaseConfigured };
