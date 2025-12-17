
import { createClient } from '@supabase/supabase-js';
import { getEnv } from './utils/env';

// Configurazione Supabase
// Utilizza le variabili d'ambiente se presenti, altrimenti usa i valori di default forniti
const SUPABASE_URL = getEnv('VITE_SUPABASE_URL') || 'https://tcabsussdghywkaazpws.supabase.co';
const SUPABASE_KEY = getEnv('VITE_SUPABASE_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjYWJzdXNzZGdoeXdrYWF6cHdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3ODE2MDEsImV4cCI6MjA4MTM1NzYwMX0.-_PvwWLOh6k1bYquAj1rwoqH6Ved5uIeKMwsvsS_11M';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
