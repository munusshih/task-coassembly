import test from 'node:test';
import assert from 'node:assert/strict';
import { getSignInMessage } from '../src/lib/signInMessage.mjs';

test('unauthorized previews explain which domain needs configuration instead of suggesting a retry', () => {
  const message = getSignInMessage({ code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' }, 'preview.example.com');
  assert.match(message, /preview\.example\.com/);
  assert.match(message, /Firebase Authentication/);
  assert.doesNotMatch(message, /Please try again/);
});

test('unexpected Firebase failures keep their diagnostic code without exposing the SDK message', () => {
  const message = getSignInMessage({ code: 'auth/internal-error', message: 'Firebase: internal response details' });
  assert.match(message, /auth\/internal-error/);
  assert.doesNotMatch(message, /internal response details/);
});

test('cancelled sign-in stays quiet and membership failures retain their explanation', () => {
  assert.equal(getSignInMessage({ code: 'auth/popup-closed-by-user' }), '');
  assert.equal(getSignInMessage(new Error('Sign in with an active member account.')), 'Sign in with an active member account.');
});
