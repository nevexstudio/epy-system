/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        /* ── Dark surface layers ───────────────────────────── */
        surface: {
          base:     '#0D1117',
          primary:  '#161B22',
          elevated: '#1C2128',
          overlay:  '#22272E',
          hover:    '#2D333B',
        },
        /* ── Text tokens ────────────────────────────────────── */
        ink: {
          primary:   '#E6EDF3',
          secondary: '#7D8590',
          muted:     '#484F58',
          disabled:  '#30363D',
        },
        /* ── Analytics accent palette ─────────────────────── */
        analytics: {
          blue:   '#2F81F7',
          cyan:   '#39D4D0',
          green:  '#3FB950',
          yellow: '#D29922',
          red:    '#F85149',
          purple: '#8957E5',
          orange: '#E3B341',
        },
        /* ── Brand (updated for dark) ─────────────────────── */
        brand: {
          50:  '#E6EDF3',
          100: '#C9D1D9',
          200: '#8B949E',
          300: '#6E7681',
          400: '#484F58',
          500: '#2F81F7',
          600: '#1F6FEB',
          700: '#1158CC',
          800: '#0D419D',
          900: '#082B6E',
          950: '#041035',
        },
        accent: {
          400: '#E3B341',
          500: '#D29922',
          600: '#B88105',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        'card':         '0 1px 3px rgba(0,0,0,0.4), 0 0 0 1px rgba(240,246,252,0.07)',
        'card-hover':   '0 4px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(47,129,247,0.25)',
        'glow-blue':    '0 0 24px rgba(47,129,247,0.18)',
        'glow-green':   '0 0 24px rgba(63,185,80,0.18)',
        'glow-purple':  '0 0 24px rgba(137,87,229,0.18)',
        'glow-accent':  '0 0 24px var(--accent-glow, rgba(47,129,247,0.18))',
        'inner-glow':   'inset 0 1px 0 rgba(255,255,255,0.06)',
      },
      animation: {
        'fade-in':      'fadeIn 0.25s ease-out',
        'slide-up':     'slideUp 0.3s ease-out',
        'slide-right':  'slideRight 0.25s ease-out',
        'glow-pulse':   'glowPulse 3s ease-in-out infinite',
        'skeleton':     'skeleton 1.6s ease-in-out infinite',
        'counter':      'counter 0.6s ease-out',
        'float':        'float 6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        slideRight: {
          from: { opacity: '0', transform: 'translateX(-10px)' },
          to:   { opacity: '1', transform: 'translateX(0)' },
        },
        glowPulse: {
          '0%, 100%': { opacity: '0.4' },
          '50%':       { opacity: '1' },
        },
        skeleton: {
          '0%':   { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
        counter: {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.95)' },
          to:   { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%':       { transform: 'translateY(-6px)' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};
