const profil = (id, role, extra = {}) => ({
    id,
    role,
    actif: true,
    nom: id,
    prenom: 'P',
    email: `${id}@univ.dz`,
    grade: 'Professeur',
    habiliation_diriger_rech: true,
    etablissement: 'Université A',
    departement: 'Informatique',
    ...extra,
});

export function jeuDeDonnees() {
    return {
        profile: [
            profil('dir', 'directeur'),
            profil('codir', 'directeur'),
            profil('autre', 'directeur'),
            profil('doc', 'doctorant', { grade: null, habiliation_diriger_rech: false }),
            profil('chef', 'departement'),
            profil('chef-maths', 'departement', { departement: 'Mathématiques' }),
            profil('admin', 'admin'),
            profil('scol', 'scolarite'),
            profil('pres', 'jury'),
            profil('rap1', 'jury', { etablissement: 'Université B' }),
            profil('rap2', 'jury', { etablissement: 'Université C' }),
        ],
        these: [
            {
                id: 't1',
                numero_dossier: 'TH-001',
                titre: 'Réseaux de capteurs',
                doctorant_id: 'doc',
                directeur_id: 'dir',
                co_directeur_id: 'codir',
                statut: 'PROPOSE',
                article_qualite_valide: true,
                communications_validees: true,
                avis_directeur: null,
            },
        ],
        manuscrit: [
            {
                id: 'm1',
                these_id: 't1',
                version: 'v1',
                nom_fichier: 'these.pdf',
                chemin_stockage: 'TH-001/v1.pdf',
                statut: 'propose',
                created_at: '2026-01-01T00:00:00.000Z',
            },
        ],
        jury_member: [],
        jury_validation: [],
        notification: [],
        audit_logs: [],
        regle_jury: [],
        soutenance: [],
    };
}

export const utilisateur = (etat, id) => {
    const p = etat.profile.find((x) => x.id === id);
    return { ...p, hdr: p.habiliation_diriger_rech };
};
