import React, { useState } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, act, fireEvent, screen } from '@testing-library/react';
import { EXIT_WINDOW_MS, useBackNavigation } from '../hooks/useBackNavigation';

interface HarnessProps {
  initialTab?: string;
  enabled: boolean;
  onBack?: () => void;
}

const BackNavHarness: React.FC<HarnessProps> = ({
  initialTab = 'dashboard',
  enabled,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const { exitHint } = useBackNavigation({
    activeTab,
    setActiveTab,
    enabled,
    onBack,
  });

  return (
    <div>
      <span data-testid="active-tab">{activeTab}</span>
      <span data-testid="exit-hint">{exitHint ? 'visible' : 'hidden'}</span>
      <button onClick={() => setActiveTab('attendance')}>Go Attendance</button>
      <button onClick={() => setActiveTab('warehouseSiteStore')}>Go Warehouse</button>
    </div>
  );
};

function dispatchPopState(state: any) {
  const event = new PopStateEvent('popstate', { state });
  window.dispatchEvent(event);
}

describe('useBackNavigation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', window.location.href);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pushes initial root + tab on enable, pushes on tab changes, and returns to previous section on popstate { ovidTab }', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const onBack = vi.fn();

    render(<BackNavHarness initialTab="dashboard" enabled={true} onBack={onBack} />);

    expect(replaceSpy).toHaveBeenCalledTimes(1);
    expect(replaceSpy).toHaveBeenCalledWith({ ovidRoot: true }, '', window.location.href);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(pushSpy).toHaveBeenCalledWith({ ovidTab: 'dashboard' }, '', window.location.href);
    expect(screen.getByTestId('active-tab')).toHaveTextContent('dashboard');

    fireEvent.click(screen.getByText('Go Attendance'));
    expect(screen.getByTestId('active-tab')).toHaveTextContent('attendance');
    expect(pushSpy).toHaveBeenCalledTimes(2);
    expect(pushSpy).toHaveBeenLastCalledWith({ ovidTab: 'attendance' }, '', window.location.href);

    fireEvent.click(screen.getByText('Go Warehouse'));
    expect(screen.getByTestId('active-tab')).toHaveTextContent('warehouseSiteStore');
    expect(pushSpy).toHaveBeenCalledTimes(3);
    expect(pushSpy).toHaveBeenLastCalledWith({ ovidTab: 'warehouseSiteStore' }, '', window.location.href);

    const pushCountBeforePop = pushSpy.mock.calls.length;

    act(() => {
      dispatchPopState({ ovidTab: 'attendance' });
    });
    expect(screen.getByTestId('active-tab')).toHaveTextContent('attendance');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(pushSpy).toHaveBeenCalledTimes(pushCountBeforePop);

    act(() => {
      dispatchPopState({ ovidTab: 'dashboard' });
    });
    expect(screen.getByTestId('active-tab')).toHaveTextContent('dashboard');
    expect(onBack).toHaveBeenCalledTimes(2);
    expect(pushSpy).toHaveBeenCalledTimes(pushCountBeforePop);
  });

  it('shows exitHint on first root-BACK, pushes tab entry, and exits via history.back once on second root-BACK within EXIT_WINDOW_MS', () => {
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});

    render(<BackNavHarness initialTab="dashboard" enabled={true} />);
    const pushesAfterInit = pushSpy.mock.calls.length;

    act(() => {
      dispatchPopState({ ovidRoot: true });
    });

    expect(screen.getByTestId('exit-hint')).toHaveTextContent('visible');
    expect(backSpy).not.toHaveBeenCalled();
    expect(pushSpy).toHaveBeenCalledTimes(pushesAfterInit + 1);
    expect(pushSpy).toHaveBeenLastCalledWith({ ovidTab: 'dashboard' }, '', window.location.href);

    act(() => {
      vi.advanceTimersByTime(1000);
      dispatchPopState({ ovidRoot: true });
    });

    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('exit-hint')).toHaveTextContent('hidden');
  });

  it('hides exitHint after EXIT_WINDOW_MS and shows it again on a subsequent root-BACK instead of exiting', () => {
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});

    render(<BackNavHarness initialTab="dashboard" enabled={true} />);

    act(() => {
      dispatchPopState({ ovidRoot: true });
    });
    expect(screen.getByTestId('exit-hint')).toHaveTextContent('visible');
    expect(backSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(EXIT_WINDOW_MS);
    });
    expect(screen.getByTestId('exit-hint')).toHaveTextContent('hidden');

    const pushCountBeforeSecondRoot = pushSpy.mock.calls.length;
    act(() => {
      dispatchPopState({ ovidRoot: true });
    });

    expect(backSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('exit-hint')).toHaveTextContent('visible');
    expect(pushSpy).toHaveBeenCalledTimes(pushCountBeforeSecondRoot + 1);
  });

  it('does nothing with history or popstate while enabled is false', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const onBack = vi.fn();

    render(<BackNavHarness initialTab="dashboard" enabled={false} onBack={onBack} />);

    expect(replaceSpy).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Go Attendance'));
    expect(pushSpy).not.toHaveBeenCalled();

    act(() => {
      dispatchPopState({ ovidTab: 'dashboard' });
      dispatchPopState({ ovidRoot: true });
    });

    expect(screen.getByTestId('active-tab')).toHaveTextContent('attendance');
    expect(screen.getByTestId('exit-hint')).toHaveTextContent('hidden');
    expect(onBack).not.toHaveBeenCalled();
    expect(backSpy).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
  });
});
