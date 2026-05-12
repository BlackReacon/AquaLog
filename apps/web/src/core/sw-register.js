// Registrierung wird durch vite-plugin-pwa via injectRegister: 'auto'
// in den Build eingewoben (virtual:pwa-register oder Inline-Snippet im
// index.html). Wir behalten diese Funktion als No-Op, damit main.js
// importierbar bleibt und die Init-Reihenfolge dokumentiert ist.
export function registerSW() {
    // intentional no-op
}
