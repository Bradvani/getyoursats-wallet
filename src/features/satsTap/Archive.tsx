import { useState } from 'react';
import Chart from './Chart';
import { parseHistory } from './studies';

export default function Archive() {
  const [bars, setBars] = useState<ReturnType<typeof parseHistory>>([]);
  const [error, setError] = useState('');
  return (
    <details className="st-archive">
      <summary>Historical chart · import CSV</summary>
      <p>
        View your own BTC/USD minute candles here. Imported prices never trigger orders or alerts. The file
        stays on this device.
      </p>
      <small>
        Up to 10,000 rows in time order. Use UTC minute timestamps in milliseconds and this header
      </small>
      <p>
        <code>time,open,high,low,close</code>
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        aria-label="BTC/USD history CSV"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = '';
          setError('');
          setBars([]);
          try {
            if (file.size > 1000000) throw Error();
            setBars(parseHistory(await file.text()));
          } catch {
            setError('Check the file format, values and order. Maximum size 1 MB.');
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      {bars.length > 0 && (
        <>
          <p>Imported · {bars.length} minute candles · View only</p>
          <Chart samples={bars} levels={[]} />
          <button onClick={() => setBars([])}>Clear imported data</button>
        </>
      )}
    </details>
  );
}
