import {
    listerNotifications,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
} from './service.js';

export async function getNotifications(req, res, next) {
    try {
        const result = await listerNotifications(req.user.id, {
            limit: req.query?.limit,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function markRead(req, res, next) {
    try {
        const notification = await marquerNotificationLue(
            req.user.id,
            req.params.id
        );
        return res.status(200).json({ notification });
    } catch (err) {
        return next(err);
    }
}

export async function markAllRead(req, res, next) {
    try {
        const result = await marquerToutesNotificationsLues(req.user.id);
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}
