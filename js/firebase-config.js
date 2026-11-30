// Zentraler Schalter für den aktuellen externen Testbetrieb.
// false = kein Firebase-Login/Firestore-Zugriff; die App läuft lokal.
// true  = reguläre Firebase-Anmeldung über firebase-auth-live.js.
export const FIREBASE_ENABLED=false;
export const FIREBASE_SDK_VERSION='12.16.0';

export const firebaseConfig=Object.freeze({});
