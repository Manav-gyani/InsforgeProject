import { createClient } from '@insforge/sdk';

const baseUrl = import.meta.env.VITE_INSFORGE_BASE_URL || 'https://vz6prk99.us-west.insforge.app';
const anonKey = import.meta.env.VITE_INSFORGE_ANON_KEY;

export const insforge = createClient({
    baseUrl,
    anonKey,
});
