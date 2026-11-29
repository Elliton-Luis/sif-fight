window.StickFight = window.StickFight || {};

(function (SF) {
  /**
   * Centralized fighter definitions.
   * Independent of P1/P2 slot, side, controls, or human/CPU controller.
   */
  const ROSTER = {
    gogo: {
      id: 'gogo',
      name: 'GOGO',
      title: 'Controle Espacial',
      color: '#e2f1ff',
      accent: '#38bdf8',
      altColor: '#dbeafe',
      altAccent: '#818cf8',
      passiveName: 'Ilimitado',
      passiveDesc: 'Controle espacial por atração (Azul) e repulsão (Vermelho).',
      stats: {
        walkFwd: 5.4,
        walkBack: 4.2,
        meleeMult: 1.0,
        staminaRegen: 0.45,
      },
      capabilities: {
        reversa: true,
        simpleDomain: true,
        expandDomain: true,
        ultimate: true,
      },
      domain: {
        type: 'infiniteVoid',
        name: 'VAZIO INFINITO',
        integrity: 15,
        incomplete: false,
        slowFactor: 0.75, // -25% opponent movement speed when unprotected
      },
      blackFlash: {
        base: 0.08,
        growth: 0.00028,
        hitBonus: 0.04,
        max: 0.65,
      },
      techniques: {
        neutral: 'castBlueOrb',
        reversa: 'castRedOrb',
        down: 'castHollowPurple',
      },
      aiStyle: 'zoning',
      commandSummary: [
        'Téc: Bola Azul (atrai de perto)',
        'Rev+Téc: Vermelho (empurra/esmaga)',
        '↓+Téc: Vazio Roxo (Ultimato 1x)',
        'Segurar Rev: Cura (RCT)',
        'Dom / →+Dom: Dom. Simples / Vazio Infinito',
      ],
    },

    subuxa: {
      id: 'subuxa',
      name: 'SUBUXA',
      title: 'Pressão Ofensiva',
      color: '#ffe4e8',
      accent: '#fb7185',
      altColor: '#fef3c7',
      altAccent: '#f97316',
      passiveName: 'Rei das Maldições',
      passiveDesc: 'Pressão constante com cortes rápidos e punição de fogo.',
      stats: {
        walkFwd: 5.4,
        walkBack: 4.2,
        meleeMult: 1.0,
        staminaRegen: 0.45,
      },
      capabilities: {
        reversa: true,
        simpleDomain: true,
        expandDomain: true,
        ultimate: true,
      },
      domain: {
        type: 'malevolentShrine',
        name: 'SANTUÁRIO MALEVOLENTE',
        integrity: 15,
        incomplete: false,
        dotPerSec: 2, // 2 HP/s environmental slashes when unprotected
      },
      blackFlash: {
        base: 0.08,
        growth: 0.00028,
        hitBonus: 0.04,
        max: 0.65,
      },
      techniques: {
        neutral: 'castScythe',
        forward: 'castFireArrow',
        down: 'castWorldSlash',
      },
      aiStyle: 'rushdown',
      commandSummary: [
        'Téc: Corte Foice (preto/branco)',
        '→+Téc: Flecha de Fogo (carga lenta)',
        '↓+Téc: Corte do Mundo (Ultimato 1x)',
        'Segurar Rev: Cura (RCT)',
        'Dom / →+Dom: Dom. Simples / Santuário',
      ],
    },

    itadori: {
      id: 'itadori',
      name: 'ITADORI',
      title: 'Combate Físico & Alma',
      color: '#ffedd5',
      accent: '#fb923c',
      altColor: '#fce7f3',
      altAccent: '#f472b6',
      passiveName: 'Abençoado pelos Raios',
      passiveDesc: 'Black Flash 12%→75% (+25% foco) e corpo-a-corpo superior.',
      stats: {
        walkFwd: 5.9,
        walkBack: 4.6,
        meleeMult: 1.08,
        staminaRegen: 0.52,
      },
      capabilities: {
        reversa: true,
        simpleDomain: true,
        expandDomain: true,
        ultimate: false,
      },
      domain: {
        type: 'soulSanctuary',
        name: 'SANTUÁRIO DA ALMA',
        integrity: 15,
        incomplete: false,
        soulBonusDmg: 2,
      },
      blackFlash: {
        base: 0.12,
        growth: 0.00035, // +25% faster concentration growth
        hitBonus: 0.05,
        max: 0.75,
      },
      techniques: {
        neutral: 'divergentFist',
        forward: 'soulStrike',
      },
      aiStyle: 'brawler',
      commandSummary: [
        'Téc: Punho Divergente (2º impacto atrasado)',
        '→+Téc: Golpe na Alma (-50% cura por 4s)',
        'Segurar Rev: Cura (RCT)',
        'Dom / →+Dom: Dom. Simples / Santuário da Alma',
        'Sem Ultimato (foco em Black Flash & combos)',
      ],
    },

    todo: {
      id: 'todo',
      name: 'TODO',
      title: 'Manipulação Espacial',
      color: '#e0e7ff',
      accent: '#a78bfa',
      altColor: '#dcfce7',
      altAccent: '#34d399',
      passiveName: 'QI 530.000',
      passiveDesc: 'Alta mobilidade, troca tática Boogie Woogie e fintas.',
      stats: {
        walkFwd: 5.8,
        walkBack: 4.6,
        meleeMult: 1.06,
        staminaRegen: 0.62,
      },
      capabilities: {
        reversa: false,
        simpleDomain: true,
        expandDomain: false,
        ultimate: false,
      },
      domain: null,
      blackFlash: {
        base: 0.08,
        growth: 0.00028,
        hitBonus: 0.04,
        max: 0.65,
      },
      techniques: {
        neutral: 'boogieWoogie',
        forward: 'cursedStone',
        back: 'fakeClap',
        down: 'swapStone',
      },
      aiStyle: 'trickster',
      commandSummary: [
        'Téc: Boogie Woogie (troca com inimigo)',
        '→+Téc: Pedra Imbuída (alvo de troca)',
        '↓+Téc: Troca com Pedra ativa',
        '←+Téc: Palma Falsa (finta sem custo)',
        'Dom: Domínio Simples | Sem Rev / Expansão',
      ],
    },

    megumi: {
      id: 'megumi',
      name: 'MEGUMI',
      title: 'Dez Sombras',
      color: '#d1fae5',
      accent: '#10b981',
      altColor: '#e0f2fe',
      altAccent: '#06b6d4',
      passiveName: 'Técnica das Dez Sombras',
      passiveDesc: 'Controle territorial coordenado com invocações independentes.',
      stats: {
        walkFwd: 5.3,
        walkBack: 4.3,
        meleeMult: 0.96,
        staminaRegen: 0.48,
      },
      capabilities: {
        reversa: false,
        simpleDomain: false,
        expandDomain: true,
        ultimate: false,
      },
      domain: {
        type: 'chimeraShadow',
        name: 'JARDIM DAS SOMBRAS QUIMÉRICAS',
        integrity: 10, // Lower integrity (incomplete domain)
        incomplete: true,
        summonCostMult: 0.7,
        maxSummons: 4,
      },
      blackFlash: {
        base: 0.08,
        growth: 0.00028,
        hitBonus: 0.04,
        max: 0.65,
      },
      techniques: {
        neutral: 'summonRandom',
        forward: 'summonNue',
        down: 'summonBull',
        back: 'summonDog',
      },
      aiStyle: 'summoner',
      commandSummary: [
        'Téc: Shikigami Aleatório (Lobo / Coruja / Touro)',
        '←+Téc: Lobo (pula por cima do Megumi e ataca)',
        '→+Téc: Coruja Vermelha (voa e solta raio no alvo)',
        '↓+Téc: Touro (HITKILL em quem tocar — desvie!)',
        '→+Dom: Expansão Incompleta | Sem Rev / Dom. Simples',
      ],
    },
  };

  const ROSTER_ORDER = ['gogo', 'subuxa', 'itadori', 'todo', 'megumi'];

  function getCharacter(id) {
    return ROSTER[id] || ROSTER.gogo;
  }

  SF.Characters = {
    ROSTER,
    ROSTER_ORDER,
    getCharacter,
  };
})(window.StickFight);
