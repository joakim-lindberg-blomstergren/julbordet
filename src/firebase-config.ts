// Firebase web app configuration.
//
// Paste the config block from the Firebase console here:
//   Project settings -> General -> Your apps -> (web app) -> SDK setup and configuration.
// These values identify the project; they are not secrets. Access control is
// firestore.rules: a table is open to whoever knows its id, and to nobody else.
//
// While projectId is empty the app runs in demo mode against browser storage.
export const firebaseConfig = {
  apiKey: 'AIzaSyAKWk-fog3f_Qh44lzYsbsxc4lgeL_Busw',
  authDomain: 'julbordet.firebaseapp.com',
  projectId: 'julbordet',
  storageBucket: 'julbordet.firebasestorage.app',
  messagingSenderId: '263838131076',
  appId: '1:263838131076:web:d1f4953b2aba8ac2e6f3d1',
};

export const isConfigured = firebaseConfig.projectId.length > 0;
