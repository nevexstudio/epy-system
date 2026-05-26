import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';

export const PORTFOLIO_THEMES = {
  bunzl: {
    accent:       '#2F81F7',
    accentRgb:    '47, 129, 247',
    glow:         'rgba(47, 129, 247, 0.15)',
    glowStrong:   'rgba(47, 129, 247, 0.28)',
    light:        'rgba(47, 129, 247, 0.08)',
    gradient:     'linear-gradient(135deg, rgba(47,129,247,0.07) 0%, transparent 55%)',
    badge:        'Bunzl EPI',
    badgeIcon:    '●',
    chartPalette: ['#2F81F7','#39D4D0','#3FB950','#E3B341','#F85149','#8957E5','#D29922'],
  },
  sp: {
    accent:       '#3FB950',
    accentRgb:    '63, 185, 80',
    glow:         'rgba(63, 185, 80, 0.15)',
    glowStrong:   'rgba(63, 185, 80, 0.28)',
    light:        'rgba(63, 185, 80, 0.08)',
    gradient:     'linear-gradient(135deg, rgba(63,185,80,0.07) 0%, transparent 55%)',
    badge:        'SP Equipamentos',
    badgeIcon:    '●',
    chartPalette: ['#3FB950','#39D4D0','#2F81F7','#E3B341','#F85149','#8957E5','#D29922'],
  },
  comparativo: {
    accent:       '#8957E5',
    accentRgb:    '137, 87, 229',
    glow:         'rgba(137, 87, 229, 0.15)',
    glowStrong:   'rgba(137, 87, 229, 0.28)',
    light:        'rgba(137, 87, 229, 0.08)',
    gradient:     'linear-gradient(135deg, rgba(137,87,229,0.07) 0%, transparent 55%)',
    badge:        'Modo Comparativo',
    badgeIcon:    '⬡',
    chartPalette: ['#8957E5','#39D4D0','#2F81F7','#E3B341','#F85149','#3FB950','#D29922'],
  },
};

const ThemeContext = createContext({
  ...PORTFOLIO_THEMES.bunzl,
  colorMode: 'dark',
  toggleColorMode: () => {},
});

export function ThemeProvider({ children }) {
  const { selectedPortfolio } = useAuth();
  const portfolio = PORTFOLIO_THEMES[selectedPortfolio] || PORTFOLIO_THEMES.bunzl;

  const [colorMode, setColorMode] = useState(() => {
    return localStorage.getItem('epi_color_mode') || 'dark';
  });

  /* Aplica classe html.light e persiste */
  useEffect(() => {
    const html = document.documentElement;
    if (colorMode === 'light') {
      html.classList.add('light');
      html.classList.remove('dark');
    } else {
      html.classList.remove('light');
      html.classList.add('dark');
    }
    localStorage.setItem('epi_color_mode', colorMode);
  }, [colorMode]);

  /* Injeta variáveis de portfólio no :root */
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent',       portfolio.accent);
    root.style.setProperty('--accent-rgb',   portfolio.accentRgb);
    root.style.setProperty('--accent-glow',  portfolio.glow);
    root.style.setProperty('--accent-light', portfolio.light);
    root.style.setProperty('--bg-gradient',  portfolio.gradient);
  }, [portfolio]);

  const toggleColorMode = useCallback(() => {
    const html = document.documentElement;
    html.classList.add('theme-transitioning');
    setColorMode(prev => (prev === 'dark' ? 'light' : 'dark'));
    setTimeout(() => html.classList.remove('theme-transitioning'), 300);
  }, []);

  const value = { ...portfolio, colorMode, toggleColorMode };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
