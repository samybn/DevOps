import js from '@eslint/js';
import globals from 'globals';

export default [

    { ignores: ['node_modules/'] },

    js.configs.recommended,

    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.node },
        },
        rules: {
            // Une variable inutilisée est une erreur (sauf si elle commence par _ ou req ou next)
            'no-unused-vars': ['error', { argsIgnorePattern: '^_|^req$|^next$' }],
            // Toujours === au lieu de ==
            eqeqeq: 'error',
            // Pas de console.log oublié
            'no-console': ['warn', { allow: ['error', 'warn', 'info'] }],
        },
    },
];