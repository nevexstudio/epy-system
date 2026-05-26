import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail, Lock, Eye, EyeOff, ShieldCheck,
  Loader2, TrendingUp, BarChart2, Activity,
} from 'lucide-react';

/* ── Animated background canvas ─────────────────────────── */
function AnalyticsBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let w, h;

    const resize = () => {
      w = canvas.width  = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    /* Particles */
    const particles = Array.from({ length: 55 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 1.4 + 0.3,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      alpha: Math.random() * 0.4 + 0.1,
    }));

    /* Line chart path points */
    const linePoints = Array.from({ length: 12 }, (_, i) => ({
      x: (i / 11) * window.innerWidth,
      y: window.innerHeight * 0.62 + Math.sin(i * 0.9) * 55 + Math.random() * 30,
    }));
    const linePoints2 = Array.from({ length: 14 }, (_, i) => ({
      x: (i / 13) * window.innerWidth,
      y: window.innerHeight * 0.72 + Math.cos(i * 0.7) * 40 + Math.random() * 25,
    }));

    /* Bar chart data */
    const bars = Array.from({ length: 10 }, (_, i) => ({
      x: 60 + i * 44,
      h: 40 + Math.random() * 90,
      w: 22,
    }));

    let t = 0;

    const draw = () => {
      ctx.clearRect(0, 0, w, h);

      /* grid */
      ctx.strokeStyle = 'rgba(47,107,255,0.045)';
      ctx.lineWidth = 1;
      const step = 48;
      for (let x = 0; x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      /* particles + connections */
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(77,141,255,${p.alpha})`;
        ctx.fill();
      });
      particles.forEach((a, i) => {
        particles.slice(i + 1).forEach(b => {
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(47,107,255,${0.07 * (1 - dist / 120)})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        });
      });

      /* animated line chart 1 */
      const progress = Math.min(1, t / 120);
      ctx.beginPath();
      const pts = linePoints.map((p, i) => ({
        x: p.x, y: p.y + Math.sin(t * 0.012 + i * 0.5) * 12,
      }));
      pts.slice(0, Math.ceil(pts.length * progress)).forEach((p, i) => {
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      });
      const g1 = ctx.createLinearGradient(0, 0, w, 0);
      g1.addColorStop(0, 'rgba(47,107,255,0.0)');
      g1.addColorStop(0.4, 'rgba(47,107,255,0.25)');
      g1.addColorStop(1, 'rgba(77,141,255,0.08)');
      ctx.strokeStyle = g1; ctx.lineWidth = 1.5; ctx.stroke();

      /* fill under line 1 */
      if (progress > 0.1) {
        ctx.lineTo(pts[Math.ceil(pts.length * progress) - 1].x, h);
        ctx.lineTo(pts[0].x, h);
        ctx.closePath();
        const gFill = ctx.createLinearGradient(0, h * 0.55, 0, h);
        gFill.addColorStop(0, 'rgba(47,107,255,0.06)');
        gFill.addColorStop(1, 'rgba(47,107,255,0.0)');
        ctx.fillStyle = gFill; ctx.fill();
      }

      /* line chart 2 */
      ctx.beginPath();
      const pts2 = linePoints2.map((p, i) => ({
        x: p.x, y: p.y + Math.cos(t * 0.009 + i * 0.6) * 10,
      }));
      pts2.slice(0, Math.ceil(pts2.length * progress)).forEach((p, i) => {
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(57,212,208,0.12)'; ctx.lineWidth = 1; ctx.stroke();

      /* bar chart bottom-left */
      bars.forEach((bar, i) => {
        const bh = bar.h * Math.min(1, Math.max(0, progress * 2 - i * 0.08));
        const by = h - 80 - bh;
        const gBar = ctx.createLinearGradient(0, by, 0, by + bh);
        gBar.addColorStop(0, 'rgba(47,107,255,0.22)');
        gBar.addColorStop(1, 'rgba(47,107,255,0.05)');
        ctx.fillStyle = gBar;
        ctx.beginPath();
        ctx.roundRect(bar.x, by, bar.w, bh, 3);
        ctx.fill();
      });

      /* metric circles */
      [[w - 140, 120, 38], [w - 80, 200, 24], [w - 180, 190, 18]].forEach(([cx, cy, r], idx) => {
        const angle = (t * 0.008 + idx * 2.1) % (Math.PI * 2);
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + angle * 1.4);
        ctx.strokeStyle = idx === 0
          ? 'rgba(47,107,255,0.3)'
          : idx === 1 ? 'rgba(57,212,208,0.2)' : 'rgba(139,92,246,0.2)';
        ctx.lineWidth = idx === 0 ? 2 : 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      t++;
      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

/* ── Input field ─────────────────────────────────────────── */
function InputField({ type, placeholder, value, onChange, icon: Icon, right }) {
  return (
    <div className="relative group">
      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-200"
        style={{ color: 'rgba(255,255,255,0.28)' }}>
        <Icon size={15} />
      </div>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        required
        style={{
          width: '100%',
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '10px',
          padding: '11px 42px',
          color: '#E6EDF3',
          fontSize: '13px',
          outline: 'none',
          transition: 'all 0.2s',
        }}
        onFocus={e => {
          e.target.style.borderColor = 'rgba(47,107,255,0.55)';
          e.target.style.background = 'rgba(47,107,255,0.06)';
          e.target.style.boxShadow = '0 0 0 3px rgba(47,107,255,0.1)';
        }}
        onBlur={e => {
          e.target.style.borderColor = 'rgba(255,255,255,0.08)';
          e.target.style.background = 'rgba(255,255,255,0.04)';
          e.target.style.boxShadow = 'none';
        }}
        onMouseEnter={e => {
          if (document.activeElement !== e.target)
            e.target.style.borderColor = 'rgba(255,255,255,0.14)';
        }}
        onMouseLeave={e => {
          if (document.activeElement !== e.target)
            e.target.style.borderColor = 'rgba(255,255,255,0.08)';
        }}
      />
      {right && (
        <div className="absolute right-3.5 top-1/2 -translate-y-1/2">{right}</div>
      )}
    </div>
  );
}

/* ── Main Login ──────────────────────────────────────────── */
export default function Login() {
  const { login } = useAuth();
  const [form, setForm]       = useState({ email: '', senha: '' });
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form.email, form.senha);
    } catch (err) {
      setError(err.response?.data?.error || 'Credenciais inválidas. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen flex items-center justify-center relative overflow-hidden"
      style={{ background: '#07111f' }}
    >
      {/* Animated canvas background */}
      <AnalyticsBackground />

      {/* Central glow */}
      <div
        className="absolute pointer-events-none"
        style={{
          bottom: '-10%', left: '50%', transform: 'translateX(-50%)',
          width: '70vw', height: '55vh',
          background: 'radial-gradient(ellipse, rgba(47,107,255,0.12) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          top: '20%', left: '50%', transform: 'translateX(-50%)',
          width: '50vw', height: '40vh',
          background: 'radial-gradient(ellipse, rgba(47,107,255,0.07) 0%, transparent 70%)',
          filter: 'blur(60px)',
        }}
      />

      {/* Card */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full"
        style={{ maxWidth: 420, padding: '0 20px' }}
      >
        <div
          style={{
            background: 'rgba(10,20,38,0.8)',
            backdropFilter: 'blur(28px)',
            WebkitBackdropFilter: 'blur(28px)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '20px',
            boxShadow: '0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(47,107,255,0.07), inset 0 1px 0 rgba(255,255,255,0.05)',
            overflow: 'hidden',
          }}
        >
          {/* Top accent line */}
          <div style={{
            height: 1,
            background: 'linear-gradient(90deg, transparent 0%, rgba(47,107,255,0.8) 35%, rgba(77,141,255,1) 55%, rgba(57,212,208,0.4) 80%, transparent 100%)',
          }} />

          <div style={{ padding: '28px 32px 26px' }}>
            {/* Logo + header */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              className="flex flex-col items-center"
              style={{ marginBottom: 10 }}
            >
              {/* Badge + ícone agrupados */}
              <div className="flex flex-col items-center" style={{ gap: 6, marginBottom: 4 }}>
                <div
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '3px 10px',
                    background: 'rgba(47,107,255,0.08)',
                    border: '1px solid rgba(47,107,255,0.18)',
                    borderRadius: '99px',
                    color: 'rgba(77,141,255,0.85)',
                    fontSize: '10px',
                    fontWeight: 600,
                    letterSpacing: '0.07em',
                  }}
                >
                  <Activity size={9} />
                  PLATAFORMA ANALÍTICA
                </div>

                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 36, height: 36,
                    background: 'linear-gradient(135deg, rgba(47,107,255,0.18) 0%, rgba(77,141,255,0.08) 100%)',
                    border: '1px solid rgba(47,107,255,0.28)',
                    borderRadius: '10px',
                    boxShadow: '0 0 16px rgba(47,107,255,0.18)',
                  }}
                >
                  <TrendingUp size={16} style={{ color: '#4D8DFF' }} />
                </div>
              </div>

              {/* Logo — clip de whitespace do PNG via wrapper overflow hidden */}
              <div style={{ width: 180, overflow: 'hidden', lineHeight: 0 }}>
                <img
                  src="/logo.png"
                  alt="Bunzl EPI"
                  style={{
                    width: '100%',
                    height: 'auto',
                    display: 'block',
                    filter: 'brightness(0) invert(1)',
                    opacity: 0.9,
                    margin: '-8% 0',
                  }}
                />
              </div>
            </motion.div>

            {/* Welcome text */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              style={{ marginBottom: 14, textAlign: 'center' }}
            >
              <h1 style={{ color: '#E6EDF3', fontSize: '24px', fontWeight: 700, marginBottom: 3, letterSpacing: '-0.03em' }}>
                Bem-vindo
              </h1>
              <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '12px', margin: 0 }}>
                Acesse sua conta para continuar
              </p>
            </motion.div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  transition={{ duration: 0.2 }}
                  style={{
                    background: 'rgba(248,81,73,0.09)',
                    border: '1px solid rgba(248,81,73,0.22)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    color: '#F85149',
                    fontSize: '12px',
                    marginBottom: 14,
                  }}
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form */}
            <motion.form
              onSubmit={handleSubmit}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.4 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 9 }}
            >
              {/* Email */}
              <div>
                <label style={{ display: 'block', color: 'rgba(255,255,255,0.45)', fontSize: '11px', fontWeight: 600, marginBottom: 5, letterSpacing: '0.06em' }}>
                  E-MAIL
                </label>
                <InputField
                  type="email"
                  placeholder="seu@email.com"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  icon={Mail}
                />
              </div>

              {/* Password */}
              <div>
                <label style={{ display: 'block', color: 'rgba(255,255,255,0.45)', fontSize: '11px', fontWeight: 600, marginBottom: 5, letterSpacing: '0.06em' }}>
                  SENHA
                </label>
                <InputField
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••••"
                  value={form.senha}
                  onChange={e => setForm(f => ({ ...f, senha: e.target.value }))}
                  icon={Lock}
                  right={
                    <button
                      type="button"
                      onClick={() => setShowPass(v => !v)}
                      style={{ color: 'rgba(255,255,255,0.28)', transition: 'color 0.15s', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      onMouseEnter={e => e.currentTarget.style.color = 'rgba(255,255,255,0.65)'}
                      onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.28)'}
                    >
                      {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  }
                />
              </div>

              {/* Remember */}
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                  <div
                    onClick={() => setRemember(v => !v)}
                    style={{
                      width: 15, height: 15,
                      borderRadius: 4,
                      border: remember ? '1px solid rgba(47,107,255,0.65)' : '1px solid rgba(255,255,255,0.13)',
                      background: remember ? 'rgba(47,107,255,0.28)' : 'rgba(255,255,255,0.03)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.15s', cursor: 'pointer', flexShrink: 0,
                    }}
                  >
                    {remember && (
                      <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                        <path d="M1 3L3 5L7 1" stroke="#4D8DFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                  <span style={{ color: 'rgba(255,255,255,0.38)', fontSize: '12px' }}>Lembrar de mim</span>
                </label>
              </div>

              {/* Submit */}
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={!loading ? { scale: 1.012 } : {}}
                whileTap={!loading ? { scale: 0.988 } : {}}
                style={{
                  marginTop: 6,
                  width: '100%',
                  padding: '13px',
                  borderRadius: '11px',
                  background: loading
                    ? 'rgba(47,107,255,0.35)'
                    : 'linear-gradient(135deg, #2F6BFF 0%, #4D8DFF 100%)',
                  border: '1px solid rgba(77,141,255,0.35)',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  boxShadow: loading ? 'none' : '0 0 24px rgba(47,107,255,0.3), inset 0 1px 0 rgba(255,255,255,0.12)',
                  transition: 'box-shadow 0.2s, background 0.2s',
                }}
                onMouseEnter={e => {
                  if (!loading) e.currentTarget.style.boxShadow = '0 0 36px rgba(47,107,255,0.45), inset 0 1px 0 rgba(255,255,255,0.18)';
                }}
                onMouseLeave={e => {
                  if (!loading) e.currentTarget.style.boxShadow = '0 0 24px rgba(47,107,255,0.3), inset 0 1px 0 rgba(255,255,255,0.12)';
                }}
              >
                {loading
                  ? <><Loader2 size={15} className="animate-spin" /> Autenticando...</>
                  : <><ShieldCheck size={15} /> Entrar na plataforma</>}
              </motion.button>
            </motion.form>

            {/* Footer */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.4 }}
              style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
            >
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.07))' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'rgba(255,255,255,0.22)', fontSize: '10px', whiteSpace: 'nowrap' }}>
                <ShieldCheck size={10} />
                Acesso seguro e criptografado
              </div>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, rgba(255,255,255,0.07), transparent)' }} />
            </motion.div>
          </div>
        </div>

        <p style={{ textAlign: 'center', color: 'rgba(255,255,255,0.15)', fontSize: '10px', marginTop: 12 }}>
          © {new Date().getFullYear()} Bunzl EPI · Analytics Enterprise
        </p>
      </motion.div>
    </div>
  );
}
