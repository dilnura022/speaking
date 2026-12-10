'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import I18N from '@/lib/i18n';
import { api, hasToken, loadToken, setToken } from '@/lib/api';
import type { ApiError, Lang, Me, Plan, Report, Session } from '@/lib/types';

type Mode = 'reg' | 'login';

interface AppCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  ready: boolean;
  /** Token bor, lekin server (Render) hali uyg'onmagan: hisob tiklanmoqda */
  booting: boolean;
  t: (k: string) => string;
  /** Eng so'nggi tilni qaytaradi: setTimeout / async callback ichida ishlatish uchun */
  tr: (k: string) => string;
  me: Me | null;
  setMe: (m: Me | ((prev: Me | null) => Me | null) | null) => void;
  sessions: Session[];
  addSession: (s: Session) => number | null;
  resetSessions: () => void;
  report: Report | null;
  setReport: (r: Report | null) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  enter: (u: Me, goTrain?: boolean) => void;
  leave: () => void;
  buy: (plan: Plan) => void;
  payPlan: Plan | null;
  closePay: () => void;
  toggleTheme: () => void;
  dateLocale: string;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp must be used inside <AppProvider>');
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('uz');
  const [ready, setReady] = useState(false);
  const [booting, setBooting] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [reg, setReg] = useState(false);
  const [mode, setMode] = useState<Mode>('reg');
  const [payPlan, setPayPlan] = useState<Plan | null>(null);

  const langRef = useRef<Lang>(lang);
  const sessionsRef = useRef<Session[]>([]);

  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
    document.title = 'SpeakUp — ' + (lang === 'uz' ? 'nutq trenajyori' : 'тренажёр речи');
  }, [lang]);

  const t = useCallback((k: string) => I18N[lang][k] || k, [lang]);
  const tr = useCallback((k: string) => I18N[langRef.current][k] || k, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem('suLang', l);
    } catch {}
  }, []);

  const enter = useCallback((u: Me, goTrain?: boolean) => {
    setMe(u);
    setReg(false);
    try {
      if (location.hash === '#auth' || location.hash === '#login') history.replaceState(null, '', location.pathname + location.search);
    } catch {}
    api<Session[]>('/api/sessions')
      .then((a) => {
        sessionsRef.current = a;
        setSessions(a);
      })
      .catch(() => {});
    if (goTrain) {
      setTimeout(() => document.getElementById('train')?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, []);

  const leave = useCallback(() => {
    setToken(null);
    setMe(null);
    sessionsRef.current = [];
    setSessions([]);
    setReport(null);
    setReg(false);
    window.scrollTo(0, 0);
  }, []);

  const addSession = useCallback((x: Session): number | null => {
    const cur = sessionsRef.current;
    const prev = cur.length ? cur[cur.length - 1].s : null;
    const next = [...cur, x].slice(-60);
    sessionsRef.current = next;
    setSessions(next);
    api<{ me: Me }>('/api/sessions', { method: 'POST', body: x })
      .then((j) => setMe(j.me))
      .catch((j: ApiError) => {
        if (j && j.status === 402) setMe((m) => (m ? { ...m, today: m.limit } : m));
      });
    return prev;
  }, []);

  const resetSessions = useCallback(() => {
    sessionsRef.current = [];
    setSessions([]);
    setReport(null);
    api('/api/sessions', { method: 'DELETE' }).catch(() => {});
  }, []);

  const buy = useCallback(
    (plan: Plan) => {
      if (!me) {
        setReg(true);
        setMode('reg');
        window.location.hash = '#auth';
        window.scrollTo(0, 0);
        return;
      }
      setPayPlan(plan);
    },
    [me]
  );

  const closePay = useCallback(() => setPayPlan(null), []);

  const toggleTheme = useCallback(() => {
    const h = document.documentElement;
    const d =
      h.getAttribute('data-theme') ||
      (window.matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    h.setAttribute('data-theme', d === 'dark' ? 'light' : 'dark');
  }, []);

  // Boshlang'ich holat: til, token, hash
  useEffect(() => {
    let l: Lang = 'uz';
    try {
      const sv = localStorage.getItem('suLang');
      if (sv === 'ru' || sv === 'uz') l = sv;
      else if ((navigator.language || '').slice(0, 2) === 'ru') l = 'ru';
    } catch {}
    setLangState(l);

    let alive = true;
    api('/api/health').catch(() => {}); // serverni oldindan uyg'otish
    if (loadToken()) {
      // Render uxlab qolgan bo'lsa birinchi so'rovlar 502/503 qaytaradi: foydalanuvchini chiqarib yubormasdan qayta urinamiz.
      // Faqat server aniq 401 desa (token yaroqsiz) seans tugatiladi.
      setBooting(true);
      (async () => {
        const deadline = Date.now() + 150000;
        for (let i = 0; alive && Date.now() < deadline; i++) {
          try {
            const u = await api<Me>('/api/me');
            if (alive) enter(u);
            break;
          } catch (e) {
            if ((e as ApiError)?.status === 401) {
              setToken(null);
              break;
            }
            await new Promise((r) => setTimeout(r, Math.min(1000 * 1.6 ** i, 6000)));
          }
        }
        if (alive) setBooting(false);
      })();
    }
    setReady(true);

    const onHash = () => {
      const a = (location.hash === '#auth' || location.hash === '#login') && !hasToken();
      setReg(a);
      if (a) {
        setMode(location.hash === '#login' ? 'login' : 'reg');
        window.scrollTo(0, 0);
      }
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => {
      alive = false;
      window.removeEventListener('hashchange', onHash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const premium = !!(me && me.premium);
  const cls = 'app ' + (me ? 'in' : 'out') + (reg ? ' reg' : '') + (premium ? ' prem' : '') + (booting && !me ? ' boot' : '');

  const value = useMemo<AppCtx>(
    () => ({
      lang,
      setLang,
      ready,
      booting,
      t,
      tr,
      me,
      setMe,
      sessions,
      addSession,
      resetSessions,
      report,
      setReport,
      mode,
      setMode,
      enter,
      leave,
      buy,
      payPlan,
      closePay,
      toggleTheme,
      dateLocale: lang === 'uz' ? 'uz' : 'ru'
    }),
    [lang, setLang, ready, booting, t, tr, me, sessions, addSession, resetSessions, report, mode, enter, leave, buy, payPlan, closePay, toggleTheme]
  );

  return (
    <Ctx.Provider value={value}>
      <div className={cls}>
        {booting && !me && (
          <div className="bootbar" role="status" aria-live="polite">
            <span className="bootdot" aria-hidden="true" />
            {t('boot.wait')}
          </div>
        )}
        {children}
      </div>
    </Ctx.Provider>
  );
}
