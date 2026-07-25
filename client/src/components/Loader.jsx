import { useEffect, useState } from 'react';

// Rotating status lines that make the wait feel purposeful.
const MESSAGES = [
  'Warming up the engines',
  'Launching headless Chrome',
  'Loading the page',
  'Measuring Core Web Vitals',
  'Capturing the filmstrip',
  'Crunching the numbers',
  'Asking the AI for a diagnosis',
];

export default function Loader() {
  const [i, setI] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setI((prev) => (prev + 1) % MESSAGES.length);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="loading">
      <div className="loader-beacon">
        <span className="loader-ring" />
        <span className="loader-core">⚡</span>
      </div>
      <p className="loader-title">{MESSAGES[i]}</p>
      <p className="loader-sub">This usually takes 10–30 seconds per page</p>
    </div>
  );
}
