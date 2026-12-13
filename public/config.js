// Optional: Supabase-Zugang fest eintragen, dann muss er nicht auf jedem Gerät eingegeben werden.
// Der "anon"/"publishable" Key ist öffentlich gedacht – Schutz kommt über Login + Row-Level-Security,
// und deine Daten sind ohnehin Ende-zu-Ende-verschlüsselt.
window.FINANZ_CONFIG = {
  supabaseUrl: '',      // z. B. 'https://abcdefgh.supabase.co'
  supabaseAnonKey: ''   // Project Settings → API → anon public / publishable key
};
