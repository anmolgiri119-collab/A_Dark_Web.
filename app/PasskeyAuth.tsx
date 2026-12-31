"use client";

import React, { useState } from "react";

const FIXED_TOKEN = "88006905559871507620882691555588";

export default function PasskeyAuth({
  onSuccess,
}: {
  onSuccess?: (token: string) => void;
}) {
  const [step, setStep] = useState<"pin" | "face" | "fingerprint" | "recovery">("pin");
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

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (pin !== savedPin) {
      setError("गलत पिन! नीचे 'Forget Password / Passkey' से रीसेट करें।");
      return;
    }
    setVerified((prev) => ({ ...prev, pin: true }));
    setStep("face");
  };

  const handleFaceVerify = () => {
    setError("");
    setVerified((prev) => ({ ...prev, face: true }));
    setStep("fingerprint");
  };

  const handleFingerprintVerify = () => {
    setError("");
    const updated = { ...verified, fingerprint: true };
    setVerified(updated);
    if (updated.pin && updated.face && updated.fingerprint) {
      onSuccess?.(FIXED_TOKEN);
    }
  };

  const handleRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (passkey !== FIXED_TOKEN) {
      setError("गलत पासकी! कृपया सही 32-डिजिट पासकी डालें।");
      return;
    }
    if (!newPin.trim()) {
      setError("कृपया नया पिन डालें।");
      return;
    }
    setSavedPin(newPin.trim());
    setPin(newPin.trim());
    setPasskey("");
    setNewPin("");
    setError("");
    setStep("pin");
  };

  return (
    <div className="space-y-4 p-4 border rounded max-w-md mx-auto">
      <h2 className="text-xl font-bold">ऑथेंटिकेशन (3-Step Verification)</h2>

      <div className="flex gap-2 text-sm">
        <span className={verified.pin ? "text-green-600 font-bold" : step === "pin" ? "font-bold" : ""}>
          1. पिन {verified.pin ? "✓" : ""}
        </span>
        <span className={verified.face ? "text-green-600 font-bold" : step === "face" ? "font-bold" : ""}>
          2. फ़ेस {verified.face ? "✓" : ""}
        </span>
        <span className={verified.fingerprint ? "text-green-600 font-bold" : step === "fingerprint" ? "font-bold" : ""}>
          3. फ़िंगरप्रिंट {verified.fingerprint ? "✓" : ""}
        </span>
      </div>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {step === "pin" && (
        <form onSubmit={handlePinSubmit} className="space-y-3">
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="पिन डालें"
            className="border p-2 w-full rounded"
          />
          <button
            type="submit"
            className="bg-blue-600 text-white p-2 w-full rounded"
          >
            सबमिट PIN
          </button>
