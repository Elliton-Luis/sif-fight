window.StickFight = window.StickFight || {};

(function (SF) {
  /**
   * Centralized keybindings for 2-player local play on a single keyboard.
   * Compact, conflict-free layout (9 gameplay keys per player).
   */
  const BINDINGS = {
    p1: {
      left: ['KeyA'],
      right: ['KeyD'],
      up: ['KeyW'],
      down: ['KeyS'],
      punch: ['KeyF'],
      kick: ['KeyG'],
      special: ['KeyH'],
      technique: ['KeyR'],
      reversa: ['KeyX'],
      domain: ['KeyC'],
      reserve: ['KeyQ'],
      dash: ['ShiftLeft'],
      guard: ['Space'],
      bodyReinforce: ['KeyE'],
    },
    p2: {
      left: ['ArrowLeft'],
      right: ['ArrowRight'],
      up: ['ArrowUp'],
      down: ['ArrowDown'],
      punch: ['Numpad1'],
      kick: ['Numpad2'],
      special: ['Numpad3'],
      technique: ['Numpad4'],
      reversa: ['Numpad5'],
      domain: ['Numpad6'],
      reserve: ['Numpad7'],
      dash: ['Numpad0'],
      guard: ['Numpad9', 'NumpadDecimal'],
      bodyReinforce: ['Numpad8'],
    },
  };

  function isAnyDown(keys, codes) {
    for (let i = 0; i < codes.length; i++) {
      if (keys[codes[i]]) return true;
    }
    return false;
  }

  function createEmptyInput() {
    return {
      left: false,
      right: false,
      up: false,
      down: false,
      punch: false,
      kick: false,
      special: false,
      technique: false,
      reversa: false,
      domain: false,
      reserve: false,
      dash: false,
      guard: false,
      bodyReinforce: false,
    };
  }

  function readPlayer(playerKey, keys) {
    const map = BINDINGS[playerKey];
    if (!map) return createEmptyInput();
    return {
      left: isAnyDown(keys, map.left),
      right: isAnyDown(keys, map.right),
      up: isAnyDown(keys, map.up),
      down: isAnyDown(keys, map.down),
      punch: isAnyDown(keys, map.punch),
      kick: isAnyDown(keys, map.kick),
      special: isAnyDown(keys, map.special),
      technique: isAnyDown(keys, map.technique),
      reversa: isAnyDown(keys, map.reversa),
      domain: isAnyDown(keys, map.domain),
      reserve: isAnyDown(keys, map.reserve),
      dash: isAnyDown(keys, map.dash),
      guard: isAnyDown(keys, map.guard),
      bodyReinforce: isAnyDown(keys, map.bodyReinforce),
    };
  }

  SF.Input = {
    BINDINGS,
    createEmptyInput,
    readPlayer,
  };
})(window.StickFight);
