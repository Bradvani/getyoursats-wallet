import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import Terminal from './Terminal';

export default function Preview() {
  const [open, setOpen] = useState(true);
  return open ? (
    <Terminal
      scenarioOnly={window.location.protocol === 'file:'}
      currency="USD"
      onClose={() => setOpen(false)}
    />
  ) : (
    <button className="st-return" onClick={() => setOpen(true)}>
      Open Sats Tap practice
    </button>
  );
}
createRoot(document.getElementById('practice')!).render(<Preview />);
