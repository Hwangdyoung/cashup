import { describe, expect, it } from 'vitest';
import { AWAKEN_EXP, DEMO_GUILD_CODE, GUILD_CAP, GUILD_CODE_RE, GUILD_DROP_MISS, MAX_RATE, TICKETS, TIERS, TOTAL } from '../lib/rules.js';
import { awakened, gradeOf, makeGuildCode, maturityPrincipal, openSavings, principal, rates, tier } from '../lib/savings.js';
import { addMates, demoFinish, demoFive, demoMiss, demoTo25, demoWeek, gameFailed, nextDay, nudgeMate, pay, repay, useTicket, walk } from '../lib/actions.js';
import { guildFeed, guildMates, guildQuest } from '../lib/guild.js';

/* CLAUDE.md '확정된 상품 규칙'이 코드에 그대로 들어갔는지 본다 */
const start = (base = 1000) => openSavings({ base });
const payAll = (s, opts = { autoWalk: false }) => {
  while (!s.matured) demoWeek(s, opts);
  return s;
};

describe('금리', () => {
  it('최고 금리는 2.0 + 2.0 + 3.0 = 7.0%', () => {
    expect(MAX_RATE).toBe(7);
    const r = rates(start());
    expect([r.now, r.exp, r.max]).toEqual([2, 5, 7]);
  });

  it('길드 구간: 파티 +0.5 / 레이드 +1.0 / 길드 +1.5 / 연합 +2.0', () => {
    const s = start();
    const at = (n) => {
      s.members = n;
      return rates(s).guild;
    };
    expect([at(1), at(2), at(5), at(6), at(14), at(15), at(29), at(30)]).toEqual([0, 0.5, 0.5, 1, 1, 1.5, 1.5, 2]);
  });

  it('26주 완납하면 S급 우대 3.0%p를 받는다', () => {
    const s = payAll(start());
    expect(s.grade).toBe(5);
    expect(rates(s).now).toBe(5);
    expect(principal(s)).toBe(maturityPrincipal(1000));
    expect(maturityPrincipal(1000)).toBe(351000);
    expect(maturityPrincipal(10000)).toBe(3510000);
  });
});

describe('EXP · 등급', () => {
  it('개설할 때 1주차가 바로 납입된다 (개설 완료의 출금 알림과 같음)', () => {
    const s = start(5000);
    expect(s.weeks[1]).toBe('paid');
    expect(principal(s)).toBe(5000);
    expect(s.exp).toBe(1000);
    expect(pay(s)).toEqual([]); // 같은 주 두 번 납입 없음
  });

  it('납입 +1,000, 8,000보 +100, 10,000보 보너스는 없다', () => {
    const s = start();
    demoWeek(s, { autoWalk: false });
    pay(s);
    expect(s.exp).toBe(2000);
    s.exp = 1000;
    walk(s, 8000);
    expect(s.exp).toBe(1100);
    walk(s, 4000);
    expect(s.exp).toBe(1100);
  });

  it('EXP와 완납 주차를 동시에 채워야 승급 (D: 5,000 · 5주)', () => {
    const s = start();
    s.exp = 9000;
    for (let w = 1; w <= 4; w++) s.weeks[w] = 'paid';
    expect(gradeOf(s)).toBe(0);
    s.weeks[5] = 'paid';
    expect(gradeOf(s)).toBe(1);
  });
});

describe('히든 각성', () => {
  it('걷기 보너스 EXP 10,000 이상이면 열린다', () => {
    const s = start();
    demoTo25(s, { autoWalk: true });
    expect(s.walkExp).toBeGreaterThanOrEqual(AWAKEN_EXP);
    expect(awakened(s)).toBe(true);
  });
  it('걷기 자동 달성을 끄면 쌓이지 않는다', () => {
    const s = start();
    demoTo25(s, { autoWalk: false });
    expect(s.walkExp).toBe(0);
  });
});

