// Tank-Ownership-Auflösung. Aktuell nur Personal-Tanks (owner_user_id);
// Org-Tanks (owner_org_id + Mitgliedschaft) folgen in Sprint 6.
export async function getTankForUser(db, tankId, userId) {
    const idNum = Number(tankId);
    if (!Number.isInteger(idNum) || idNum <= 0) return null;

    return db
        .selectFrom('tanks')
        .selectAll()
        .where('id', '=', idNum)
        .where('owner_user_id', '=', Number(userId))
        .where('archived_at', 'is', null)
        .executeTakeFirst();
}

export async function ensureTankOwner(db, tankId, userId) {
    const tank = await getTankForUser(db, tankId, userId);
    if (!tank) {
        const err = new Error('Becken nicht gefunden oder kein Zugriff.');
        err.statusCode = 404;
        err.name = 'NotFound';
        throw err;
    }
    return tank;
}
