import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';
import { Mail, LockKeyhole, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import './auth.css';

type AuthMode = 'login' | 'register' | 'reset';

function getErrorMessage(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : '';

  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'อีเมลนี้มีบัญชีอยู่แล้ว',
    'auth/invalid-email': 'รูปแบบอีเมลไม่ถูกต้อง',
    'auth/weak-password': 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร',
    'auth/invalid-credential': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    'auth/user-disabled': 'บัญชีนี้ถูกระงับการใช้งาน',
    'auth/user-not-found': 'ไม่พบบัญชีผู้ใช้นี้',
    'auth/wrong-password': 'รหัสผ่านไม่ถูกต้อง',
    'auth/popup-closed-by-user': 'คุณปิดหน้าต่างเข้าสู่ระบบ Google',
    'auth/popup-blocked': 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ กรุณาอนุญาต Popup',
    'auth/unauthorized-domain': 'โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Console',
    'auth/network-request-failed': 'เชื่อมต่ออินเทอร์เน็ตไม่สำเร็จ กรุณาลองใหม่',
    'auth/too-many-requests': 'มีการลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่',
  };

  return messages[code] || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง';
}

export default function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setMessage('');
    setSuccess(false);
    setPassword('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setSuccess(false);

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setMessage('กรุณากรอกอีเมล');
      return;
    }

    if (mode !== 'reset' && !password) {
      setMessage('กรุณากรอกรหัสผ่าน');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setMessage('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }

    setBusy(true);

    try {
      if (mode === 'register') {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      } else if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        setSuccess(true);
        setMessage('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลแล้ว กรุณาตรวจสอบกล่องจดหมาย');
      }
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const googleLogin = async () => {
    setMessage('');
    setBusy(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className={`auth-card ${mode === 'login' ? 'auth-card-login' : ''}`}>
        <div className="auth-brand">
          <img className="auth-logo" src="/pwa-192.png" alt="Malimoney" />
          <h1>Malimoney</h1>
          <p>จัดการเงินของคุณอย่างเป็นระบบ</p>
        </div>

        {mode !== 'login' && (
          <div className="auth-heading">
            <h2>{mode === 'register' ? 'สร้างบัญชีใหม่' : 'ตั้งรหัสผ่านใหม่'}</h2>
            <p>
              {mode === 'register'
                ? 'สมัครสมาชิกเพื่อเริ่มใช้งาน Malimoney'
                : 'กรอกอีเมลเพื่อรับลิงก์ตั้งรหัสผ่านใหม่'}
            </p>
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="auth-email">อีเมล</label>
          <div className="auth-input-wrap">
            <Mail size={18} />
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="example@email.com"
              value={email}
              onChange={event => setEmail(event.target.value)}
              disabled={busy}
              required
            />
          </div>

          {mode !== 'reset' && (
            <>
              <label htmlFor="auth-password">รหัสผ่าน</label>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  disabled={busy}
                  required
                />
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setShowPassword(value => !value)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </>
          )}

          {mode === 'login' && (
            <button
              type="button"
              className="auth-forgot"
              onClick={() => changeMode('reset')}
              disabled={busy}
            >
              ลืมรหัสผ่าน?
            </button>
          )}

          {message && (
            <div className={`auth-message ${success ? 'success' : 'error'}`} role="alert">
              {message}
            </div>
          )}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? (
              <LoaderCircle className="auth-spinner" size={18} />
            ) : mode === 'login' ? (
              'เข้าสู่ระบบ'
            ) : mode === 'register' ? (
              'สมัครสมาชิก'
            ) : (
              'ส่งลิงก์ตั้งรหัสผ่าน'
            )}
          </button>
        </form>

        {mode !== 'reset' && (
          <>
            <div className="auth-divider"><span>หรือ</span></div>
            <button
              type="button"
              className="auth-google"
              onClick={googleLogin}
              disabled={busy}
            >
              <span className="auth-google-g">G</span>
              เข้าสู่ระบบด้วย Google
            </button>
          </>
        )}

        <div className="auth-switch">
          {mode === 'login' ? (
            <>
              ยังไม่มีบัญชี?{' '}
              <button type="button" onClick={() => changeMode('register')} disabled={busy}>
                สมัครสมาชิก
              </button>
            </>
          ) : mode === 'register' ? (
            <>
              มีบัญชีอยู่แล้ว?{' '}
              <button type="button" onClick={() => changeMode('login')} disabled={busy}>
                เข้าสู่ระบบ
              </button>
            </>
          ) : (
            <button type="button" onClick={() => changeMode('login')} disabled={busy}>
              กลับไปเข้าสู่ระบบ
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