describe('미납 · 유예권', () => {
  it('유예권 2장, 다 쓰면 미납 확정되고 S급 우대가 사라진다', () => {
    const s = start();
    demoWeek(s, { autoWalk: false });
    demoMiss(s);
    expect(s.weeks[2]).toBe('gate');
    expect(s.tickets).toBe(TICKETS);
    useTicket(s);
    gameFailed(s, 2, true);
    expect(s.weeks[2]).toBe('gate');
    useTicket(s);
    gameFailed(s, 2, true);
    expect(s.weeks[2]).toBe('lost');
    expect(rates(s).s.st).toBe('fail');
    expect(rates(s).max).toBe(4);
  });

  it('페널티 퀘스트 통과 후 재납입하면 완납으로 인정', () => {
    const s = start();
    demoWeek(s, { autoWalk: false });
    demoMiss(s);
    useTicket(s);
    repay(s, 2);
    expect(s.weeks[2]).toBe('rescued');
    expect(rates(s).s.st).toBe('prog');
  });

  it('26주차가 미납 확정으로 끝나도 만기 결과가 뜬다', () => {
    const s = start();
    s.tickets = 0;
    demoTo25(s, { autoWalk: false });
    pay(s);
    demoWeek(s, { autoWalk: false });
    let fx = [];
    for (let i = 0; i < 7; i++) fx = fx.concat(nextDay(s, { autoWalk: false }));
    expect(s.weeks[TOTAL]).toBe('lost');
    expect(s.matured).toBe(true);
    expect(fx.some((f) => f.type === 'result')).toBe(true);
  });
});

describe('길드원 합류 알림', () => {
  it('구간이 바뀌면 금색 알림', () => {
    const s = start();
    const fx = addMates(s, 1);
    expect(fx[0].kind).toBe('gold');
  });
});

describe('길드 (포스터: 초대 코드로 만들기 · 참여)', () => {
  it('구간 이름은 파티 · 공격대 · 길드 · 연합 길드', () => {
    expect(TIERS.map((t) => t.n)).toEqual(['파티', '공격대', '길드', '연합 길드']);
  });
  it('길드를 만들면 나 혼자, 내 코드가 생긴다', () => {
    const s = openSavings({ base: 1000, guild: { mode: 'create', code: makeGuildCode() } });
    expect(s.members).toBe(1);
    expect(s.guildOwner).toBe(true);
    expect(GUILD_CODE_RE.test(s.guildCode)).toBe(true);
    expect(rates(s).guild).toBe(0);
  });
  it('받은 코드로 참여하면 바로 파티 구간', () => {
    const s = openSavings({ base: 1000, guild: { mode: 'join', code: DEMO_GUILD_CODE } });
    expect(s.guildOwner).toBe(false);
    expect(tier(s)).toBe(0);
    expect(rates(s).guild).toBe(0.5);
  });
});

describe('시연: 만기 · 히든 각성 바로 보기', () => {
  it('게이트를 정리하고 S급 · 히든 각성으로 만기, 걷기 EXP는 26주 최대치를 넘지 않음', () => {
    const s = openSavings({ base: 1000 });
    demoMiss(s);
    const fx = demoFinish(s);
    expect(s.matured).toBe(true);
    expect(s.grade).toBe(5);
    expect(awakened(s)).toBe(true);
    expect(s.walkExp).toBeLessThanOrEqual(TOTAL * 7 * 100);
    expect(fx.some((f) => f.type === 'result')).toBe(true);
  });
});

