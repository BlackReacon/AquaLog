// Storage keys
export const STORAGE_KEY = 'aqualog_state_v2';
export const LEGACY_KEY = 'aqualog_entries';
export const THEME_KEY = 'theme';

export const PARAM_META = {
    temp: { name: 'Temp', unit: '°C',   icon: 'temperature', step: 0.1  },
    ph:   { name: 'pH',   unit: '',     icon: 'measurement', step: 0.1  },
    kh:   { name: 'KH',   unit: '°dH',  icon: 'water',       step: 0.5  },
    gh:   { name: 'GH',   unit: '°dH',  icon: 'water',       step: 0.5  },
    no2:  { name: 'NO₂',  unit: 'mg/l', icon: 'warning',     step: 0.01 },
    no3:  { name: 'NO₃',  unit: 'mg/l', icon: 'leaf',        step: 1    },
    nh4:  { name: 'NH₄',  unit: 'mg/l', icon: 'warning',     step: 0.01 },
    co2:  { name: 'CO₂',  unit: 'mg/l', icon: 'co2',         step: 1    }
};
export const PARAM_KEYS = Object.keys(PARAM_META);

// Sane absolute bounds for input validation (per parameter)
export const HARD_LIMITS = {
    temp: { min: 0, max: 50  },
    ph:   { min: 0, max: 14  },
    kh:   { min: 0, max: 40  },
    gh:   { min: 0, max: 50  },
    no2:  { min: 0, max: 10  },
    no3:  { min: 0, max: 500 },
    nh4:  { min: 0, max: 10  },
    co2:  { min: 0, max: 100 }
};

export const PROFILES = {
    freshwater: {
        label: 'Süßwasser',
        ranges: {
            temp: { min: 24,  max: 26   },
            ph:   { min: 6.5, max: 7.5  },
            kh:   { min: 4,   max: 8    },
            gh:   { min: 6,   max: 16   },
            no2:  { min: 0,   max: 0.1  },
            no3:  { min: 0,   max: 25   },
            nh4:  { min: 0,   max: 0.05 },
            co2:  { min: 15,  max: 35   }
        }
    },
    saltwater: {
        label: 'Meerwasser',
        ranges: {
            temp: { min: 24,  max: 26   },
            ph:   { min: 8.0, max: 8.4  },
            kh:   { min: 8,   max: 12   },
            gh:   { min: 7,   max: 12   },
            no2:  { min: 0,   max: 0.05 },
            no3:  { min: 0,   max: 10   },
            nh4:  { min: 0,   max: 0.05 },
            co2:  { min: 0,   max: 5    }
        }
    },
    brackish: {
        label: 'Brackwasser',
        ranges: {
            temp: { min: 24,  max: 28   },
            ph:   { min: 7.5, max: 8.2  },
            kh:   { min: 6,   max: 10   },
            gh:   { min: 8,   max: 15   },
            no2:  { min: 0,   max: 0.1  },
            no3:  { min: 0,   max: 20   },
            nh4:  { min: 0,   max: 0.05 },
            co2:  { min: 0,   max: 10   }
        }
    },
    custom: {
        label: 'Benutzerdefiniert',
        ranges: null
    }
};
