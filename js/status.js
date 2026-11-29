window.StickFight = window.StickFight || {};

(function (SF) {
  /**
   * Centralized, reusable Status Effect system.
   * Supports refresh, stack, replace, and ignore policies,
   * respects simulation pause (e.g. Higuruma's Judgment), and cleans up on KO/reset.
   */
  class StatusManager {
    static apply(fighter, cfg) {
      if (!fighter || !fighter.statusEffects) return null;
      const list = fighter.statusEffects;
      const existing = list.find((e) => e.id === cfg.id && (!cfg.distinctBySource || e.source === cfg.source));
      const policy = cfg.policy || 'refresh';

      if (existing) {
        if (policy === 'ignore') return existing;
        if (policy === 'replace') {
          Object.assign(existing, {
            duration: cfg.duration,
            maxDuration: cfg.duration,
            stacks: cfg.stacks || 1,
            maxStacks: cfg.maxStacks || 1,
            intensity: cfg.intensity !== undefined ? cfg.intensity : existing.intensity,
            source: cfg.source || existing.source,
            owner: cfg.owner || existing.owner,
            tickTimer: 0,
          });
          return existing;
        }
        if (policy === 'stack') {
          const maxS = cfg.maxStacks || existing.maxStacks || 5;
          existing.stacks = Math.min(maxS, existing.stacks + (cfg.stacks || 1));
          existing.duration = cfg.duration;
          existing.maxDuration = cfg.duration;
          if (cfg.intensity !== undefined) existing.intensity = cfg.intensity;
          return existing;
        }
        // 'refresh'
        existing.duration = cfg.duration;
        existing.maxDuration = cfg.duration;
        if (cfg.intensity !== undefined) existing.intensity = cfg.intensity;
        return existing;
      }

      const inst = {
        id: cfg.id,
        source: cfg.source || 'generic',
        owner: cfg.owner || null,
        duration: cfg.duration,
        maxDuration: cfg.duration,
        stacks: cfg.stacks || 1,
        maxStacks: cfg.maxStacks || 1,
        intensity: cfg.intensity !== undefined ? cfg.intensity : 1,
        policy,
        tickTimer: 0,
        tickInterval: cfg.tickInterval || 60,
        label: cfg.label || cfg.id.toUpperCase(),
        color: cfg.color || '#ffffff',
        onTick: cfg.onTick || null,
        onExpire: cfg.onExpire || null,
      };
      list.push(inst);
      return inst;
    }

    static get(fighter, id) {
      if (!fighter || !fighter.statusEffects) return null;
      return fighter.statusEffects.find((e) => e.id === id) || null;
    }

    static has(fighter, id) {
      return Boolean(StatusManager.get(fighter, id));
    }

    static remove(fighter, id) {
      if (!fighter || !fighter.statusEffects) return false;
      const idx = fighter.statusEffects.findIndex((e) => e.id === id);
      if (idx === -1) return false;
      fighter.statusEffects.splice(idx, 1);
      return true;
    }

    static update(fighter, fx, allowControl) {
      if (!fighter || !fighter.statusEffects || fighter.statusEffects.length === 0) return;
      if (!allowControl || fighter.state === 'KO') return;

      for (let i = fighter.statusEffects.length - 1; i >= 0; i--) {
        const eff = fighter.statusEffects[i];
        eff.tickTimer++;
        if (eff.onTick && eff.tickInterval > 0 && eff.tickTimer >= eff.tickInterval) {
          eff.tickTimer = 0;
          eff.onTick(fighter, eff, fx);
          if (fighter.state === 'KO') break;
        }
        if (eff.duration !== Infinity) {
          eff.duration--;
          if (eff.duration <= 0) {
            fighter.statusEffects.splice(i, 1);
            if (eff.onExpire) eff.onExpire(fighter, eff, fx);
          }
        }
      }
    }
  }

  SF.StatusManager = StatusManager;
})(window.StickFight);
