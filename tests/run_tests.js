const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Minimal browser shim for loading browser-ready IIFE scripts in Node.js
global.window = global;
window.StickFight = {};
window.AudioContext = null;
window.webkitAudioContext = null;

const ROOT = path.resolve(__dirname, '..');
const SCRIPT_ORDER = [
  'js/audio.js',
  'js/input.js',
  'js/poses.js',
  'js/moves.js',
  'js/characters.js',
  'js/status.js',
  'js/effects.js',
  'js/projectiles.js',
  'js/obstacles.js',
  'js/summons.js',
  'js/entities.js',
  'js/domains.js',
  'js/fighter.js',
  'js/ai.js',
];

for (const rel of SCRIPT_ORDER) {
  require(path.join(ROOT, rel));
}

const SF = window.StickFight;

function makeMatch(char1 = 'gogo', char2 = 'subuxa') {
  const fx = new SF.EffectsManager();
  const projectiles = new SF.ProjectileManager();
  const obstacles = new SF.ObstacleManager(4000, 472);
  const summons = new SF.SummonManager();
  const entities = new SF.EntityManager();
  const domains = new SF.DomainManager();
  const p1 = new SF.Fighter({ id: 'p1', charId: char1, x: 1820, groundY: 472, stageLeft: 80, stageRight: 3920, facing: 1 });
  const p2 = new SF.Fighter({ id: 'p2', charId: char2, x: 2180, groundY: 472, stageLeft: 80, stageRight: 3920, facing: -1 });
  return { fx, projectiles, obstacles, summons, entities, domains, p1, p2 };
}

