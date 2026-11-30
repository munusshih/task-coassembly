"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, firebaseReady, googleProvider } from "../../firebase";
import { findMemberForAuth, isMemberEnabled } from "../../authAccess";
import { getSignInMessage } from "../../lib/signInMessage.mjs";

function safeNext(nextParam) {
  if (!nextParam || typeof nextParam !== "string") return "/";
  if (!nextParam.startsWith("/")) return "/";
  if (nextParam.startsWith("//")) return "/";
  return nextParam;
}

async function establishSession(user) {
  const response = await fetch("/api/auth/session", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await user.getIdToken() }),
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || "Could not establish sign-in.");
  }
}

export default function LoginClient({
  next = "/",
  showError = false,
  showExpired = false,
  showDenied = false,
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const signingIn = useRef(false);

  const safeDestination = useMemo(() => safeNext(next), [next]);

  useEffect(() => {
    if (!firebaseReady || !auth) return undefined;

    const unsub = onAuthStateChanged(auth, async (user) => {
      // The popup handler completes its own sign-in. Only restore an existing
      // Firebase session here, so membership and cookies are checked once.
      if (!user || signingIn.current) return;
      signingIn.current = true;
      setBusy(true);
      setMessage("");
      try {
        const member = await findMemberForAuth({ uid: user.uid, email: user.email });
        if (!member || !isMemberEnabled(member.data)) {
          await signOut(auth);
          setMessage("This account is not active in Members yet.");
          return;
        }
        await establishSession(user);
        window.location.replace(safeDestination);
      } catch (error) {
        setMessage(getSignInMessage(error, window.location.hostname));
      } finally {
        signingIn.current = false;
        setBusy(false);
      }
    });

    return () => unsub();
  }, [safeDestination]);

  async function handleGoogleSignIn() {
    if (signingIn.current) return;
    if (!firebaseReady || !auth || !googleProvider) {
      setMessage("Firebase auth is not configured.");
      return;
    }

    signingIn.current = true;
    setBusy(true);
    setMessage("");

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      const member = await findMemberForAuth({ uid: user.uid, email: user.email });
      if (!member || !isMemberEnabled(member.data)) {
        await signOut(auth);
        setMessage("No active member record found for this Google account.");
        return;
      }

      await establishSession(user);
      window.location.replace(safeDestination);
    } catch (error) {
      setMessage(getSignInMessage(error, window.location.hostname));
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="login-form">
      {(showError || showDenied) && (
        <p className="login-error">
          This account cannot access the dashboard.
        </p>
      )}
      {showExpired && (
        <p className="login-error login-error--expired">
          Session has expired. Please sign in again.
        </p>
      )}
      {message ? <p className="login-error" role="alert">{message}</p> : null}

      <button
        type="button"
        className="login-submit"
        onClick={handleGoogleSignIn}
        disabled={busy}
      >
        {busy ? "Signing in…" : "Sign in with Google"}
      </button>
    </div>
  );
}