describe('길드 협동 (시연용 길드원)', () => {
  it('혼자면 길드 퀘스트가 없고, 길드원이 있으면 전원 납입 때 완료 알림', () => {
    const solo = start();
    expect(guildQuest(solo).done).toBe(false);
    const s = start();
    addMates(s, 1); // 1번 길드원은 화요일(1) 납입, 나는 개설 때 1주차 납입
    expect(guildQuest(s).done).toBe(false);
    const fx = nextDay(s, { autoWalk: false });
    expect(guildMates(s)[0].paid).toBe(true);
    expect(guildQuest(s).done).toBe(true);
    expect(fx.some((f) => f.type === 'sys' && f.text.includes('길드 주간 퀘스트'))).toBe(true);
  });

  it(`${GUILD_DROP_MISS}주 연속 미납한 길드원은 경고, 독려하면 다음 날 정리`, () => {
    const s = start();
    addMates(s, 3);
    demoWeek(s, { autoWalk: false });
    demoWeek(s, { autoWalk: false });
    const lazy = guildMates(s)[2];
    expect(lazy.missStreak).toBe(GUILD_DROP_MISS);
    expect(lazy.risk).toBe(true);
    expect(guildQuest(s).done).toBe(false);
    expect(nudgeMate(s, 2).length).toBe(1);
    expect(nudgeMate(s, 2).length).toBe(0); // 같은 사람에게 두 번은 안 보냄
    nextDay(s, { autoWalk: false });
    const after = guildMates(s)[2];
    expect(after.risk).toBe(false);
    expect(after.paid).toBe(true);
    expect(guildFeed(s).some((e) => e.text.includes('밀린 납입'))).toBe(true);
  });
});

describe('길드원마다 주차가 다를 때', () => {
  it('26주를 채운 길드원은 수료로 남아 인원에 계속 들어가고, 주간 퀘스트에서만 빠진다', () => {
    const s = start();
    addMates(s, 1); // 1번 길드원은 나보다 17주 앞
    const t0 = tier(s);
    for (let k = 0; k < 10; k++) demoWeek(s, { autoWalk: false }); // 나 11주차 → 길드원 28주차
    const m = guildMates(s)[0];
    expect(m.graduated).toBe(true);
    expect(s.members).toBe(2);
    expect(tier(s)).toBe(t0); // 수료해도 인원·구간 그대로
    expect(guildQuest(s).total).toBe(1); // 이번 주 납입할 사람은 나뿐
    expect(guildFeed(s, 10).some((e) => e.text.includes('수료'))).toBe(true);
  });
});

describe('길드 정원', () => {
  it(`한 길드는 최대 ${GUILD_CAP}명, 넘치면 더 들어오지 않는다`, () => {
    const s = start();
    addMates(s, 50);
    expect(s.members).toBe(GUILD_CAP);
    expect(tier(s)).toBe(TIERS.length - 1);
    const fx = addMates(s, 1);
    expect(s.members).toBe(GUILD_CAP);
    expect(fx[0].text).toContain('정원');
  });
});

describe('만기 직전 남은 페널티 게이트', () => {
  const at26Gate = () => {
    const s = start();
    demoTo25(s, { autoWalk: true });
    demoWeek(s, { autoWalk: true });
    demoMiss(s); // 26주차 미납 → 게이트 (유예권 남음)
    return s;
  };
  it('26주차가 게이트로 남으면 시간을 더 넘기지 않고 안내만 한다 (걷기 EXP가 26주 최대치를 넘지 않게)', () => {
    const s = at26Gate();
    expect(s.weeks[TOTAL]).toBe('gate');
    const before = JSON.stringify(s);
    for (const f of [() => nextDay(s, { autoWalk: true }), () => demoWeek(s, { autoWalk: true }), () => demoFive(s, { autoWalk: true }), () => demoMiss(s)]) {
      const fx = f();
      expect(fx[0].text).toContain('만기');
    }
    expect(JSON.stringify(s)).toBe(before);
    expect(s.walkExp).toBeLessThanOrEqual(TOTAL * 7 * 100);
  });
  it('게이트를 재납입하면 바로 만기', () => {
    const s = at26Gate();
    useTicket(s);
    const fx = repay(s, TOTAL);
    expect(s.matured).toBe(true);
    expect(fx.some((f) => f.type === 'result')).toBe(true);
  });
  it('25주차 이후에는 25주로 이동이 아무것도 바꾸지 않는다', () => {
    const s = at26Gate();
    const before = JSON.stringify(s);
    demoTo25(s, { autoWalk: true });
    expect(JSON.stringify(s)).toBe(before);
  });
});
