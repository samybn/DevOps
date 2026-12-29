import { TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { enregistrerAudit } from '../../services/audit.js';
import {
    chargerManuscrits,
    chargerMembresJury,
    chargerProfils,
    chargerThese,
    chargerValidations,
    lire,
} from '../../services/dossierThese.js';
import { notifierSansBloquer } from '../../services/notifications.js';
import { evaluerCompositionJury, getRegleJuryActive } from '../../services/reglesJury.js';
import { createHttpError } from '../../utils/httpError.js';

const memeDepartement = (user, profil) =>
    Boolean(user.departement) && profil?.departement === user.departement;

export async function listerJurys(user, { statut = '', q = '' } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const validations =
        lire(
            await supabase
                .from(TABLES.JURY_VALIDATION)
                .select('*')
                .order('created_at', { ascending: false }),
            'Impossible de charger les propositions de jury.'
        ) || [];
    const ids = [...new Set(validations.map((v) => v.these_id))];
    if (ids.length === 0) return { jurys: [], compteurs: { total: 0, aValider: 0 } };

    const theses =
        lire(
            await supabase.from(TABLES.THESE).select('*').in('id', ids),
            'Impossible de charger les thèses.'
        ) || [];
    const [profils, membres] = await Promise.all([
        chargerProfils(
            theses.flatMap((t) => [t.doctorant_id, t.directeur_id]),
            supabase
        ),
        chargerMembresJury(ids, supabase),
    ]);

    // Seule la dernière soumission de chaque thèse est affichée
    const dernieres = ids.map((id) => validations.find((v) => v.these_id === id));
    const tous = dernieres.flatMap((v) => {
        const these = theses.find((t) => t.id === v.these_id);
        if (!these || !memeDepartement(user, profils.get(these.directeur_id))) return [];
        return [
            {
                these_id: these.id,
                numero_dossier: these.numero_dossier,
                titre: these.titre,
                doctorant: profils.get(these.doctorant_id)?.nom_complet || null,
                directeur: profils.get(these.directeur_id)?.nom_complet || null,
                nb_membres: membres.filter((m) => m.these_id === these.id).length,
                statut: v.statut,
                soumis_le: v.created_at,
            },
        ];
    });

    const recherche = String(q).trim().toLowerCase();
    return {
        jurys: tous
            .filter((j) => !statut || j.statut === statut)
            .filter(
                (j) =>
                    !recherche ||
                    `${j.doctorant} ${j.directeur} ${j.titre} ${j.numero_dossier}`
                        .toLowerCase()
                        .includes(recherche)
            ),
        compteurs: {
            total: tous.length,
            aValider: tous.filter((j) => j.statut === 'EN_ATTENTE').length,
        },
    };
}

async function chargerDossier(user, theseId, supabase) {
    const these = await chargerThese(theseId, supabase);
    const [profils, membres, validations, manuscrits, regle] = await Promise.all([
        chargerProfils(
            [these.doctorant_id, these.directeur_id, these.co_directeur_id],
            supabase
        ),
        chargerMembresJury([these.id], supabase),
        chargerValidations([these.id], supabase),
        chargerManuscrits([these.id], supabase),
        getRegleJuryActive(supabase),
    ]);
    const validation = validations[0];
    if (!validation || !memeDepartement(user, profils.get(these.directeur_id))) {
        throw createHttpError(404, 'Proposition de jury introuvable.');
    }
    const evaluation = evaluerCompositionJury(membres, regle, {
        directeurId: these.directeur_id,
        coDirecteurId: these.co_directeur_id,
    });
    return {
        these,
        profils,
        membres,
        validation,
        manuscrit: manuscrits[0] || null,
        regle,
        evaluation,
    };
}

export async function getJury(user, theseId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const { these, profils, membres, validation, manuscrit, evaluation } = await chargerDossier(
        user,
        theseId,
        supabase
    );
    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            statut: these.statut,
            avis_directeur: these.avis_directeur || null,
            avis_directeur_motif: these.avis_directeur_motif || null,
        },
        doctorant: profils.get(these.doctorant_id) || null,
        directeur: profils.get(these.directeur_id) || null,
        manuscrit: manuscrit
            ? { version: manuscrit.version, nom_fichier: manuscrit.nom_fichier }
            : null,
        membres,
        evaluation,
        validation: {
            statut: validation.statut,
            motif: validation.observations || null,
            soumis_le: validation.created_at,
            decide_le: validation.valide_le || null,
        },
    };
}

