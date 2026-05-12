// Single source of truth für Aquaristik-Profile (Idealwerte je Wasserart).
// Wird vom Web-Client und vom API-Backend gleichermaßen genutzt.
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
