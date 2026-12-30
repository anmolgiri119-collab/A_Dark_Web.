'use client';

import React, { useState, useEffect } from 'react';
import bcrypt from 'bcryptjs';

interface PasskeyAuthProps {
  onSuccess: () =&gt; void;
  username?: string;
  /** true होने पर फ़ेस स्कैन और PIN दोनों ज़रूरी होंगे (2FA) */
  requireBoth?: boolean;
  /** सर्वर से PIN वेरिफ़ाई करने के लिए API एंडपॉइंट, जैसे: '/api/verify-pin' */
  verifyApiUrl?: string;
}

const PIN_HASH_KEY = 'passkey_auth_pin_hash';
const CREDENTIAL_ID_KEY = 'passkey_auth_credential_id';

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i &lt; bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i &lt; binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export default function PasskeyAuth({
  onSuccess,
  username = 'User',
  requireBoth = false,
  verifyApiUrl,
}: PasskeyAuthProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [hasSavedPin, setHasSavedPin] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [faceVerified, setFaceVerified] = useState(false);
  const [pinVerified, setPinVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() =&gt; {
    if (typeof window !== 'undefined') {
      setHasSavedPin(Boolean(localStorage.getItem(PIN_HASH_KEY)));
      setHasPasskey(Boolean(localStorage.getItem(CREDENTIAL_ID_KEY)));
    }
  }, []);

  useEffect(() =&gt; {
    if (requireBoth) {
      if (faceVerified &amp;&amp; pinVerified) {
        onSuccess();
      }
    } else if (faceVerified || pinVerified) {
      onSuccess();
    }
  }, [faceVerified, pinVerified, requireBoth, onSuccess]);

  const isValidPin = (value: string) =&gt; /^(\d{4}|\d{6})$/.test(value);

  const handleSetPin = async (e: React.FormEvent) =&gt; {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!isValidPin(pin)) {
      setError('कृपया केवल 4 या 6 अंकों का PIN दर्ज करें।');
      return;
    }
    if (pin !== confirmPin) {
      setError('दोनों PIN मेल नहीं खा रहे हैं।');
      return;
    }

    setLoading(true);
    try {
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash(pin, salt);
      localStorage.setItem(PIN_HASH_KEY, hash);
      setHasSavedPin(true);
      setPin('');
      setConfirmPin('');
      setMessage('PIN सुरक्षित रूप से सेव हो गया।');
    } catch {
      setError('PIN सेव करने में त्रुटि हुई।');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) =&gt; {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!isValidPin(pin)) {
      setError('कृपया 4 या 6 अंकों का सही PIN दर्ज करें।');
      return;
    }

    setLoading(true);
    try {
      if (verifyApiUrl) {
        const res = await fetch(verifyApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin, username }),
        });
        if (!res.ok) {
          throw new Error('सर्वर वेरिफ़िकेशन विफल रहा।');
        }
        const data = await res.json();
        if (!data.verified) {
          setError('गलत PIN। कृपया दोबारा प्रयास करें।');
          return;
        }
      } else {
        const storedHash = localStorage.getItem(PIN_HASH_KEY);
        if (!storedHash) {
          setError('कोई सेव किया हुआ PIN नहीं मिला।');
          return;
        }
        const isMatch = await bcrypt.compare(pin, storedHash);
        if (!isMatch) {
          setError('गलत PIN। कृपया दोबारा प्रयास करें।');
          return;
        }
      }

      setPin('');
      setPinVerified(true);
      setMessage('PIN वेरिफ़ाई हो गया!');
    } catch {
      setError('PIN वेरिफ़ाई करने में त्रुटि हुई।');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterPasskey = async () =&gt; {
    setError('');
    setMessage('');

    if (!window.PublicKeyCredential) {
      setError('यह ब्राउज़र Passkey/फ़ेस स्कैन सपोर्ट नहीं करता।');
      return;
    }

    setLoading(true);
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));

      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'Secure App' },
          user: {
            id: userId,
            name: username,
            displayName: username,
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (credential) {
        localStorage.setItem(CREDENTIAL_ID_KEY, bufferToBase64(credential.rawId));
        setHasPasskey(true);
        setMessage('फ़ेस स्कैन / Passkey सेटअप हो गया।');
      }
    } catch {
      setError('Passkey सेटअप रद्द हुआ या विफल रहा।');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPasskey = async () =&gt; {
    setError('');
    setMessage('');

    if (!window.PublicKeyCredential) {
      setError('यह ब्राउज़र Passkey/फ़ेस स्कैन सपोर्ट नहीं करता।');
      return;
    }

    const savedId = localStorage.getItem(CREDENTIAL_ID_KEY);
    if (!savedId) {
      setError('पहले फ़ेस स्कैन / Passkey सेटअप करें।');
      return;
    }

    setLoading(true);
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [
            {
              id: base64ToBuffer(savedId),
              type: 'public-key',
            },
          ],
          userVerification: 'required',
          timeout: 60000,
        },
      });

      if (assertion) {
        setFaceVerified(true);
        setMessage('फ़ेस स्कैन वेरिफ़ाई हो गया!');
      }
    } catch {
      setError('फ़ेस स्कैन वेरिफ़िकेशन विफल रहा।');
    } finally {
      setLoading(false);
    }
  };

  return (
    &lt;div className="max-w-md mx-auto p-6 rounded-2xl bg-neutral-900 text-white border border-neutral-800 shadow-xl space-y-6"&gt;
      &lt;div className="text-center space-y-1"&gt;
        &lt;h2 className="text-xl font-semibold"&gt;सुरक्षा वेरिफ़िकेशन&lt;/h2&gt;
        &lt;p className="text-sm text-neutral-400"&gt;
          {requireBoth
            ? 'आगे बढ़ने के लिए फ़ेस स्कैन और PIN दोनों वेरिफ़ाई करें।'
            : 'फ़ेस स्कैन या 4/6 अंकों के PIN से लॉगिन करें।'}
        &lt;/p&gt;
      &lt;/div&gt;

      {/* Face Scan / Passkey Section */}
      &lt;div className="space-y-3 p-4 rounded-xl bg-neutral-950 border border-neutral-800"&gt;
        &lt;div className="flex items-center justify-between"&gt;
          &lt;span className="text-sm font-medium"&gt;फ़ेस स्कैन / Passkey&lt;/span&gt;
          {faceVerified &amp;&amp; (
            &lt;span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400"&gt;
              Verified
            &lt;/span&gt;
          )}
        &lt;/div&gt;
        {!hasPasskey ? (
          &lt;button
            type="button"
            onClick={handleRegisterPasskey}
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-medium text-sm transition"
          &gt;
            फ़ेस स्कैन सेटअप करें
          &lt;/button&gt;
        ) : (
          &lt;button
            type="button"
            onClick={handleVerifyPasskey}
            disabled={loading || faceVerified}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-medium text-sm transition"
          &gt;
            {faceVerified ? 'फ़ेस स्कैन पूर्ण' : 'फ़ेस स्कैन से वेरिफ़ाई करें'}
          &lt;/button&gt;
        )}
      &lt;/div&gt;

      {/* PIN Section */}
      &lt;div className="space-y-3 p-4 rounded-xl bg-neutral-950 border border-neutral-800"&gt;
        &lt;div className="flex items-center justify-between"&gt;
          &lt;span className="text-sm font-medium"&gt;4 या 6 अंकों का PIN&lt;/span&gt;
          {pinVerified &amp;&amp; (
            &lt;span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400"&gt;
              Verified
            &lt;/span&gt;
          )}
        &lt;/div&gt;

        {!hasSavedPin &amp;&amp; !verifyApiUrl ? (
          &lt;form onSubmit={handleSetPin} className="space-y-3"&gt;
            &lt;input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) =&gt; setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="नया PIN (4 या 6 अंक)"
              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-700 text-sm focus:outline-none focus:border-blue-500"
            /&gt;
            &lt;input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) =&gt; setConfirmPin(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN दोबारा दर्ज करें"
              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-700 text-sm focus:outline-none focus:border-blue-500"
            /&gt;
            &lt;button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-medium text-sm transition"
            &gt;
              PIN सेट करें
            &lt;/button&gt;
          &lt;/form&gt;
        ) : (
          &lt;form onSubmit={handleVerifyPin} className="space-y-3"&gt;
            &lt;input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) =&gt; setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="अपना PIN दर्ज करें"
              disabled={pinVerified}
              className="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-700 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-50"
            /&gt;
            &lt;button
              type="submit"
              disabled={loading || pinVerified}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-medium text-sm transition"
            &gt;
              {pinVerified ? 'PIN पूर्ण' : 'PIN वेरिफ़ाई करें'}
            &lt;/button&gt;
          &lt;/form&gt;
        )}
      &lt;/div&gt;

      {error &amp;&amp; (
        &lt;p className="text-xs text-red-400 text-center bg-red-500/10 py-2 px-3 rounded-lg"&gt;
          {error}
        &lt;/p&gt;
      )}
      {message &amp;&amp; (
        &lt;p className="text-xs text-emerald-400 text-center bg-emerald-500/10 py-2 px-3 rounded-lg"&gt;
          {message}
        &lt;/p&gt;
      )}
    &lt;/div&gt;
  );
}
