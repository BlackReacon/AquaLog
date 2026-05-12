// Tutorial-Aktivitätsflag wird von switchTab benötigt, um den FAB
// während des Tutorials auszublenden. Eigenes Modul, damit Router
// und Tutorial nicht zirkular voneinander abhängen.
let tutorialActive = false;

export function isTutorialActive() {
    return tutorialActive;
}

export function setTutorialActive(v) {
    tutorialActive = v;
}
