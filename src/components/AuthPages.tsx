import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  createUserWithEmailAndPassword,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from '../lib/firebase';
import { HERO_BANNER_IMAGE } from '../data/defaults';

interface AuthPagesProps {
  mode: 'login' | 'register';
  storeName: string;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onBackToStore: () => void;
  onAdminPortalUnlock: (token: string, email: string) => void;
  onAuthSuccess: () => void;
}

function LoginKineticCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const pointer = { x: width * 0.5, y: height * 0.5 };
    const count = Math.min(72, Math.max(32, Math.floor((width * height) / 22000)));

    const nodes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.55,
      r: 1.4 + (i % 3) * 0.9,
      hue: i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#f59e0b' : '#a78bfa',
    }));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const handlePointer = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointer, { passive: true });

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReduced) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > width) a.vx *= -1;
          if (a.y < 0 || a.y > height) a.vy *= -1;
        }

        const dxPtr = a.x - pointer.x;
        const dyPtr = a.y - pointer.y;
        const distPtr = Math.hypot(dxPtr, dyPtr);
        if (!prefersReduced && distPtr < 160 && distPtr > 0) {
          a.x += (dxPtr / distPtr) * 0.8;
          a.y += (dyPtr / distPtr) * 0.8;
        }

        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = a.hue;
        ctx.globalAlpha = 0.72;
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = a.hue;
            ctx.globalAlpha = (1 - dist / 135) * 0.24;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointer);
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" aria-hidden="true" />;
}

function RegisterPrismCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let tick = 0;

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      tick += 0.012;

      const horizonY = height * 0.48;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.22)';
      ctx.lineWidth = 1;

      const cols = 14;
      for (let i = -cols; i <= cols; i++) {
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + i * 24, horizonY);
        ctx.lineTo(width * 0.5 + i * 165, height);
        ctx.stroke();
      }

      const rows = 10;
      for (let r = 0; r < rows; r++) {
        const progress = ((r / rows) + (prefersReduced ? 0 : (tick * 0.22) % (1 / rows))) % 1;
        const y = horizonY + Math.pow(progress, 2.1) * (height - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.strokeStyle = `rgba(168, 85, 247, ${0.12 + progress * 0.24})`;
        ctx.stroke();
      }
      ctx.restore();

      const orbs = [
        { x: width * 0.22 + Math.cos(tick) * 42, y: height * 0.25 + Math.sin(tick * 1.2) * 28, r: 190, c: 'rgba(244, 63, 94, 0.16)' },
        { x: width * 0.78 + Math.sin(tick * 0.8) * 48, y: height * 0.3 + Math.cos(tick) * 32, r: 230, c: 'rgba(16, 185, 129, 0.14)' },
      ];
      for (const orb of orbs) {
        const grad = ctx.createRadialGradient(orb.x, orb.y, 10, orb.x, orb.y, orb.r);
        grad.addColorStop(0, orb.c);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" aria-hidden="true" />;
}

export function AuthPages({
  mode,
  storeName,
  onSwitchMode,
  onBackToStore,
  onAdminPortalUnlock,
  onAuthSuccess,
}: AuthPagesProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [showFirstRunClaim, setShowFirstRunClaim] = useState(false);
  const [claimPasscode, setClaimPasscode] = useState('');
  const [needsEmailAuthGuide, setNeedsEmailAuthGuide] = useState(false);

  const upsertUserProfile = async (uid: string, name: string, userEmail: string) => {
    const path = `users/${uid}`;
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          uid,
          displayName: (name || userEmail.split('@')[0] || 'Member').slice(0, 80),
          email: userEmail.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      // Only raise structured error if permission denied on signed-in write
      console.warn('Profile sync notice:', error);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await upsertUserProfile(
          cred.user.uid,
          cred.user.displayName || 'Shopper',
          cred.user.email || ''
        );
      }
      onAuthSuccess();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google sign-in failed.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@gmail.com', passcode: claimPasscode }),
      });
      const json = (await res.json()) as { ok?: boolean; token?: string; email?: string; error?: string };
      if (!res.ok || !json.token) {
        setErrorMsg(json.error || 'Could not claim admin passcode.');
        return;
      }
      setShowFirstRunClaim(false);
      onAdminPortalUnlock(json.token, json.email || 'admin@gmail.com');
    } catch {
      setErrorMsg('Unable to reach server to claim admin passcode.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setNeedsEmailAuthGuide(false);
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        if (trimmedEmail === 'admin@gmail.com') {
          const verifyRes = await fetch('/api/admin/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: trimmedEmail, passcode: password }),
          });

          if (verifyRes.status === 428) {
            setShowFirstRunClaim(true);
            setClaimPasscode(password);
            setInfoMsg('First-time setup: confirm your admin passcode below to lock and open the Admin Panel.');
            setLoading(false);
            return;
          }

          if (verifyRes.ok) {
            const verifyData = (await verifyRes.json()) as { token: string; email: string };
            // Also sign in or create Firebase Auth user if Email/Password is enabled
            try {
              await signInWithEmailAndPassword(auth, trimmedEmail, password);
            } catch (fbErr: unknown) {
              const code = (fbErr as { code?: string })?.code || '';
              if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
                try {
                  await createUserWithEmailAndPassword(auth, trimmedEmail, password);
                } catch {
                  // Email/Password may not be enabled yet; server admin token still unlocks portal
                }
              }
            }
            onAdminPortalUnlock(verifyData.token, verifyData.email);
            return;
          }
        }

        // Standard Firebase Email/Password sign-in
        try {
          const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
          if (cred.user) {
            await upsertUserProfile(
              cred.user.uid,
              cred.user.displayName || trimmedEmail.split('@')[0],
              cred.user.email || trimmedEmail
            );
          }
          if (trimmedEmail === 'admin@gmail.com') {
            onAdminPortalUnlock('', trimmedEmail);
          } else {
            onAuthSuccess();
          }
        } catch (fbError: unknown) {
          const code = (fbError as { code?: string })?.code || '';
          if (code === 'auth/operation-not-allowed') {
            setNeedsEmailAuthGuide(true);
            setErrorMsg('Email/Password sign-in is not enabled in Firebase Console yet. Use Google Sign-In below or enable Email/Password in Authentication -> Sign-in method.');
          } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
            setErrorMsg('Invalid email or password.');
          } else {
            setErrorMsg(fbError instanceof Error ? fbError.message : 'Sign-in failed.');
          }
        }
      } else {
        // Register Flow
        if (!displayName.trim()) {
          setErrorMsg('Please enter your full name.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }

        try {
          const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Non-blocking verification send
          }
          try {
            await setDoc(doc(db, 'users', cred.user.uid), {
              uid: cred.user.uid,
              displayName: displayName.trim().slice(0, 80),
              email: trimmedEmail.slice(0, 120),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (fsErr) {
            handleFirestoreError(fsErr, OperationType.CREATE, `users/${cred.user.uid}`);
          }
          onAuthSuccess();
        } catch (fbError: unknown) {
          const code = (fbError as { code?: string })?.code || '';
          if (code === 'auth/operation-not-allowed') {
            setNeedsEmailAuthGuide(true);
            setErrorMsg('Email/Password registration is not enabled in Firebase Console yet. Use Google Sign-In below or enable Email/Password in Firebase Console.');
          } else if (code === 'auth/email-already-in-use') {
            setErrorMsg('An account with this email already exists. Please sign in instead.');
          } else {
            setErrorMsg(fbError instanceof Error ? fbError.message : 'Registration failed.');
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'login') {
    return (
      <div className="min-h-screen relative overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col">
        {/* Animated Aurora Mesh Backdrop */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="absolute -top-40 -left-32 w-[540px] h-[540px] rounded-full bg-sky-500/20 blur-[120px] animate-aurora" />
          <div className="absolute -bottom-40 -right-24 w-[620px] h-[620px] rounded-full bg-amber-500/15 blur-[140px] animate-aurora" />
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[480px] h-[480px] rounded-full bg-indigo-500/15 blur-[130px] animate-float-slow" />
        </div>
        <LoginKineticCanvas />

        {/* Minimal Top Return Bar */}
        <header className="relative z-10 flex items-center justify-between px-6 py-5 max-w-7xl w-full mx-auto">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {storeName}
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('register')}
            className="text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Create account
          </button>
        </header>

        {/* Full-Page Split Login Showcase */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
          <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Editorial Spotlight */}
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-zinc-900/70 min-h-[280px] lg:min-h-[560px] flex flex-col justify-end p-8">
              <img
                src={HERO_BANNER_IMAGE}
                alt="Curated matte black outerwear and hardware"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-65"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/55 to-transparent" />
              <div className="relative z-10 space-y-4">
                <p className="text-xs font-medium tracking-widest uppercase text-amber-400">
                  Member & Admin Access
                </p>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Sign in to {storeName}
                </h1>
                <p className="text-sm text-zinc-300 max-w-md leading-relaxed">
                  Track live orders across your devices, check out with instant QR payments, or unlock the store control console.
                </p>
              </div>
            </div>

            {/* Right Glassmorphic Login Form */}
            <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-zinc-900/80 backdrop-blur-xl p-6 sm:p-10 flex flex-col justify-center">
              <div className="space-y-2 mb-6">
                <h2 className="text-2xl font-bold tracking-tight text-white">Welcome back</h2>
                <p className="text-sm text-zinc-400">
                  Enter your credentials or sign in instantly with Google.
                </p>
              </div>

              {errorMsg && (
                <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="mb-5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
                  {infoMsg}
                </div>
              )}

              {needsEmailAuthGuide && (
                <div className="mb-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1.5">
                  <p className="font-semibold text-amber-300">Enable Email/Password in Firebase Console</p>
                  <p>1. Open Firebase Console → Authentication → Sign-in method.</p>
                  <p>2. Click Email/Password → Toggle Enable → Save.</p>
                  <p>Or use Google Sign-In below right now.</p>
                </div>
              )}

              {showFirstRunClaim ? (
                <form onSubmit={handleClaimAdminPasscode} className="space-y-4">
                  <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-4 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                      <ShieldCheck className="w-4 h-4" />
                      First-Run Admin Setup
                    </div>
                    <p className="text-xs text-zinc-300">
                      Confirm the passcode for <span className="font-mono text-white">admin@gmail.com</span> to secure the Admin Panel on this server.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Admin Passcode (min 6 characters)
                    </label>
                    <input
                      type="password"
                      value={claimPasscode}
                      onChange={(e) => setClaimPasscode(e.target.value)}
                      required
                      minLength={6}
                      className="w-full rounded-xl border border-white/15 bg-zinc-950/80 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      placeholder="Enter passcode to claim"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold py-3 px-4 text-sm transition-colors disabled:opacity-50"
                    >
                      {loading ? 'Securing...' : 'Claim & Open Admin Panel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFirstRunClaim(false)}
                      className="rounded-xl border border-white/15 px-4 py-3 text-sm text-zinc-300 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-white/15 bg-zinc-950/80 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        placeholder="Enter password"
                        className="w-full rounded-xl border border-white/15 bg-zinc-950/80 pl-10 pr-11 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-zinc-950 font-semibold py-3 px-5 text-sm hover:bg-amber-300 transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Signing in...' : 'Sign In'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-xs text-zinc-500">or continue with</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-white/15 bg-zinc-950/70 hover:bg-zinc-800 py-3 px-4 text-sm font-medium text-white transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.9C3.5 21.1 7.4 24 12 24z"
                  />
                </svg>
                Continue with Google
              </button>

              <p className="mt-6 text-center text-sm text-zinc-400">
                New to {storeName}?{' '}
                <button
                  type="button"
                  onClick={() => onSwitchMode('register')}
                  className="font-semibold text-white hover:text-amber-300 underline underline-offset-4"
                >
                  Create an account
                </button>
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // DISTINCT FULL-PAGE CRAZY ANIMATED REGISTER DESIGN
  return (
    <div className="min-h-screen relative overflow-hidden bg-[#090414] text-zinc-100 flex flex-col">
      {/* Perspective Neon Grid + Floating Prism Orbs */}
      <RegisterPrismCanvas />

      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="absolute top-12 right-12 w-72 h-72 rounded-full bg-rose-500/20 blur-[110px] animate-float-slow" />
        <div className="absolute bottom-16 left-10 w-80 h-80 rounded-full bg-emerald-500/15 blur-[120px] animate-aurora" />
      </div>

      <header className="relative z-10 flex items-center justify-between px-6 py-5 max-w-7xl w-full mx-auto">
        <button
          type="button"
          onClick={onBackToStore}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {storeName}
        </button>
        <button
          type="button"
          onClick={() => onSwitchMode('login')}
          className="text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          Already a member? Sign in
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Registration Card */}
          <div className="lg:col-span-7 rounded-2xl border border-fuchsia-400/20 bg-zinc-950/80 backdrop-blur-2xl p-6 sm:p-10 flex flex-col justify-center shadow-2xl">
            <div className="space-y-2 mb-6">
              <p className="text-xs font-medium tracking-widest uppercase text-rose-400">
                Create Member Profile
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                Join {storeName}
              </h1>
              <p className="text-sm text-zinc-400">
                Save your shipping details, track live fulfillment, and check out in seconds across desktop and mobile.
              </p>
            </div>

            {errorMsg && (
              <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {errorMsg}
              </div>
            )}

            {needsEmailAuthGuide && (
              <div className="mb-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1.5">
                <p className="font-semibold text-amber-300">Enable Email/Password in Firebase Console</p>
                <p>Open Firebase Console → Authentication → Sign-in method → Enable Email/Password, or register instantly with Google below.</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    placeholder="Alex Mercer"
                    className="w-full rounded-xl border border-white/15 bg-zinc-900/90 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-white/15 bg-zinc-900/90 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-white/15 bg-zinc-900/90 pl-10 pr-11 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-500 text-white font-semibold py-3 px-5 text-sm hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {loading ? 'Creating account...' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-zinc-500">or register instantly</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-white/15 bg-zinc-900/80 hover:bg-zinc-800 py-3 px-4 text-sm font-medium text-white transition-colors disabled:opacity-50"
            >
              Sign up with Google
            </button>
          </div>

          {/* Right: Member Perks Visual Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-zinc-900/65 backdrop-blur-xl p-8 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <div className="aspect-[4/3] rounded-xl overflow-hidden border border-white/10">
                <img
                  src="/src/assets/images/prod_phantom_headphones_1796995372001.jpg"
                  alt="Onyx Studio Reference Headphones"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-white">Included with your account</h2>
                <ul className="space-y-3 text-sm text-zinc-300">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Real-time order tracking synced across phone and desktop.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Instant checkout with QR Pay, UPI, crypto, or Cash on Delivery.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>One-tap pending order cancellation and direct fulfillment updates.</span>
                  </li>
                </ul>
              </div>
            </div>

            <p className="text-xs text-zinc-500">
              Protected by Firebase Authentication and encrypted Firestore rules.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
