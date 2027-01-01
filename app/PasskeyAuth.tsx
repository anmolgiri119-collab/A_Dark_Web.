
"use client";

import React, { useState } from "react";

// IMPORTANT:88006905558826915555987150762088
// यहाँ अपना पुराना FIXED_TOKEN वाला नंबर बिल्कुल वैसा ही रखें।
const FIXED_TOKEN = "PASTE_YOUR_EXISTING_32_DIGIT_TOKEN_HERE";

type Step = "pin" | "face" | "fingerprint" | "recovery";

export default function PasskeyAuth({
  onSuccess,
}: {
  onSuccess?: (token: string) => void;
}) {
  const [step, setStep] = useState<Step>("pin");
  const [pin, setPin] = useState("");
  const [passkey, setPasskey] = useState("");
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState("");
  const [savedPin, setSavedPin] = useState("1234");
  const [verified, setVerified] = useState({
    pin: false,
    face: false,
    fingerprint: false,
  });

  const handlePinSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (pin !== savedPin) {
      setError("गलत PIN! कृपया सही PIN डालें।");
      return;
    }

    setVerified((prev) => ({ ...prev, pin: true }));
    setStep("face");
  };

  // Demo verification only.
  // Real face authentication needs camera + biometric integration.
  const handleFaceVerify = () => {
    setError("");
    setVerified((prev) => ({ ...prev, face: true }));
    setStep("fingerprint");
  };

  // Demo verification only.
  // Real fingerprint authentication needs WebAuthn.
  const handleFingerprintVerify = () => {
    setError("");

    const updated = {
      ...verified,
      fingerprint: true,
    };

    setVerified(updated);

    if (updated.pin && updated.face && updated.fingerprint) {
      onSuccess?.(FIXED_TOKEN);
    }
  };

  const handleRecovery = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (passkey !== FIXED_TOKEN) {
      setError("गलत पासकी! सही 32-digit पासकी डालें।");
      return;
    }

    if (!newPin.trim()) {
      setError("कृपया नया PIN डालें।");
      return;
    }

    if (newPin.trim().length < 4) {
      setError("PIN कम से कम 4 अक्षरों का होना चाहिए।");
      return;
    }

    setSavedPin(newPin.trim());
    setPin("");
    setPasskey("");
    setNewPin("");
    setVerified({
      pin: false,
      face: false,
      fingerprint: false,
    });

    setError("");
    setStep("pin");
  };

  return (
    <div className="space-y-4 p-4 border rounded max-w-md mx-auto">

      <h2 className="text-xl font-bold">
        ऑथेंटिकेशन (3-Step Verification)
      </h2>

      <div className="flex flex-wrap gap-3 text-sm">

        <span
          className={
            verified.pin
              ? "text-green-600 font-bold"
              : step === "pin"
              ? "font-bold"
              : ""
          }
        >
          1. PIN {verified.pin ? "✓" : ""}
        </span>

        <span
          className={
            verified.face
              ? "text-green-600 font-bold"
              : step === "face"
              ? "font-bold"
              : ""
          }
        >
          2. Face {verified.face ? "✓" : ""}
        </span>

        <span
          className={
            verified.fingerprint
              ? "text-green-600 font-bold"
              : step === "fingerprint"
              ? "font-bold"
              : ""
          }
        >
          3. Fingerprint {verified.fingerprint ? "✓" : ""}
        </span>

      </div>

      {error && (
        <p className="text-red-500 text-sm" role="alert">
          {error}
        </p>
      )}

      {step === "pin" && (
        <form onSubmit={handlePinSubmit} className="space-y-3">

          <h3 className="font-semibold">PIN Verification</h3>

          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="अपना PIN डालें"
            autoComplete="current-password"
            className="border p-2 w-full rounded"
            required
          />

          <button
            type="submit"
            className="bg-blue-600 text-white p-2 w-full rounded"
          >
            Verify PIN
          </button>

          <button
            type="button"
            onClick={() => {
              setError("");
              setStep("recovery");
            }}
            className="border p-2 w-full rounded"
          >
            Forget Password / Passkey
          </button>

        </form>
      )}

      {step === "face" && (
        <div className="space-y-3">

          <h3 className="font-semibold">Face Scan Verification</h3>

          <p className="text-sm text-gray-500">
            Face verification step.
          </p>

          <button
            type="button"
            onClick={handleFaceVerify}
            className="bg-blue-600 text-white p-2 w-full rounded"
          >
            Continue Face Verification
          </button>

        </div>
      )}

      {step === "fingerprint" && (
        <div className="space-y-3">

          <h3 className="font-semibold">
            Fingerprint Verification
          </h3>

          <p className="text-sm text-gray-500">
            Fingerprint authentication step.
          </p>

          <button
            type="button"
            onClick={handleFingerprintVerify}
            className="bg-green-600 text-white p-2 w-full rounded"
          >
            Continue Fingerprint Verification
          </button>

        </div>
      )}

      {step === "recovery" && (
        <form onSubmit={handleRecovery} className="space-y-3">

          <h3 className="font-semibold">
            Password / Passkey Recovery
          </h3>

          <input
            type="password"
            value={passkey}
            onChange={(e) => setPasskey(e.target.value)}
            placeholder="32-digit Recovery Passkey"
            className="border p-2 w-full rounded"
            required
          />

          <input
            type="password"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="नया PIN डालें"
            className="border p-2 w-full rounded"
            minLength={4}
            required
          />

          <button
            type="submit"
            className="bg-green-600 text-white p-2 w-full rounded"
          >
            Reset PIN
          </button>

          <button
            type="button"
            onClick={() => {
              setError("");
              setPasskey("");
              setNewPin("");
              setStep("pin");
            }}
            className="border p-2 w-full rounded"
          >
            Back to Login
          </button>

        </form>
      )}

    </div>
  );
}
