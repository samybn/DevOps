// Noms exacts vérifiés directement sur la base Supabase (schéma public)

export const TABLES = Object.freeze({
    USERS: 'users',
    PROFILE: 'profile',
    THESE: 'these',
    MANUSCRIT: 'manuscrit',
    REGLE_JURY: 'regle_jury',
    JURY_VALIDATION: 'jury_validation',
    JURY_MEMBER: 'jury_member',
    SALLE: 'salle',
    SOUTENANCE: 'soutenance',
    CONVOCATION: 'convocation',
    ATTESTATION: 'attestation',
    ARCHIVE: 'archive',
    NOTIFICATION: 'notification',
    SYSTEM_JOBS_LOG: 'system_jobs_log',
    AUDIT_LOGS: 'audit_logs',
});

export const VIEWS = Object.freeze({
    AGENDA_PUBLIC: 'vue_agenda_public',
    STATISTIQUES_GLOBALES: 'vue_statistiques_globales',
});

export const RPCS = Object.freeze({
    VERIFIER_CONFLIT_SALLE: 'verifier_conflit_salle',
    RLS_AUTO_ENABLE: 'rls_auto_enable',
});

export const BUCKETS = Object.freeze({
    MANUSCRITS: process.env.SUPABASE_BUCKET_MANUSCRITS || 'manuscrits',
    RAPPORTS_JURY: process.env.SUPABASE_BUCKET_RAPPORTS_JURY || 'rapports-jury',
    PROCES_VERBAUX:
        process.env.SUPABASE_BUCKET_PROCES_VERBAUX || 'proces-verbaux',
    DOCUMENTS_OFFICIELS:
        process.env.SUPABASE_BUCKET_DOCUMENTS_OFFICIELS ||
        'documents-officiels',
    ARCHIVES: process.env.SUPABASE_BUCKET_ARCHIVES || 'archives',
});

// Colonnes spécifiques à retenir (évite les fautes de nommage)
export const COLUMNS = Object.freeze({
    PROFILE_HDR: 'habiliation_diriger_rech', // orthographe exacte en base (sans le "t")
    MANUSCRIT_STORAGE_PATH: 'chemin_stockage',
    SALLE_NUMERO: 'numero',
    SALLE_BLOC: 'bloc',
    AGENDA_NUM_SALLE: 'num_salle',
    AGENDA_BLOC_SALLE: 'bloc_salle',
});
