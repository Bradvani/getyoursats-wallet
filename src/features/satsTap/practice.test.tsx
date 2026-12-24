import {render, fireEvent, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {fresh, preview, type Position} from './practice';
import SatsTap from './SatsTap';

const feed = vi.hoisted(() => ({fiatRates:[{coin:'USD', value:100000}], fetchedAt:Date.now(), refreshFiatData:vi.fn()}));
vi.mock('../../contexts/FiatDataContext', () => ({useFiatData:()=>feed}));
const position: Position = {entry:100000, margin:10000, side:'Long', leverage:100};
describe('virtual sats', () => {
  it('charges both sides at unchanged price', () => {
    expect(preview(position,100000)).toMatchObject({fees:2000, net:-2000, exposure:1000000});
  });
  it('caps losses at margin and reverses short exposure', () => {
    expect(preview(position,90000)).toMatchObject({net:-10000,exhausted:true});
    expect(preview({...position,side:'Short'},90000)?.net).toBeGreaterThan(0);
  });
  it('rejects bad prices, timestamps and inputs', () => {
    expect(fresh(1,1,120001)).toBe(false);
    expect(fresh(1,5,4)).toBe(false);
    expect(fresh(Infinity,1,1)).toBe(false);
    expect(preview(position,0)).toBeNull();
    expect(preview({...position,margin:1000.5},1)).toBeNull();
    expect(preview({...position,leverage:101},1)).toBeNull();
  });
  it('opens, freezes on stale prices and closes once', () => {
    const el = <SatsTap onClose={vi.fn()}/>;
    const {rerender}=render(el);
    fireEvent.click(screen.getByText('Practice Long'));
    expect(screen.getByText('90 000 sats')).toBeInTheDocument();
    feed.fetchedAt=1;
    rerender(<SatsTap onClose={vi.fn()}/>);
    expect(screen.getByText('Close practice position')).toBeDisabled();
    feed.fetchedAt=Date.now()-1000;
    rerender(<SatsTap onClose={vi.fn()}/>);
    fireEvent.click(screen.getByText('Close practice position'));
    expect(screen.getByText('99 960 sats')).toBeInTheDocument();
  });
});

it('shows downside before entry and settles a sampled short loss only once', () => {
  feed.fetchedAt = Date.now() - 1000;
  feed.fiatRates[0].value = 100000;
  const view = () => <SatsTap onClose={vi.fn()} />;
  const {rerender} = render(view());
  fireEvent.change(screen.getByLabelText('Leverage'), {target:{value:'100'}});
  expect(screen.getAllByText('Full margin lost')).toHaveLength(2);
  fireEvent.click(screen.getByText('Practice Short'));
  expect(screen.queryByLabelText('Practice downside')).toBeNull();
  feed.fiatRates[0].value = 101000;
  rerender(view());
  expect(screen.getByText(/Margin exhausted/)).toBeInTheDocument();
  rerender(view());
  expect(screen.getByText('90 000 sats')).toBeInTheDocument();
  feed.fiatRates[0].value = 100000;
});
