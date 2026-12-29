import { PDFDocument, StandardFonts } from 'pdf-lib';
import { BUCKETS, COLUMNS, TABLES } from '../../config/schema.js';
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
import { telechargerFichier } from '../../services/storage.js';
import { createHttpError } from '../../utils/httpError.js';

export const AVIS_DIRECTEUR = Object.freeze(['FAVORABLE', 'RESERVES', 'DEFAVORABLE']);

const RAPPORT_RENDU = ['FAVORABLE', 'RESERVES', 'DEFAVORABLE'];

export function evaluerPrerequis(these, manuscrit) {
    const prerequis = [
        {
            code: 'manuscrit',
            libelle: 'Manuscrit déposé',
            ok: Boolean(manuscrit),
            bloquant: true,
        },
        {
            code: 'article',
            libelle: 'Article de qualité validé',
            ok: Boolean(these.article_qualite_valide),
            bloquant: true,
        },
        {
            code: 'communications',
            libelle: 'Communications scientifiques validées',
            ok: Boolean(these.communications_validees),
            bloquant: true,
        },
    ];
    return {
        prerequis,
        complet: prerequis.every((p) => p.ok || !p.bloquant),
    };
}

/** La thèse n'est plus modifiable dès qu'un jury est soumis ou validé. */
export function estModifiable(user, these, validation) {
    return (
        these.directeur_id === user.id &&
        ['PROPOSE', 'REJETE'].includes(these.statut) &&
        !['EN_ATTENTE', 'VALIDE'].includes(validation?.statut)
    );
}

/** Vérifie que l'utilisateur encadre la thèse (404 pour ne rien divulguer). */
export async function chargerTheseEncadree(user, theseId, supabase) {
    const these = await chargerThese(theseId, supabase);
    if (![these.directeur_id, these.co_directeur_id].includes(user.id)) {
        throw createHttpError(404, 'Thèse introuvable.');
    }
    return these;
}

async function chargerThesesEncadrees(userId, supabase) {
    const [principales, codirigees] = await Promise.all(
        ['directeur_id', 'co_directeur_id'].map(async (colonne) =>
            lire(
                await supabase.from(TABLES.THESE).select('*').eq(colonne, userId),
                'Impossible de charger vos doctorants.'
            )
        )
    );
    return [
        ...new Map([...principales, ...codirigees].map((t) => [t.id, t])).values(),
    ];
}

export async function getTableauDeBord(user, { q = '', statut = '' } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const theses = await chargerThesesEncadrees(user.id, supabase);
    const ids = theses.map((t) => t.id);

    const [profils, manuscrits, validations, membres] = await Promise.all([
        chargerProfils(theses.map((t) => t.doctorant_id), supabase),
        chargerManuscrits(ids, supabase),
        chargerValidations(ids, supabase),
        chargerMembresJury(ids, supabase),
    ]);

    const nomDoctorant = (these) =>
        profils.get(these.doctorant_id)?.nom_complet || 'Doctorant inconnu';

    const items = theses.map((these) => {
        const manuscrit = manuscrits.find((m) => m.these_id === these.id);
        const validation = validations.find((v) => v.these_id === these.id);
        return {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            statut: these.statut,
            annee_inscription: these.annee_inscription ?? null,
            doctorant: nomDoctorant(these),
            avis: these.avis_directeur || null,
            jury_statut: validation?.statut || null,
            jury_motif: validation?.statut === 'REFUSE' ? validation.observations : null,
            manuscrit_version: manuscrit?.version || null,
            co_direction: these.directeur_id !== user.id,
        };
    });

    const compteurs = {
        total: items.length,
        avisAEmettre: items.filter(
            (i) => i.statut === 'PROPOSE' && i.manuscrit_version && !i.avis
        ).length,
        jurysEnAttente: items.filter((i) => i.jury_statut === 'EN_ATTENTE').length,
        jurysRefuses: items.filter((i) => i.jury_statut === 'REFUSE').length,
        jurysValides: items.filter((i) => i.jury_statut === 'VALIDE').length,
    };

    const theseDe = new Map(theses.map((t) => [t.id, t]));
    const evenement = (theseId, date, titre, detail) =>
        date
            ? {
                  these_id: theseId,
                  date,
                  titre,
                  description: `${nomDoctorant(theseDe.get(theseId))} · ${detail}`,
              }
            : null;

    const activite = [
        ...manuscrits.map((m) =>
            evenement(m.these_id, m.created_at, 'Manuscrit déposé', `version ${m.version}`)
        ),
        ...membres.map((m) =>
            evenement(m.these_id, m.rapport_depose_le, 'Rapport déposé', m.nom_complet)
        ),
        ...validations.map((v) =>
            evenement(
                v.these_id,
                v.valide_le || v.created_at,
                v.statut === 'VALIDE'
                    ? 'Jury validé'
                    : v.statut === 'REFUSE'
                      ? 'Jury refusé'
                      : 'Jury soumis au département',
                v.observations || 'proposition de jury'
            )
        ),
    ]
        .filter(Boolean)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 8);

    const recherche = String(q).trim().toLowerCase();
    const doctorants = items
        .filter((i) => !statut || i.statut === statut)
        .filter(
            (i) =>
                !recherche ||
                `${i.doctorant} ${i.titre} ${i.numero_dossier}`.toLowerCase().includes(recherche)
        )
        .sort((a, b) => a.doctorant.localeCompare(b.doctorant, 'fr'));

    return { compteurs, doctorants, activite };
}

