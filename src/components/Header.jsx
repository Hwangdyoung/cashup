import { PAY_DAYS, RANK } from '../lib/rules.js';
import { HUNTER, RC, RT } from '../lib/characters.js';
import { pct } from '../lib/format.js';
import { rates } from '../lib/savings.js';

/* 적금 상세 위쪽: 등급 배지 · 헌터 이름 · 주차 · 만기 예상 금리 */
export default function Header({ s, onRate }) {
  const g = s.grade;
  return (
    <div className="hdr">
      <div className="rk" style={{ background: RC[g], color: RT[g] }}>
        {RANK[g]}
      </div>
      <div className="who">
        <b>
          {HUNTER.n} <em>{RANK[g]}급 헌터</em>
        </b>
        <span>{s.matured ? '26주 도전 완료' : `${s.wk}주차 · 매주 ${PAY_DAYS[s.payDay]}요일 자동이체`}</span>
      </div>
      <button type="button" className="ratepill" aria-label="우대금리 보기" onClick={onRate}>
        <span>만기 예상</span>
        <b>{pct(rates(s).exp)}</b>
      </button>
    </div>
  );
}

/* 효과음·BGM 켜고 끄기 (적금 상세 상단 바 오른쪽) */
export function SoundButton({ on, onClick }) {
  return (
    <button type="button" className="snd" aria-label="효과음과 배경음" aria-pressed={on} title={on ? '소리 끄기 (M)' : '소리 켜기 (M)'} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="spk" d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" />
        <path className="w" d="M15.3 9.2a4 4 0 0 1 0 5.6M17.9 6.6a7.6 7.6 0 0 1 0 10.8" />
        <path className="x" d="M16 9.6l4.8 4.8M20.8 9.6L16 14.4" />
      </svg>
    </button>
  );
}
