import { useEffect, useState } from 'react';
import MainScreen from './components/MainScreen';
import { BrandMark } from './components/ui';
import { parseAppLink, peekPendingInviteCode, readLaunchAppUrl } from './appLinks';
import { hasNaverCallback } from './naverAuth';
import { hasKakaoCallback } from './kakaoAuth';

export default function App() {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const hasDeepLink = Boolean(
    params?.get('invite') ||
    params?.get('attend') ||
    params?.get('game') ||
    peekPendingInviteCode() ||
    hasNaverCallback() ||
    hasKakaoCallback()
  );
  const [currentScreen, setCurrentScreen] = useState<'welcome' | 'main'>(hasDeepLink ? 'main' : 'welcome');

  useEffect(() => {
    if (currentScreen === 'main') return;
    void readLaunchAppUrl().then((url) => {
      if (parseAppLink(url) || parseAppLink(typeof window !== 'undefined' ? window.location.href : '')) {
        setCurrentScreen('main');
      }
    });
  }, [currentScreen]);

  return (
    <div className="bb-app-shell mx-auto flex h-[100dvh] max-w-md flex-col overflow-hidden bg-canvas shadow-[0_0_80px_rgba(0,0,0,0.25)]">
      {currentScreen === 'welcome' ? (
        <div className="flex min-h-0 flex-1 flex-col bg-navy text-white">
          <div className="bb-hero-grid flex-1 flex flex-col px-7 pt-[max(3.5rem,calc(env(safe-area-inset-top,0px)+2rem))] pb-[max(2rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))]">
            <header>
              <div className="flex items-center gap-3 mb-3">
                <BrandMark size={40} tone="light" />
                <div>
                  <h1 className="text-[28px] font-semibold tracking-tight leading-none">
                    림
                  </h1>
                  <p className="text-[11px] font-medium tracking-wide text-white/55 mt-1">농구 동호회 운영</p>
                </div>
              </div>
              <p className="text-sm text-white/70 leading-relaxed max-w-[16rem]">
                일정·경기·멤버를 코트 밖에서 한곳에서.
              </p>
            </header>

            <main className="flex-1 flex flex-col justify-center py-10">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                <p className="text-[11px] font-semibold tracking-wide text-brand mb-4">
                  할 수 있는 일
                </p>
                <ul className="space-y-3.5 text-sm text-white/85">
                  <li className="flex gap-3">
                    <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                    동호회 개설 및 가입 승인
                  </li>
                  <li className="flex gap-3">
                    <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                    멤버 현황과 신청 내역 관리
                  </li>
                  <li className="flex gap-3">
                    <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                    경기 기록과 팀 구성
                  </li>
                </ul>
              </div>
            </main>

            <footer>
              <button
                type="button"
                onClick={() => setCurrentScreen('main')}
                className="bb-btn-accent"
              >
                시작하기
              </button>
            </footer>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <MainScreen />
        </div>
      )}
    </div>
  );
}
