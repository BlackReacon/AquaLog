import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['src/tests/**/*.test.js'],
        setupFiles: ['src/tests/setup.js'],
        hookTimeout: 30000,
        testTimeout: 30000,
        // Auth-Tests teilen DB-State, daher kein paralleles Forken
        pool: 'forks',
        poolOptions: { forks: { singleFork: true } }
    }
});
