import { Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle() {
  const { colorMode, toggleColorMode, accent, glow } = useTheme();
  const isDark = colorMode === 'dark';

  return (
    <motion.button
      onClick={toggleColorMode}
      title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      aria-label="Alternar tema"
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '32px',
        height: '32px',
        borderRadius: '8px',
        border: '1px solid var(--border-mid)',
        background: isDark
          ? 'rgba(255,255,255,0.04)'
          : 'rgba(0,0,0,0.04)',
        color: 'var(--text-muted)',
        cursor: 'pointer',
        flexShrink: 0,
        outline: 'none',
        transition: 'border-color 0.2s, background 0.2s',
        overflow: 'hidden',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = accent;
        e.currentTarget.style.color = accent;
        e.currentTarget.style.boxShadow = `0 0 10px ${glow}`;
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--border-mid)';
        e.currentTarget.style.color = 'var(--text-muted)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
            animate={{ rotate: 0,   opacity: 1, scale: 1   }}
            exit={{    rotate:  90, opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ display: 'flex', alignItems: 'center' }}
          >
            <Sun size={14} strokeWidth={2} />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ rotate:  90, opacity: 0, scale: 0.6 }}
            animate={{ rotate:   0, opacity: 1, scale: 1   }}
            exit={{    rotate: -90, opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ display: 'flex', alignItems: 'center' }}
          >
            <Moon size={14} strokeWidth={2} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