export async function getFicheThese(user, theseId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseEncadree(user, theseId, supabase);

    const [profils, manuscrits, membres, validations, { data: soutenance }] = await Promise.all([
        chargerProfils(
            [these.doctorant_id, these.directeur_id, these.co_directeur_id],
            supabase
        ),
        chargerManuscrits([these.id], supabase),
        chargerMembresJury([these.id], supabase),
        chargerValidations([these.id], supabase),
        supabase
            .from(TABLES.SOUTENANCE)
            .select('date_soutenance, heure_debut, statut')
            .eq('these_id', these.id)
            .maybeSingle(),
    ]);

    const manuscrit = manuscrits[0] || null;
    const validation = validations[0] || null;

    return {
        these,
        doctorant: profils.get(these.doctorant_id) || null,
        directeur: profils.get(these.directeur_id) || null,
        coDirecteur: profils.get(these.co_directeur_id) || null,
        manuscrit: manuscrit
            ? {
                  version: manuscrit.version,
                  nom_fichier: manuscrit.nom_fichier,
                  nb_pages: manuscrit.nb_pages,
                  depose_le: manuscrit.created_at,
              }
            : null,
        rapports: membres
            .filter((m) => m.qualite === 'RAPPORTEUR')
            .map((m) => ({
                id: m.id,
                nom_complet: m.nom_complet,
                statut: RAPPORT_RENDU.includes(m.rapport_statut) ? m.rapport_statut : 'EN_ATTENTE',
                depose_le: m.rapport_depose_le || null,
                avec_fichier: Boolean(m.rapport_url),
            })),
        ...evaluerPrerequis(these, manuscrit),
        nbMembresJury: membres.length,
        validation: validation
            ? { statut: validation.statut, motif: validation.observations || null }
            : null,
        soutenance: soutenance || null,
        modifiable: estModifiable(user, these, validation),
    };
}

async function chargerTheseModifiable(user, theseId, supabase) {
    const these = await chargerTheseEncadree(user, theseId, supabase);
    const [validation] = await chargerValidations([these.id], supabase);
    if (!estModifiable(user, these, validation)) {
        throw createHttpError(
            409,
            'Ce dossier ne peut plus être modifié (jury soumis ou validé, ou vous êtes co-directeur).'
        );
    }
    return these;
}

async function majThese(theseId, changements, supabase) {
    lire(
        await supabase
            .from(TABLES.THESE)
            .update({ ...changements, updated_at: new Date().toISOString() })
            .eq('id', theseId),
        "Impossible d'enregistrer la thèse."
    );
}

export async function enregistrerPrerequis(
    user,
    theseId,
    { article_qualite_valide, article_reference, communications_validees } = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    if (
        typeof article_qualite_valide !== 'boolean' ||
        typeof communications_validees !== 'boolean'
    ) {
        throw createHttpError(400, 'Les prérequis doivent être indiqués par oui ou non.');
    }
    const reference = String(article_reference || '').trim().slice(0, 500);
    if (article_qualite_valide && !reference) {
        throw createHttpError(400, "Indiquez la référence de l'article validé.");
    }

    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseModifiable(user, theseId, supabase);

    const changements = {
        article_qualite_valide,
        article_reference: reference || null,
        communications_validees,
    };
    await majThese(these.id, changements, supabase);
    await enregistrerAudit(
        {
            userId: user.id,
            action: 'VALIDATION_PREREQUIS',
            entite: TABLES.THESE,
            entiteId: these.id,
            details: changements,
            ipAddress,
        },
        supabase
    );
    return { ok: true };
}

