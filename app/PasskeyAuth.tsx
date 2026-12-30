'use client';

import React, useState, useEffect } from 'react';

export default function AuthComponent({ onSuccess }) {
  const [pin, setPin] = useState('');
  const [method, setMethod] = useState('pin'); // pin, face, fingerprint

  const handleVerify = (e) => {
    e.preventDefault();
    // टोकन/पिन वेरिफिकेशन लॉजिक यहाँ जोड़ें
    // const finalToken = '8800690555987150762088269155558826925555';
    
    
  };

  return (
    <div className="space-y-4 p-4 border rounded">
      <h2 className="text-xl">ऑथेंटिकेशन</h2>
      <div className="flex gap-2">
        <button
          onClick={() => setMethod('pin')}
          className={method === 'pin' ? 'font-bold' : ''}
        >
          पिन
        </button>
        <button
          onClick={() => setMethod('face')}
          className={method === 'face' ? 'font-bold' : ''}
        >
          फ़ेस स्कैन
        </button>
        <button
          onClick={() => setMethod('fingerprint')}
          className={method === 'fingerprint' ? 'font-bold' : ''}
        >
          फ़िंगरप्रिंट
        </button>
      </div>
      <form onSubmit={handleVerify} className="space-y-3">
        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="पिन डालें"
          className="border p-2 w-full"
        />
        {error && <p className="text-red-500">{error}</p>}
        <button
          type="submit"
          className="bg-blue-600 text-white p-2 w-full rounded"
        >
          सबमिट PIN
        </button>
      </form>
    </div>
  );
}
