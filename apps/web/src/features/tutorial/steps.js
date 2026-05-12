export const TUTORIAL_STEPS = [
    {
        icon: 'aquarium',
        title: 'Willkommen bei AquaLog!',
        text: 'AquaLog hilft dir, die Wasserwerte deines Aquariums im Blick zu behalten – komplett offline und ohne Account. Dieses Tutorial führt dich in ca. 2 Minuten durch alle wichtigen Funktionen.',
        tips: [
            { icon: 'lock', text: 'Alle deine Daten bleiben lokal auf deinem Gerät – sie verlassen niemals den Browser.' },
            { icon: 'phone', text: 'AquaLog funktioniert auch als App: Tippe im Browser auf „Zum Home-Bildschirm hinzufügen".' }
        ],
        target: null,
        tab: null
    },
    {
        icon: 'settings',
        title: 'Die 4 Tabs',
        text: 'AquaLog ist in vier Bereiche aufgeteilt, die du oben über die Tab-Leiste erreichst. Jeder Tab hat eine klare Aufgabe – so findest du immer schnell, was du brauchst.',
        tips: [
            { icon: 'dashboard', text: 'Übersicht: Aktuelle Werte, Bewertung, Wasserwechsel-Status' },
            { icon: 'measurement', text: 'Eintrag: Neue Messung erfassen oder bestehende bearbeiten' },
            { icon: 'history', text: 'Verlauf: Graphen über die Zeit + komplettes Protokoll' },
            { icon: 'settings', text: 'Einstellungen: Becken, Idealwerte, Datenexport' }
        ],
        target: '.tab-nav',
        tab: 'overview'
    },
    {
        icon: 'dashboard',
        title: 'Tab 1: Übersicht',
        text: 'Die Übersicht ist deine Startseite. Hier siehst du auf einen Blick den aktuellen Zustand deines Beckens – ohne scrollen, ohne suchen.',
        tips: [
            { icon: 'check', text: 'Die farbigen Kacheln zeigen sofort ob ein Wert im grünen Bereich (grün), leicht abweichend (gelb) oder kritisch (rot) ist.' },
            { icon: 'history', text: 'Die kleinen Pfeile in den Kacheln zeigen ob der Wert seit dem letzten Eintrag gestiegen, gefallen oder stabil geblieben ist.' },
            { icon: 'list', text: 'Darunter siehst du das Bewertungs-Panel mit einer detaillierten Analyse aller eingetragenen Parameter.' }
        ],
        target: '#dashboard',
        tab: 'overview'
    },
    {
        icon: 'water',
        title: 'Wasserwechsel-Tracker',
        text: 'Der Wasserwechsel-Tracker erinnert dich automatisch, wann der nächste Wechsel fällig ist. Der Fortschrittsbalken zeigt an, wie viel Zeit seit dem letzten Wechsel vergangen ist.',
        tips: [
            { icon: 'check', text: 'Grüner Balken: du bist im Plan. Gelb: bald fällig. Rot: überfällig.' },
            { icon: 'info', text: 'Klicke auf „Wasserwechsel eintragen", um einen Wechsel zu protokollieren (Datum + Prozentsatz).' },
            { icon: 'settings', text: 'Das Intervall (Standard: 7 Tage) kannst du unter Einstellungen individuell anpassen.' }
        ],
        target: '#waterChangeCard',
        tab: 'overview'
    },
    {
        icon: 'add',
        title: 'Schnelleintrag – der + Button',
        text: 'Der leuchtende Cyan-Button unten rechts ist der schnellste Weg zu einem neuen Eintrag. Er ist auf allen Tabs erreichbar und führt dich direkt zum Formular.',
        tips: [
            { icon: 'spark', text: 'Auf mobilen Geräten liegt der Button genau im Daumenbereich – kein langes Scrollen nötig.' },
            { icon: 'calendar', text: 'Das aktuelle Datum wird automatisch vorausgefüllt.' }
        ],
        target: '#fab',
        tab: 'overview'
    },
    {
        icon: 'measurement',
        title: 'Tab 2: Messung eintragen',
        text: 'Hier trägst du deine Messwerte ein. Datum ist Pflicht – alle anderen Felder sind optional. Du kannst also auch nur einzelne Parameter messen und eintragen.',
        tips: [
            { icon: 'measurement', text: 'Temperatur, pH und KH sind die drei Basis-Parameter, die immer angezeigt werden.' },
            { icon: 'add', text: 'Mit dem „Mehr Parameter"-Button öffnest du die optionalen Felder: GH, NO₂, NO₃, NH₄ und CO₂.' },
            { icon: 'warning', text: 'Gibst du einen unmöglichen Wert ein (z. B. pH 15), erscheint sofort eine rote Fehlermeldung unter dem Feld.' }
        ],
        target: '#aqForm',
        tab: 'entry'
    },
    {
        icon: 'history',
        title: 'Werte schnell übernehmen',
        text: 'Haben sich deine Werte kaum verändert? Mit diesem Button füllst du das Formular mit den Werten des letzten Eintrags vor – du änderst nur, was sich wirklich verändert hat.',
        tips: [
            { icon: 'history', text: 'Spart Zeit bei regelmäßigen Messungen – besonders wenn nur Temperatur und pH schwanken.' },
            { icon: 'calendar', text: 'Das Datum wird immer auf „heute" gesetzt, auch wenn du die anderen Werte übernimmst.' }
        ],
        target: '#prefillLast',
        tab: 'entry'
    },
    {
        icon: 'edit',
        title: 'Einträge bearbeiten & löschen',
        text: 'Du hast dich vertippt? Im Verlauf-Tab hat jeder Eintrag einen „Bearbeiten"-Button. Das Formular öffnet sich mit den alten Werten vorausgefüllt – ändere nur was nötig ist.',
        tips: [
            { icon: 'trash', text: 'Der „Löschen"-Button gibt dir 5 Sekunden Zeit zum Rückgängigmachen – eine „Undo"-Schaltfläche erscheint im Toast unten.' },
            { icon: 'info', text: 'Wasserwechsel-Einträge können nur gelöscht, nicht bearbeitet werden.' }
        ],
        target: '#logList',
        tab: 'history'
    },
    {
        icon: 'history',
        title: 'Tab 3: Verlaufsgraphen',
        text: 'Der Graph zeigt, wie sich ein Parameter über die Zeit entwickelt. Grüne Punkte liegen im Idealbereich, rote liegen außerhalb. Die gestrichelten Linien markieren den Idealbereich.',
        tips: [
            { icon: 'settings', text: 'Oben wählst du den Parameter (Temp, pH, KH …) und den Zeitraum (7 Tage bis alle Einträge).' },
            { icon: 'info', text: 'Fahre mit dem Finger oder der Maus über den Graphen – ein Tooltip zeigt den genauen Wert für dieses Datum.' },
            { icon: 'chart', text: 'Mindestens 2 Einträge mit dem gewählten Parameter sind nötig, damit der Graph erscheint.' }
        ],
        target: '.chart-wrap',
        tab: 'history'
    },
    {
        icon: 'search',
        title: 'Protokoll & Suche',
        text: 'Unter dem Graphen findest du alle Einträge in chronologischer Reihenfolge. Werte, die außerhalb des Idealbereichs liegen, haben einen roten Rahmen.',
        tips: [
            { icon: 'search', text: '„In Notizen suchen" durchsucht den Freitext aller Einträge in Echtzeit.' },
            { icon: 'warning', text: 'Der Filter „Mit Warnungen" zeigt alle Einträge, bei denen mindestens ein Wert abweicht.' },
            { icon: 'water', text: '„Nur Wasserwechsel" filtert auf reine Wasserwechsel-Einträge.' }
        ],
        target: '.log-filters',
        tab: 'history'
    },
    {
        icon: 'aquarium',
        title: 'Tab 4: Mehrere Becken',
        text: 'Du betreibst mehr als ein Aquarium? Lege beliebig viele Becken an. Jedes Becken speichert seine eigenen Einträge, Idealwerte und das Wasserwechsel-Intervall.',
        tips: [
            { icon: 'history', text: 'Im Header-Dropdown kannst du jederzeit zwischen Becken wechseln – alle Ansichten aktualisieren sich sofort.' },
            { icon: 'target', text: 'Beim Anlegen wählst du ein Profil: Süßwasser, Meerwasser oder Brackwasser – das legt die Standard-Idealwerte fest.' },
            { icon: 'edit', text: 'Becken können umbenannt, das Profil gewechselt oder das Becken komplett gelöscht werden.' }
        ],
        target: '#tankList',
        tab: 'settings'
    },
    {
        icon: 'target',
        title: 'Idealwerte anpassen',
        text: 'Jede Fischart hat andere Anforderungen. Hier kannst du die Grenzwerte für jeden Parameter individuell festlegen – das Bewertungs-Panel und die Graphen passen sich sofort an.',
        tips: [
            { icon: 'water', text: 'Süßwasser: pH 6.5–7.5 · Meerwasser: pH 8.0–8.4 · Brackwasser: pH 7.5–8.2' },
            { icon: 'edit', text: 'Ändere einen Wert → das Becken wechselt automatisch auf „Benutzerdefiniert".' },
            { icon: 'history', text: '„Auf Standard zurücksetzen" stellt das gewählte Profil wieder her.' }
        ],
        target: '#idealEditor',
        tab: 'settings'
    },
    {
        icon: 'save',
        title: 'Daten exportieren & importieren',
        text: 'Exportiere regelmäßig ein Backup deiner Daten als JSON-Datei. Damit kannst du sie auf einem anderen Gerät weiterverwenden oder als Sicherung aufbewahren.',
        tips: [
            { icon: 'folder', text: 'Die Export-Datei enthält alle Becken und alle Einträge – ein einziges Backup für alles.' },
            { icon: 'warning', text: 'Beim Import werden bestehende Daten überschrieben. Du wirst vorher gefragt.' },
            { icon: 'history', text: 'Alte Backups (aus einer früheren Version) werden automatisch erkannt und umgewandelt.' }
        ],
        target: '.data-actions',
        tab: 'settings'
    },
    {
        icon: 'spark',
        title: 'Du bist bereit!',
        text: 'Das war alles! Du kennst jetzt alle Funktionen von AquaLog. Das Tutorial startest du jederzeit neu über den Hilfe-Button oben rechts im Header.',
        tips: [
            { icon: 'leaf', text: 'Tipp: Trage mindestens einmal pro Woche deine Werte ein – so erkennst du Trends frühzeitig.' },
            { icon: 'dashboard', text: 'Je mehr Einträge du hast, desto aussagekräftiger werden die Verlaufsgraphen.' }
        ],
        target: null,
        tab: null
    }
];

export const DEMO_IDS = ['__demo_measurement_1__', '__demo_measurement_2__', '__demo_wc__'];
