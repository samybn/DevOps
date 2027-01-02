import { getAllDecisions, getDecisionById, validerCorrections, createAttestation, getUrlAttestation } from './service.js';

function extraireAttestation(attestation) {
    if (Array.isArray(attestation)) return attestation[0] || null;
    return attestation || null;
}

const DecisionController = {
    telechargerAttestation: async (req, res) => {
        const { data: soutenance, error } = await getDecisionById(req.params.id)
        if (error && error.code !== '22P02') {
            throw error
        }

        const lien = await getUrlAttestation(soutenance)
        if (!lien) {
            return res.status(404).json({ error: 'Attestation introuvable' })
        }

        res.status(200).json(lien)
    },

    getAll: async (req, res) => {
        const { data, error } = await getAllDecisions()
        if (error) {
            throw error
        }

        res.status(200).json(data)
    },

    
    validerCorrections: async (req, res) => {
        const { id } = req.params
        const { data, error } = await validerCorrections(id, req.user.id)

        // 22P02 = id mal formé
        if (error && error.code !== '22P02') {
            throw error
        }
        if (!data) {
            return res.status(409).json({ error: 'Aucune version corrigée à valider' })
        }

        try {
            const { data: soutenance, error: erreurLecture } = await getDecisionById(id)
            if (erreurLecture) {
                throw erreurLecture
            }

            const existante = extraireAttestation(soutenance?.these?.attestation)
            if (existante) {
                return res.status(200).json({ soutenance: data, attestation: existante })
            }

            const resultat = await createAttestation(soutenance, req.user.id)
            if (resultat.error) {
                throw resultat.error
            }

            return res.status(200).json({ soutenance: data, attestation: resultat.data })

        } catch (err) {
            console.warn('Attestation non générée :', err.message)
            return res.status(200).json({
                soutenance: data,
                attestation: null,
                attestationError:
                    "Corrections validées, mais la génération de l'attestation a échoué. Relancez-la depuis le bouton « Générer l'attestation ».",
            })
        }
    },

    createAttestation: async (req, res) => {
        const { data: soutenance, error } = await getDecisionById(req.params.id)

        if (error && error.code !== '22P02') {
            throw error
        }
        if (!soutenance) {
            return res.status(404).json({ error: 'Soutenance introuvable' })
        }

        const admis = soutenance.decision === 'ADMIS' || 
        (soutenance.decision === 'ADMIS_AVEC_CORRECTIONS' && soutenance.statut_corrections === 'VALIDE');


        if (!admis) {
            return res.status(409).json({ error: 'Candidat non admis ou corrections non validées' })
        }
        if (extraireAttestation(soutenance.these?.attestation)) {
            return res.status(409).json({ error: 'Attestation déjà générée' })
        }

        const resultat = await createAttestation(soutenance, req.user.id)
        // 23505 = violation de contrainte unique (these_id)
        if (resultat.error?.code === '23505') {
            return res.status(409).json({ error: 'Attestation déjà générée' })
        }
        if (resultat.error) {
            throw resultat.error
        }

        res.status(201).json(resultat.data)
    },
};

export default DecisionController