export async function emettreAvis(
    user,
    theseId,
    { avis, motif } = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    if (!AVIS_DIRECTEUR.includes(avis)) {
        throw createHttpError(400, `Avis invalide. Valeurs : ${AVIS_DIRECTEUR.join(', ')}.`);
    }
    const texte = String(motif || '').trim();
    if (avis !== 'FAVORABLE' && texte.length < 10) {
        throw createHttpError(
            400,
            'Un motif d’au moins 10 caractères est obligatoire pour des réserves ou un avis défavorable.'
        );
    }

    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseModifiable(user, theseId, supabase);

    if (avis !== 'DEFAVORABLE') {
        const [manuscrit] = await chargerManuscrits([these.id], supabase);
        if (!evaluerPrerequis(these, manuscrit).complet) {
            throw createHttpError(409, 'Validez tous les prérequis avant d’émettre cet avis.');
        }
    }

    await majThese(
        these.id,
        {
            avis_directeur: avis,
            avis_directeur_motif: texte || null,
            avis_directeur_date: new Date().toISOString(),
        },
        supabase
    );

    await notifierSansBloquer(
        [these.doctorant_id],
        {
            theseId: these.id,
            titre: 'Avis de votre directeur de thèse',
            message:
                avis === 'FAVORABLE'
                    ? 'Votre directeur a émis un avis favorable à la soutenance.'
                    : `Avis ${avis === 'RESERVES' ? 'avec réserves' : 'défavorable'} : ${texte}`,
            type: avis === 'FAVORABLE' ? 'success' : 'warning',
            lien: '/doctorant/these',
        },
        supabase
    );
    await enregistrerAudit(
        {
            userId: user.id,
            action: 'AVIS_DIRECTEUR',
            entite: TABLES.THESE,
            entiteId: these.id,
            details: { avis, motif: texte || null },
            ipAddress,
        },
        supabase
    );
    return { ok: true };
}

async function telecharger(bucket, chemin, supabase) {
    const propre = String(chemin || '').replace(/^\/+/, '');
    const candidats = [propre];
    // Certaines données préfixent le chemin par le nom du bucket
    if (propre.startsWith(`${bucket}/`)) candidats.push(propre.slice(bucket.length + 1));
    for (const candidat of candidats) {
        try {
            return await telechargerFichier({ bucket, chemin: candidat }, supabase);
        } catch (err) {
            console.warn('Fichier indisponible :', err.message);
        }
    }
    return null;
}

// La police standard PDF n'accepte que le jeu de caractères latin
const textePdf = (valeur) =>
    String(valeur ?? '')
        .replace(/[’‘]/g, "'")
        .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?')
        .slice(0, 90);

/** Assemble le manuscrit courant et les rapports déposés en un seul PDF. */
export async function genererPack(user, theseId, { ipAddress = null } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseEncadree(user, theseId, supabase);
    const [[manuscrit], membres] = await Promise.all([
        chargerManuscrits([these.id], supabase),
        chargerMembresJury([these.id], supabase),
    ]);

    const contenuManuscrit = manuscrit
        ? await telecharger(BUCKETS.MANUSCRITS, manuscrit[COLUMNS.MANUSCRIT_STORAGE_PATH], supabase)
        : null;
    if (!contenuManuscrit) {
        throw createHttpError(404, 'Aucun manuscrit disponible pour cette thèse.');
    }

    const documents = [{ libelle: `Manuscrit ${manuscrit.version}`, contenu: contenuManuscrit }];
    const sommaire = [`Manuscrit ${manuscrit.version} : ${manuscrit.nom_fichier}`];

    for (const membre of membres.filter((m) => m.qualite === 'RAPPORTEUR')) {
        const libelle = `Rapport de ${membre.nom_complet}`;
        const contenu = membre.rapport_url
            ? await telecharger(BUCKETS.RAPPORTS_JURY, membre.rapport_url, supabase)
            : null;
        if (contenu) documents.push({ libelle, contenu });
        sommaire.push(`${libelle} : ${contenu ? 'joint' : 'non disponible'}`);
    }

    const pack = await PDFDocument.create();
    const police = await pack.embedFont(StandardFonts.Helvetica);
    const couverture = pack.addPage([595, 842]);
    let y = 780;
    const ecrire = (texte, taille = 11) => {
        couverture.drawText(textePdf(texte), { x: 50, y, size: taille, font: police });
        y -= taille * 2;
    };
    ecrire('Dossier de soutenance', 18);
    ecrire(these.numero_dossier);
    ecrire(these.titre);
    y -= 20;
    ecrire('Contenu', 14);

    const lignes = [...sommaire];
    const pages = [];
    for (const doc of documents) {
        try {
            const source = await PDFDocument.load(doc.contenu);
            pages.push(...(await pack.copyPages(source, source.getPageIndices())));
        } catch {
            lignes.push(`${doc.libelle} : fichier PDF illisible, non inclus`);
        }
    }
    lignes.forEach((ligne) => ecrire(ligne));
    pages.forEach((page) => pack.addPage(page));

    await enregistrerAudit(
        {
            userId: user.id,
            action: 'TELECHARGEMENT_PACK',
            entite: TABLES.THESE,
            entiteId: these.id,
            ipAddress,
        },
        supabase
    );

    const dossier = String(these.numero_dossier || these.id).replace(/[^\w-]/g, '_');
    return { buffer: Buffer.from(await pack.save()), filename: `pack_${dossier}.pdf` };
}
