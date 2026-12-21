import { fireEvent, render, screen } from '@testing-library/react';
import { StickyNav } from './components';
import { LandingCopyProvider } from './landingI18n';

const setLanguage = jest.fn();

jest.mock('@/store/settingsStore', () => ({
  useSettingsStore: (selector: (state: { setLanguage: typeof setLanguage }) => unknown) =>
    selector({ setLanguage }),
}));

describe('StickyNav localization', () => {
  beforeEach(() => {
    setLanguage.mockClear();
  });

  test('renders Chinese navigation labels and can switch back to English', () => {
    render(
      <LandingCopyProvider language="zh">
        <StickyNav />
      </LandingCopyProvider>
    );

    expect(screen.getByRole('link', { name: '首页' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '问题' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '产品预览' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch landing page to English$/ }));

    expect(setLanguage).toHaveBeenCalledWith('en');
  });

  test('each language toggle leads its accessible name with its visible shorthand (WCAG 2.5.3 Label in Name)', () => {
    // Pedagogy V3 (Q10 follow-up, found by the V3 browser spec): the toggles show "EN" / "中文", so a
    // voice-control user who says the visible text must find it inside the accessible name.
    render(
      <LandingCopyProvider language="en">
        <StickyNav />
      </LandingCopyProvider>
    );
    const en = screen.getByRole('button', { name: /^EN — Switch landing page to English$/ });
    const zh = screen.getByRole('button', { name: /^中文 — Switch landing page to Chinese$/ });
    expect(en).toHaveTextContent(/^EN$/);
    expect(zh).toHaveTextContent(/^中文$/);
    expect(en).toHaveAttribute('aria-pressed', 'true');
    expect(zh).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(zh);
    expect(setLanguage).toHaveBeenCalledWith('zh');
  });
  test('the nav is a fixed-light island (data-light-surface) and carries no dark: utility (R08)', () => {
    const { container } = render(
      <LandingCopyProvider language="en">
        <StickyNav />
      </LandingCopyProvider>
    );

    const nav = container.querySelector('nav');
    expect(nav).toHaveAttribute('data-light-surface', 'true');
    expect([...container.querySelectorAll('[class*="dark:"]')]).toEqual([]);
  });
});