export async function deciderJury(
    user,
    theseId,
    { decision, motif } = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    if (!['VALIDE', 'REFUSE'].includes(decision)) {
        throw createHttpError(400, 'Décision invalide : VALIDE ou REFUSE.');
    }
    const texte = String(motif || '').trim();
    if (decision === 'REFUSE' && texte.length < 10) {
        throw createHttpError(400, 'Le refus doit être motivé (10 caractères minimum).');
    }

    const supabase = supabaseClient || getSupabaseClient();
    const { these, profils, membres, validation, manuscrit, regle, evaluation } =
        await chargerDossier(user, theseId, supabase);
    if (validation.statut !== 'EN_ATTENTE' || these.statut !== 'PROPOSE') {
        throw createHttpError(409, 'Cette proposition a déjà été traitée.');
    }
    if (decision === 'VALIDE' && !evaluation.conforme) {
        throw createHttpError(422, `Jury non conforme. ${evaluation.erreurs.join(' ')}`);
    }

    // La condition sur le statut empêche deux décisions simultanées
    const maintenant = new Date().toISOString();
    const mises = lire(
        await supabase
            .from(TABLES.JURY_VALIDATION)
            .update({
                statut: decision,
                observations: texte || null,
                // valide_par / valide_le désignent l'auteur et la date de la décision
                valide_par: user.id,
                valide_le: maintenant,
                conformite_reglementaire: evaluation.conforme,
                version_regles_id: regle.id || null,
                updated_at: maintenant,
            })
            .eq('id', validation.id)
            .eq('statut', 'EN_ATTENTE')
            .select('id'),
        "Impossible d'enregistrer la décision."
    );
    if (!mises?.length) {
        throw createHttpError(409, 'Cette proposition a déjà été traitée.');
    }

    const { error } = await supabase
        .from(TABLES.THESE)
        .update({ statut: decision === 'VALIDE' ? 'VALIDE' : 'REJETE', updated_at: maintenant })
        .eq('id', these.id);
    if (error) {
        await supabase
            .from(TABLES.JURY_VALIDATION)
            .update({ statut: 'EN_ATTENTE', valide_par: null, valide_le: null })
            .eq('id', validation.id);
        throw createHttpError(500, 'Impossible de mettre à jour le statut de la thèse.');
    }

    // Le manuscrit devient consultable par les membres du jury
    if (decision === 'VALIDE' && manuscrit) {
        const { error: errManuscrit } = await supabase
            .from(TABLES.MANUSCRIT)
            .update({ statut: 'valide' })
            .eq('id', manuscrit.id);
        if (errManuscrit) console.warn('Statut manuscrit non mis à jour :', errManuscrit.message);
    }

    const doctorant = profils.get(these.doctorant_id)?.nom_complet;
    const approuve = decision === 'VALIDE';
    const annonce = (destinataires, lien) =>
        notifierSansBloquer(
            destinataires,
            {
                theseId: these.id,
                titre: approuve ? 'Jury validé' : 'Jury refusé',
                message: approuve
                    ? `Le jury de ${doctorant} a été validé par le département.`
                    : `Le jury de ${doctorant} a été refusé : ${texte}`,
                type: approuve ? 'success' : 'error',
                lien,
            },
            supabase
        );

    await annonce([these.directeur_id, these.co_directeur_id], `/directeur/these/${these.id}`);
    await annonce([these.doctorant_id], '/doctorant/jury');
    if (approuve) {
        const scolarite = lire(
            await supabase
                .from(TABLES.PROFILE)
                .select('id')
                .eq('role', 'scolarite')
                .eq('actif', true),
            'Impossible de prévenir la scolarité.'
        );
        await annonce((scolarite || []).map((s) => s.id), '/scolarite/planification');
        await annonce(membres.map((m) => m.membre_id).filter(
            (id) => id && id !== these.directeur_id && id !== these.co_directeur_id
        ), '/jury/theses');
    }

    await enregistrerAudit(
        {
            userId: user.id,
            action: approuve ? 'VALIDATION_JURY' : 'REFUS_JURY',
            entite: TABLES.JURY_VALIDATION,
            entiteId: validation.id,
            details: { these_id: these.id, motif: texte || null },
            ipAddress,
        },
        supabase
    );
    return { ok: true, statut: decision };
}
