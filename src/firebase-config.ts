// Firebase web app configuration.
//
// Paste the config block from the Firebase console here:
//   Project settings -> General -> Your apps -> (web app) -> SDK setup and configuration.
// These values identify the project; they are not secrets. Access control is
// firestore.rules: a table is open to whoever knows its id, and to nobody else.
//
// While projectId is empty the app runs in demo mode against browser storage.
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const isConfigured = firebaseConfig.projectId.length > 0;
