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

async function sendFcmNotification(token, notification, data = {}) {
  loadAdmin();
  if (!admin || !token || !String(token).trim()) return false;
  try {
    const payload = {
      token: String(token).trim(),
      notification: {
        title: notification?.title || '',
        body: notification?.body || '',
      },
      data: Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v == null ? '' : String(v)])
      ),
    };
    await admin.messaging().send(payload);
    return true;
  } catch (e) {
    console.error('FCM send error:', e.message);
    return false;
  }
}

async function sendPushToToken(fcmToken, title, body, data = {}) {
  if (!fcmToken) return;
  loadAdmin();
  if (!admin) return;
  try {
    const message = {
      token: fcmToken,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
      android: { priority: 'high' },
      apns: { payload: { aps: { sound: 'default' } } },
    };
    await admin.messaging().send(message);
  } catch (err) {
    console.warn('[FCM] Push failed:', err.message);
  }
}

module.exports = {
  verifyFirebaseToken,
  isFirebaseConfigured,
  sendFcmNotification,
  sendPushToToken,
};