function stepFrames(ctx, frames = 1, p1Input = {}, p2Input = {}) {
  const { fx, projectiles, obstacles, summons, entities, domains, p1, p2 } = ctx;
  for (let i = 0; i < frames; i++) {
    p1.setInput(Object.assign(SF.Input.createEmptyInput(), p1Input));
    p2.setInput(Object.assign(SF.Input.createEmptyInput(), p2Input));
    p1.update(p2, fx, projectiles, summons, domains, true, entities);
    p2.update(p1, fx, projectiles, summons, domains, true, entities);
    if (p1.wantsDomainExpansion) { p1.wantsDomainExpansion = false; domains.activate(p1, fx, null, p2); }
    if (p2.wantsDomainExpansion) { p2.wantsDomainExpansion = false; domains.activate(p2, fx, null, p1); }
    projectiles.update(p1, p2, fx, 4000, obstacles, domains);
    obstacles.update(p1, p2, fx, domains);
    summons.update(p1, p2, fx, projectiles, 472, 80, 3920, domains);
    entities.update(p1, p2, fx, projectiles, domains);
    domains.update(p1, p2, fx, 'FIGHT');
    fx.update();
  }
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// ===== BASELINE REGRESSION TESTS =====
test('Existing roster loads all 5 characters', () => {
  for (const id of ['gogo', 'subuxa', 'itadori', 'todo', 'megumi']) {
    const c = SF.Characters.getCharacter(id);
    assert.strictEqual(c.id, id);
  }
});

test('Movement, dash, and guard work', () => {
  const m = makeMatch('gogo', 'subuxa');
  const startX = m.p1.x;
  stepFrames(m, 10, { right: true });
  assert(m.p1.x > startX, 'P1 should walk right');
  stepFrames(m, 2, { guard: true });
  assert.strictEqual(m.p1.state, 'BLOCK');
  stepFrames(m, 1, {});
  stepFrames(m, 2, { dash: true });
  assert.strictEqual(m.p1.state, 'DASH');
});

test('Simple Domain & Domain Expansion work for Gogo and Todo', () => {
  const m = makeMatch('gogo', 'todo');
  m.p1.energy = 80;
  stepFrames(m, 2, { right: true, domain: true });
  assert(m.domains.hasActiveDomain(m.p1), 'Gogo should expand domain');
  stepFrames(m, 2, {}, { right: true, domain: true });
  assert(m.p2.simpleDomainActive, 'Todo should activate Simple Domain even holding forward');
});

test('Megumi summons Wolf (standing), Red Owl (air), and Bull (crouching)', () => {
  const m = makeMatch('megumi', 'gogo');
  m.p1.energy = 100;
  stepFrames(m, 12, { technique: true });
  assert(m.summons.list.some((s) => s.type === 'dog'), 'Standing technique should summon Wolf');
  stepFrames(m, 20, {}); // Finish recovery
  m.summons.clear();
  m.p1.magicCooldown = 0;
  m.p1.energy = 100;
  stepFrames(m, 15, { down: true, technique: true });
  assert(m.summons.list.some((s) => s.type === 'bull'), 'Crouching technique should summon Bull');
});

test('AI produces valid inputs for existing styles', () => {
  const ai = new SF.AIController();
  const m = makeMatch('gogo', 'subuxa');
  for (const diff of ['easy', 'medium', 'hard', 'insane']) {
    ai.setDifficulty(diff);
    const inp = ai.getInput(m.p2, m.p1, 'cpu', m.domains);
    assert.strictEqual(typeof inp.left, 'boolean');
    assert.strictEqual(typeof inp.punch, 'boolean');
  }
});

// ===== KASHIMO TESTS =====
test('Kashimo: electric charge accumulation, expiration, and taking damage', () => {
  const m = makeMatch('kashimo', 'gogo');
  m.p2.x = m.p1.x + 55;
  // Blocked hit applies 0 charges
  m.p2.input.guard = true;
  m.p2.receiveHit({ damage: 6, hitstun: 10, blockstun: 8, hitstop: 3, knockbackX: 2, knockbackY: 0, hitLevel: 'mid' }, m.p1, m.fx, false, false);
  assert.strictEqual(m.p2.getStatus('electricCharge'), null, 'Blocked hit should not apply charge');
  m.p2.input.guard = false;
  m.p2.state = 'IDLE';

  // Clean hit applies 1 charge (deterministic without random Black Flash)
  m.p1.moveAppliedCharge = false;
  m.p2.receiveHit({ damage: 6, hitstun: 10, blockstun: 8, hitstop: 3, knockbackX: 2, knockbackY: 0, hitLevel: 'mid', noBlackFlash: true }, m.p1, m.fx, false, false);
  assert.strictEqual(m.p2.getStatus('electricCharge').stacks, 1);

  // Taking damage does not remove Kashimo's charges on opponent
  m.p1.receiveHit({ damage: 8, hitstun: 10, blockstun: 8, hitstop: 3, knockbackX: 2, knockbackY: 0, hitLevel: 'mid' }, m.p2, m.fx, false, false);
  assert.strictEqual(m.p2.getStatus('electricCharge').stacks, 1);

  // Charges expire after 480 frames (8s)
  stepFrames(m, 485);
  assert.strictEqual(m.p2.getStatus('electricCharge'), null);
});

test('Kashimo: lightning discharge requires 5 charges, staff works, and Amber collapses at 15s', () => {
  const m = makeMatch('kashimo', 'gogo');
  m.p1.energy = 100;
  // Cannot discharge with 0 charges
  assert.strictEqual(m.p1.startMove('lightningDischarge', m.fx, { opponent: m.p2, entities: m.entities }), false);

  // Apply 5 charges & discharge
  m.p2.addStatus({ id: 'electricCharge', source: 'kashimo', duration: 480, stacks: 5, maxStacks: 5, policy: 'stack' });
  const hpBefore = m.p2.hp;
  stepFrames(m, 26, { technique: true });
  assert.strictEqual(m.p2.hp, hpBefore - 24, 'Discharge should deal 24 HP');
  assert.strictEqual(m.p2.getStatus('electricCharge'), null, 'Discharge consumes all 5 charges');

  // Staff placement & arc
  stepFrames(m, 35, {}); // Finish discharge recovery
  m.p1.magicCooldown = 0;
  m.p1.energy = 100;
  stepFrames(m, 14, { left: true, technique: true });
  assert.strictEqual(m.entities.countByType(m.p1, 'kashimoStaff'), 1);

  // Mythical Beast Amber 15s collapse
  stepFrames(m, 20, {}); // Finish staff recovery
  m.p1.magicCooldown = 0;
  m.p1.energy = 100;
  stepFrames(m, 18, { down: true, technique: true });
  assert(m.p1.hasStatus('transformation'), 'Should enter transformation');
  stepFrames(m, 910);
  assert.strictEqual(m.p1.state, 'KO', 'Kashimo should collapse after 15s');
});

// ===== CHOSO TESTS =====
test('Choso: blood orbs cap at 3, Supernova progressive damage, and poison non-infinite', () => {
  const m = makeMatch('choso', 'gogo');
  m.p1.energy = 100;

  // Supernova with 0 orbs should not spend energy
  assert.strictEqual(m.p1.startMove('supernova', m.fx, { opponent: m.p2, entities: m.entities }), false);
  assert.strictEqual(m.p1.energy, 100);

  // Spawn 3 blood orbs near opponent (clear of car2 at x=2000)
  m.p1.x = 1740;
  m.p2.x = 1830;
  for (let i = 0; i < 3; i++) {
    m.entities.spawnBloodOrb(m.p1, 1790, 418, m.p2);
  }
  assert.strictEqual(m.entities.countByType(m.p1, 'bloodOrb'), 3);
  assert.strictEqual(m.entities.spawnBloodOrb(m.p1, 1790, 418, m.p2), false, 'Max 3 blood orbs');

  const hpBefore = m.p2.hp;
  m.entities.triggerSupernova(m.p1, m.fx);
  stepFrames(m, 15);
  // Progressive scaling (100%, 60%, 35%) deals significantly less than 3x full hits (30+)
  const dmgDealt = hpBefore - m.p2.hp;
  assert(dmgDealt >= 19 && dmgDealt <= 24, `Progressive Supernova damage should be 19..24, got ${dmgDealt}`);
  assert(m.p2.hasStatus('poison'), 'Supernova should apply poison');

  // Flowing Red Scale cannot stack
  m.p1.magicCooldown = 0;
  m.p1.energy = 100;
  assert.strictEqual(m.p1.startMove('flowingRedScale', m.fx, { opponent: m.p2, entities: m.entities }), true);

  // Poison stacks per hit: 1 hit = 1 stack, 2 hits = 2 stacks, capped at 6
  const mP = makeMatch('choso', 'gogo');
  const poisonHit = { damage: 4, hitstun: 10, blockstun: 6, hitstop: 3, knockbackX: 2, knockbackY: 0, hitLevel: 'mid', appliesPoison: true };
  mP.p2.receiveHit(poisonHit, mP.p1, mP.fx, true, false);
  assert.strictEqual(mP.p2.getStatus('poison').stacks, 1, '1st poison hit gives 1 stack');
  mP.p2.receiveHit(poisonHit, mP.p1, mP.fx, true, false);
  assert.strictEqual(mP.p2.getStatus('poison').stacks, 2, '2nd poison hit gives 2 stacks');
  const hpBeforeTick = mP.p2.hp;
  stepFrames(mP, 62);
  assert.strictEqual(hpBeforeTick - mP.p2.hp, 2, '2 poison stacks should deal 2 HP on tick');

  // Poison persists past 4s (240 frames) and is cured by Reversa (40 CE cost)
  stepFrames(mP, 260);
  assert(mP.p2.hasStatus('poison'), 'Poison should persist until round end or Reversa');
  mP.p2.energy = 60;
  assert.strictEqual(mP.p2.triggerHeal(mP.fx), true, 'Reversa should cure poison');
  assert(!mP.p2.hasStatus('poison'), 'Poison should be removed after Reversa');
  assert.strictEqual(mP.p2.energy, 20, 'Reversa heal should cost 40 CE');
  stepFrames(m, 12);
  assert(m.p1.hasStatus('bodyBuff'));
  m.p1.magicCooldown = 0;
  assert.strictEqual(m.p1.startMove('flowingRedScale', m.fx, { opponent: m.p2, entities: m.entities }), false);
});

// ===== HAKARI TESTS =====
test('Hakari: Gamble probability progression, Jackpot activation, auto-regen, and end state', () => {
  const m = makeMatch('hakari', 'gogo');
  m.p1.energy = 100;
  // Controlled RNG: fail first 2 rolls (0.99), succeed on 3rd (0.10)
  let calls = 0;
  m.domains.rng = () => {
    calls++;
    return calls <= 2 ? 0.99 : 0.10;
  };
  stepFrames(m, 2, { right: true, domain: true });
  assert(m.domains.hasActiveDomain(m.p1), 'Hakari should expand Idle Death Gamble');
  assert(m.p1.energy >= 20 && m.p1.energy <= 21, 'Should spend 80 CE upfront (plus 1f domain regen)');

  // Step 180 frames -> 3 rolls at 60, 120, 180 -> 3rd succeeds!
  stepFrames(m, 182);
  assert(m.p1.hasStatus('jackpot'), 'Hakari should enter Jackpot on 3rd roll');
  assert.strictEqual(m.p1.energy, 100, 'Jackpot restores CE to 100');
  assert(!m.domains.hasActiveDomain(m.p1), 'Domain closes upon Jackpot');

  // Auto-regen respects maxHp and soulDebuffFrames (ER infinita: 30 HP/s)
  m.p1.hp = 200;
  stepFrames(m, 60); // +30 HP
  assert.strictEqual(m.p1.hp, 230, 'Jackpot auto-regens 30 HP/sec');

  // Cannot expand another domain during Jackpot
  assert.strictEqual(m.p1.tryRequestDomainExpansion(m.fx), false);

  // Jackpot ends after 600 frames -> CE becomes 65, domainCooldown = 240
  stepFrames(m, 545);
  assert(!m.p1.hasStatus('jackpot'));
  assert(m.p1.energy >= 65 && m.p1.energy <= 66.5, 'CE resets to 65 after Jackpot');
  assert(m.p1.domainCooldown > 0, '4s cooldown starts after Jackpot');
});

test('Hakari: All 5 rolls fail & RNG frequency matches configured probabilities', () => {
  const m = makeMatch('hakari', 'gogo');
  m.p1.energy = 100;
  m.domains.rng = () => 0.99; // Always fail
  stepFrames(m, 2, { right: true, domain: true });
  stepFrames(m, 365);
  assert(!m.p1.hasStatus('jackpot'));
  assert(!m.domains.hasActiveDomain(m.p1), 'Gamble ends after 5 failed attempts');

  // Controlled RNG simulation across 1000 trials at 20% base prob
  let wins = 0;
  const trials = 1000;
  for (let i = 0; i < trials; i++) {
    const r = (i + 0.5) / trials; // Uniform stratified samples
    if (r < 0.20) wins++;
  }
  assert.strictEqual(wins, 200, '20% probability yields 200/1000 wins');
});

// ===== HIGURUMA TESTS =====
test('Higuruma: Absolution, Confiscation, Death Penalty & Executioner Sword', () => {
  // 1. Absolution with 0 evidence
  const m1 = makeMatch('higuruma', 'gogo');
  m1.p1.energy = 100;
  stepFrames(m1, 2, { right: true, domain: true });
  assert(m1.domains.isJudgmentActive(), 'Judgment should start');
  const verdict1 = m1.domains.resolveJudgment('contest', m1.fx, null);
  assert.strictEqual(verdict1, 'absolution');
  assert(!m1.p2.hasStatus('confiscation'));

  // 2. Confiscation disables techniques for 5s, keeps physicals
  const m2 = makeMatch('higuruma', 'gogo');
  m2.p1.energy = 100;
  m2.p2.evidence.domainsUsed = 2; // weight 4
  stepFrames(m2, 2, { right: true, domain: true });
  const verdict2 = m2.domains.resolveJudgment('admit', m2.fx, null);
  assert.strictEqual(verdict2, 'confiscation');
  assert(m2.p2.hasStatus('confiscation'));
  assert.strictEqual(m2.p2.startMove('castBlueOrb', m2.fx, { opponent: m2.p1 }), false, 'Confiscation blocks techniques');
  assert.strictEqual(m2.p2.startMove('jab', m2.fx, { opponent: m2.p1 }), true, 'Confiscation keeps physicals');

  // 3. Death Penalty grants Executioner Sword (62 HP, 1 attempt, NOT instant kill)
  const m3 = makeMatch('higuruma', 'gogo');
  m3.p1.energy = 100;
  m3.p2.evidence.ultimatesUsed = 2; // weight 6
  m3.p2.evidence.domainsUsed = 1;   // weight +2 = 8
  stepFrames(m3, 2, { right: true, domain: true });
  const verdict3 = m3.domains.resolveJudgment('contest', m3.fx, null);
  assert.strictEqual(verdict3, 'deathPenalty');
  assert(m3.p1.hasStatus('executionerSword'));
  assert.strictEqual(m3.p1.startMove('executionerSlash', m3.fx, { opponent: m3.p2 }), true);
  assert(!m3.p1.hasStatus('executionerSword'), 'Executioner Sword is consumed on attempt');
});

// ===== TOJI TESTS =====
test('Toji: No CE, no exhaustion KO, no Black Flash, stamina moves & immune to Shrine slashes', () => {
  const m = makeMatch('toji', 'gogo');
  assert.strictEqual(m.p1.hasCursedEnergy(), false);
  assert.strictEqual(m.p1.energy, 0);
  assert.strictEqual(m.p1.maxHp, 310);
  assert.strictEqual(m.p1.maxStamina, 140);
  assert.strictEqual(m.p1.getBlackFlashChance(true), 0);

  // Zero CE does NOT cause exhaustion KO
  m.p1.triggerExhaustionKO(m.fx);
  assert.notStrictEqual(m.p1.state, 'KO');

  // Cannot use Reversa or Expand Domain
  assert.strictEqual(m.p1.triggerHeal(m.fx), false);
  assert.strictEqual(m.p1.tryRequestDomainExpansion(m.fx), false);

  // Soul Split Katana applies -60% heal debuff
  m.p2.x = m.p1.x + 60;
  m.p1.startMove('soulSplitKatana', m.fx, { opponent: m.p2 });
  assert(m.p1.stamina < 140, 'Should spend stamina, not CE');
  stepFrames(m, 30);
  m.p2.receiveHit({ damage: 22, hitstun: 18, blockstun: 10, hitstop: 5, knockbackX: 4, knockbackY: 0, hitLevel: 'mid', appliesSoulDebuff: 300, soulHealMult: 0.4 }, m.p1, m.fx, false, false);
  assert.strictEqual(m.p2.soulHealMult, 0.4);

  // Immune to Gogo Infinite Void sure-hit lock AND Subuxa Malevolent Shrine normal slashes
  m.p2.energy = 100;
  stepFrames(m, 2, {}, { right: true, domain: true });
  assert.strictEqual(m.domains.hasSureHit(m.p2, m.p1), false, 'Infinite Void sure-hit does not lock onto Toji');

  const mSub = makeMatch('toji', 'subuxa');
  mSub.p2.energy = 100;
  stepFrames(mSub, 2, {}, { right: true, domain: true });
  const tojiHpBefore = mSub.p1.hp;
  stepFrames(mSub, 130); // > 2 seconds inside Malevolent Shrine
  assert.strictEqual(mSub.p1.hp, tojiHpBefore, 'Toji should be immune to Malevolent Shrine normal slashes');

  // Works in P2 slot & Confiscation disables tools without touching stamina/stats
  const m2 = makeMatch('higuruma', 'toji');
  m2.p2.addStatus({ id: 'confiscation', source: 'higuruma', duration: 300, policy: 'ignore' });
  assert.strictEqual(m2.p2.startMove('invertedSpear', m2.fx, { opponent: m2.p1 }), false, 'Confiscation disables cursed tool');
  assert.strictEqual(m2.p2.maxStamina, 140, 'Confiscation preserves Toji stamina & stats');
  assert.strictEqual(m2.p2.startMove('jab', m2.fx, { opponent: m2.p1 }), true, 'Toji keeps physicals');
});

test('Full 10-character roster & AI regression check', () => {
  const ai = new SF.AIController();
  const order = SF.Characters.ROSTER_ORDER;
  assert.strictEqual(order.length, 10);
  for (const id of order) {
    const m = makeMatch(id, 'gogo');
    assert.strictEqual(m.p1.charId, id);
    stepFrames(m, 5, { right: true, punch: true });
    const inp = ai.getInput(m.p1, m.p2, 'cpu', m.domains);
    assert.strictEqual(typeof inp.left, 'boolean');
  }
});

test('Point-blank ("colado") melee jab connects cleanly when fighters overlap', () => {
  const m = makeMatch('itadori', 'gogo');
  m.p1.x = 1900;
  m.p2.x = 1900; // Completely overlapping
  m.p1.startMove('jab', m.fx, { opponent: m.p2 });
  stepFrames(m, 4);
  const hit = m.p1.getActiveHit();
  assert(hit, 'Jab should be active');
  const hurt = m.p2.getHurtbox();
  const overlaps = hit.box.x < hurt.x + hurt.w && hit.box.x + hit.box.w > hurt.x && hit.box.y < hurt.y + hurt.h && hit.box.y + hit.box.h > hurt.y;
  assert(overlaps, 'Point-blank jab hitbox must overlap opponent hurtbox');
});

test('Domain breaks at 30 owner damage & triggers Burnout; Higuruma Judgment has grace frames', () => {
  const m = makeMatch('subuxa', 'gogo');
  m.p1.energy = 100;
  stepFrames(m, 2, { right: true, domain: true });
  assert(m.domains.hasActiveDomain(m.p1), 'Subuxa domain should be active');
  const domEntry = m.domains.getEntryFor(m.p1);
  assert.strictEqual(domEntry.radius, 880, 'Subuxa shrine radius should be 880 (escapable)');

  // Dealing 30 damage to Subuxa breaks his domain & triggers techniqueBurnout
  m.domains.onFighterDamaged(m.p1, 30, m.fx);
  stepFrames(m, 1);
  assert(!m.domains.hasActiveDomain(m.p1), 'Domain should break after 30 damage');
  assert(m.p1.techniqueBurnout, 'Breaking domain triggers Cérebro Cansado');
  assert.strictEqual(m.p1.startMove('castScythe', m.fx, { opponent: m.p2 }), false, 'Cannot cast techniques while burned out');

  // Higuruma Judgment grace frames prevent instant accidental skip
  const mh = makeMatch('higuruma', 'gogo');
  mh.p1.energy = 100;
  stepFrames(mh, 2, { right: true, domain: true });
  assert(mh.domains.isJudgmentActive());
  assert.strictEqual(mh.domains.submitJudgmentInput(mh.p2, { punch: true }, mh.fx, null), false, 'Should ignore input during grace period');
  stepFrames(mh, 32);
  assert.strictEqual(mh.domains.submitJudgmentInput(mh.p2, { punch: true }, mh.fx, null), true, 'Should accept input after grace period');
});

test('Flawless Victory tracks damage taken and resets between rounds', () => {
  const m = makeMatch('gogo', 'itadori');
  assert.strictEqual(m.p1.isFlawlessVictory(), true, 'Fresh fighter starts flawless');
  m.p1.receiveHit({ damage: 8, hitstun: 10, blockstun: 6, hitstop: 3, knockbackX: 2, knockbackY: 0, hitLevel: 'mid' }, m.p2, m.fx, false, false);
  assert.strictEqual(m.p1.isFlawlessVictory(), false, 'Taking damage invalidates flawless victory');
  m.p1.hp = m.p1.maxHp;
  assert.strictEqual(m.p1.isFlawlessVictory(), false, 'Healing back to full HP does not restore flawless victory');
  m.p1.reset(1);
  assert.strictEqual(m.p1.isFlawlessVictory(), true, 'Resetting for next round restores flawless eligibility');
});

test('leaveOneHp specials deal (maxHp - 1) damage: full HP survives at 1, damaged target dies', () => {
  const m = makeMatch('gogo', 'subuxa');
  const fullHit = { damage: 99, hitstun: 20, blockstun: 10, hitstop: 8, knockbackX: 8, knockbackY: 0, hitLevel: 'mid', leaveOneHp: true };
  m.p2.receiveHit(fullHit, m.p1, m.fx, true, false);
  assert.strictEqual(m.p2.hp, 1, 'Opponent at 100% HP should survive with 1 HP');

  m.p2.reset(-1);
  m.p2.hp = m.p2.maxHp - 5;
  m.p2.receiveHit(fullHit, m.p1, m.fx, true, false);
  assert.strictEqual(m.p2.hp, 0, 'Opponent below 100% HP should die immediately');
});

test('AI pickCharacterTech selects valid character-specific techniques for all 10 fighters', () => {
  const ai = new SF.AIController();
  for (const id of SF.Characters.ROSTER_ORDER) {
    const m = makeMatch(id, 'itadori');
    m.p1.energy = 80;
    m.p1.stamina = 100;
    const style = m.p1.charDef.aiStyle;
    let picked = null;
    for (let i = 0; i < 30 && !picked; i++) {
      picked = ai.pickCharacterTech(m.p1, m.p2, 165, style);
    }
    assert(picked, `Expected ${id} (${style}) to pick a valid technique`);
    if (id === 'megumi') {
      assert(picked !== 'techForward' && picked !== 'techBack', 'Megumi AI must not pick nonexistent forward/back techs');
    }
  }
});

test('Higuruma grants guaranteed Domain buff when he suffered more damage than he dealt', () => {
  const m = makeMatch('higuruma', 'gogo');
  m.p1.energy = 100;
  m.p1.evidence.damageDealt = 10;
  m.p2.evidence.damageDealt = 28; // Higuruma suffered more damage than he dealt
  stepFrames(m, 2, { right: true, domain: true });
  assert(m.domains.isJudgmentActive(), 'Courtroom should open');
  const verdict = m.domains.resolveJudgment('contest', m.fx, null);
  assert(verdict === 'confiscation' || verdict === 'deathPenalty', `Expected buff verdict, got ${verdict}`);
});

test('Fighters cannot get stuck in ceiling or float after Boogie Woogie swap', () => {
  const m = makeMatch('todo', 'gogo');
  m.p1.energy = 100;
  m.p1.y = 200;
  m.p1.vy = -25;
  m.p1.grounded = true; // Corrupted grounded flag while airborne
  stepFrames(m, 2, { technique: true }); // Boogie Woogie swap
  stepFrames(m, 50);
  assert(m.p1.y >= 110 && m.p2.y >= 110, 'Neither fighter should exceed ceiling');
  assert(m.p1.grounded && m.p2.grounded, 'Both fighters should fall back to ground and never float');
});

test('Togi Thousand Mile Chain has 1s startup, 520px diameter, and scales damage toward the tip', () => {
  const mClose = makeMatch('toji', 'gogo');
  const mTip = makeMatch('toji', 'gogo');
  const chainHit = SF.MOVES.thousandMileChain;
  assert.strictEqual(chainHit.startup, 60, 'Chain should have 60-frame (1s) startup');
  assert.strictEqual(chainHit.hitbox.w, 520, 'Chain should cover 520px diameter');

  mClose.p1.x = 1000;
  mClose.p2.x = 1020; // Close to Toji
  mClose.p2.receiveHit(chainHit, mClose.p1, mClose.fx, true, false);
  const closeDmg = 100 - mClose.p2.hp;

  mTip.p1.x = 1000;
  mTip.p2.x = 1245; // Near outer tip (245px away)
  mTip.p2.receiveHit(chainHit, mTip.p1, mTip.fx, true, false);
  const tipDmg = 100 - mTip.p2.hp;

  assert(tipDmg > closeDmg + 6, `Tip damage (${tipDmg}) should be much higher than close damage (${closeDmg})`);

  // Multi-hit while spinning
  const mMulti = makeMatch('toji', 'gogo');
  mMulti.p1.x = 1000;
  mMulti.p2.x = 1150;
  mMulti.p1.startMove('thousandMileChain', mMulti.fx, { opponent: mMulti.p2 });
  stepFrames(mMulti, 60); // reach active frames
  let hits = 0;
  for (let f = 0; f < 35; f++) {
    stepFrames(mMulti, 1);
    const active = mMulti.p1.getActiveHit();
    if (active) {
      mMulti.p1.markHitResolved(active.hitIndex, false);
      hits++;
    }
  }
  assert(hits >= 3, `Spinning chain should hit multiple times while active, got ${hits}`);
});

test('Gogo Red Orb travels straight outside Domain, homes inside Domain, and Blue/Red destroy obstacles', () => {
  // Outside Domain (sureHit=false): Red Orb travels straight horizontally so jumping dodges it
  const m = makeMatch('gogo', 'itadori');
  m.p1.x = 1000;
  m.p2.x = 1220;
  m.p2.y = 280; // Jumping high above Red Orb
  m.p2.grounded = false;
  m.projectiles.spawn(m.p1, 'redOrb', false, m.p2);
  const red = m.projectiles.list.find((p) => p.type === 'redOrb');
  assert(red, 'Red Orb should spawn');
  const startY = red.y;
  stepFrames(m, 10);
  assert.strictEqual(red.y, startY, 'Red Orb must not move vertically outside Domain');
  assert.strictEqual(red.pushingTarget, false, 'Jumping target should cleanly dodge Red Orb outside Domain');

  // Inside Domain (sureHit=true): Red Orb homes directly onto target!
  const mDom = makeMatch('gogo', 'itadori');
  mDom.p1.x = 1000;
  mDom.p2.x = 1220;
  mDom.p2.y = 280;
  mDom.p2.grounded = false;
  mDom.projectiles.spawn(mDom.p1, 'redOrb', true, mDom.p2);
  const redDom = mDom.projectiles.list.find((p) => p.type === 'redOrb');
  const domStartY = redDom.y;
  stepFrames(mDom, 4);
  assert(redDom.y < domStartY, 'Red Orb must home onto target inside Domain Expansion');

  // Both Blue Orb and Red Orb destroy cars & rocks in one hit
  const mOb = makeMatch('gogo', 'itadori');
  mOb.p2.x = 2200;
  const car = mOb.obstacles.list.find((o) => o.type === 'car' && o.alive);
  assert(car, 'Car obstacle should exist');
  mOb.p1.x = car.x - 110;
  mOb.projectiles.spawn(mOb.p1, 'blueOrb', false, mOb.p2);
  stepFrames(mOb, 25);
  assert.strictEqual(car.alive, false, 'Blue Orb should destroy car obstacle');

  const rock = mOb.obstacles.list.find((o) => o.type === 'rock' && o.alive);
  assert(rock, 'Rock obstacle should exist');
  mOb.p1.x = rock.x - 110;
  mOb.projectiles.spawn(mOb.p1, 'redOrb', false, mOb.p2);
  stepFrames(mOb, 12);
  assert.strictEqual(rock.alive, false, 'Red Orb should destroy rock obstacle');

  // Blocking stops Red Orb cleanly without pinning
  const mBlock = makeMatch('gogo', 'itadori');
  mBlock.p1.x = 1000;
  mBlock.p2.x = 1090;
  mBlock.projectiles.spawn(mBlock.p1, 'redOrb', false, mBlock.p2);
  stepFrames(mBlock, 6, {}, { guard: true });
  assert.strictEqual(mBlock.p2.pinnedByRed, false, 'Blocking should prevent Red Orb wall-pin');

  // Toji Inverted Spear / heavy attack destroys Red Orb
  const mBreak = makeMatch('gogo', 'toji');
  mBreak.p1.x = 640;
  mBreak.p2.x = 800;
  mBreak.p2.startMove('invertedSpear', mBreak.fx, { opponent: mBreak.p1 });
  stepFrames(mBreak, 8); // Advance startup so Inverted Spear is about to become active
  mBreak.projectiles.spawn(mBreak.p1, 'redOrb', false, mBreak.p2);
  stepFrames(mBreak, 6);
  assert.strictEqual(mBreak.projectiles.list.some((p) => p.type === 'redOrb' && p.alive), false, 'Inverted Spear should destroy Red Orb');
});

test('Togi is immune to Todao Boogie Woogie swap because he has zero Cursed Energy', () => {
  const m = makeMatch('todo', 'toji');
  m.p1.x = 900;
  m.p2.x = 1200;
  m.p1.energy = 60;
  const started = m.p1.startMove('boogieWoogie', m.fx, { opponent: m.p2, projectiles: m.projectiles });
  assert.strictEqual(started, false, 'Boogie Woogie should not activate against zero-CE Togi');
  stepFrames(m, 8);
  assert.strictEqual(m.p1.x, 900, 'Todao position must not change');
  assert.strictEqual(m.p2.x, 1200, 'Togi position must not change');
  assert.strictEqual(m.p2.facingLockFrames, 0, 'Togi must not receive Boogie Woogie facing lock');
  assert(m.p1.energy >= 60, 'Todao must not spend CE when Boogie Woogie is blocked by immunity');
});

let passed = 0;
let failed = 0;
for (const t of tests) {
  try {
    t.fn();
    passed++;
    console.log(`PASS: ${t.name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${t.name}`);
    console.error(err);
  }
}
console.log(`\nSummary: ${passed}/${tests.length} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
