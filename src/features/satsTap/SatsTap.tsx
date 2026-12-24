import { useFiatData } from '../../contexts/FiatDataContext';
import { getDisplayFiatCurrency } from '../../services/settings';
import Terminal from './Terminal';

export default function SatsTap({ onClose }: { onClose: () => void }) {
  const { fiatRates, fetchedAt } = useFiatData();
  return (
    <Terminal
      currency={getDisplayFiatCurrency()}
      fallback={fetchedAt ? { rates: fiatRates, fetchedAt } : undefined}
      onClose={onClose}
    />
  );
}
