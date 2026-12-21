/** View-only sprite management: never mutate VM targets or their project order. */
export const normalizeSpriteQuery = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase();

const spriteName = sprite => (typeof sprite.name === 'string' || typeof sprite.name === 'number' ?
    String(sprite.name) : '');

export const canReorderSprites = ({query = '', sort = 'project', visibility = 'all'} = {}) =>
    !normalizeSpriteQuery(query) && sort === 'project' && visibility === 'all';

export const getManagedSprites = (sprites, {query = '', sort = 'project', visibility = 'all'} = {}, locale = 'en') => {
    const needle = normalizeSpriteQuery(query);
    const entries = Object.keys(sprites || {}).map((id, index) => ({sprite: sprites[id], index}));
    const order = entry => Number.isFinite(entry.sprite.order) ? entry.sprite.order : entry.index;
    const projectOrder = (a, b) => order(a) - order(b) || a.index - b.index;
    const collator = new Intl.Collator(locale, {numeric: true, sensitivity: 'base'});
    return entries.filter(({sprite}) =>
        (!needle || normalizeSpriteQuery(spriteName(sprite)).includes(needle)) &&
        (visibility === 'all' || (visibility === 'hidden' ? sprite.visible === false : sprite.visible !== false))
    ).sort((a, b) => {
        if (sort === 'name' || sort === 'name-desc') {
            const byName = collator.compare(spriteName(a.sprite), spriteName(b.sprite));
            if (byName) return sort === 'name-desc' ? -byName : byName;
        }
        return projectOrder(a, b);
    }).map(({sprite}) => sprite);
};

/** Keep all non-reorder drops intact, including backpack sprites, costumes, sounds and blocks. */
export const getSafeSpriteDrop = (dragInfo, sprites, options) => {
    if (dragInfo.dragType !== 'SPRITE') return dragInfo;
    if (!canReorderSprites(options)) return null;
    const items = getManagedSprites(sprites);
    const {index, newIndex, payload} = dragInfo;
    if (!Number.isInteger(index) || index < 0 || index >= items.length ||
        !Number.isInteger(newIndex) || newIndex < 0 || newIndex > items.length) return null;
    // A project update during a gesture must not move a different sprite.
    if (payload && items[index].id !== payload) return null;
    return {...dragInfo, newIndex: Math.min(newIndex, items.length - 1)};
};
