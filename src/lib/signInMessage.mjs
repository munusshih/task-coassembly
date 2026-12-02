export function getSignInMessage(error, hostname = "") {
  switch (error?.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in window. Allow pop-ups and try again.";
    case "auth/network-request-failed":
      return "A network error interrupted sign-in. Check your connection and try again.";
    case "auth/unauthorized-domain":
      return `Google sign-in is not enabled for ${hostname || "this domain"}. Open the workspace at its approved address, or ask a workspace administrator to authorize this domain in Firebase Authentication.`;
    case "auth/operation-not-allowed":
      return "Google sign-in is disabled for this workspace. Ask a workspace administrator to enable it in Firebase Authentication.";
    case "auth/invalid-api-key":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    case "auth/app-not-authorized":
    case "auth/invalid-app-credential":
    case "auth/configuration-not-found":
      return "Google sign-in is not configured correctly for this workspace. Ask a workspace administrator to check the Firebase configuration.";
    case "auth/web-storage-unsupported":
      return "Your browser is blocking the storage needed for sign-in. Allow site storage and try again.";
    case "auth/account-exists-with-different-credential":
      return "This email already uses another sign-in method. Ask a workspace administrator to link your Google account.";
    case "auth/user-disabled":
      return "This sign-in account is disabled. Contact a workspace administrator.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Wait a moment and try again.";
    default:
      if (error?.message && !String(error.message).startsWith("Firebase:")) return error.message;
      return error?.code
        ? `Could not complete sign-in (${error.code}). Please try again.`
        : "Could not complete sign-in. Please try again.";
  }
}
