import PropTypes from 'prop-types';
import React, {useState} from 'react';
import {defineMessages, injectIntl, intlShape} from 'react-intl';
import {connect} from 'react-redux';
import {canReorderSprites, getManagedSprites, getSafeSpriteDrop} from '../../lib/cinder-sprite-management';

import Box from '../box/box.jsx';
import SpriteInfo from '../../containers/sprite-info.jsx';
import SpriteList from './sprite-list.jsx';
import ActionMenu from '../action-menu/action-menu.jsx';
import {STAGE_DISPLAY_SIZES} from '../../lib/layout-constants';
import {isRtl} from '@turbowarp/scratch-l10n';

import styles from './sprite-selector.css';

import fileUploadIcon from '../action-menu/icon--file-upload.svg';
import paintIcon from '../action-menu/icon--paint.svg';
import spriteIcon from '../action-menu/icon--sprite.svg';
import surpriseIcon from '../action-menu/icon--surprise.svg';
import searchIcon from '../action-menu/icon--search.svg';

const messages = defineMessages({
    search: {id: 'cinder.sprites.search', defaultMessage: 'Search sprites'},
    sort: {id: 'cinder.sprites.sort', defaultMessage: 'Sort sprites'},
    projectOrder: {id: 'cinder.sprites.projectOrder', defaultMessage: 'Project order'},
    nameOrder: {id: 'cinder.sprites.nameOrder', defaultMessage: 'Name (A–Z)'},
    reverseNameOrder: {id: 'cinder.sprites.reverseNameOrder', defaultMessage: 'Name (Z–A)'},
    visibility: {id: 'cinder.sprites.visibility', defaultMessage: 'Filter by visibility'},
    all: {id: 'cinder.sprites.all', defaultMessage: 'All sprites'},
    visible: {id: 'cinder.sprites.visible', defaultMessage: 'Visible'},
    hidden: {id: 'cinder.sprites.hidden', defaultMessage: 'Hidden'},
    count: {id: 'cinder.sprites.count', defaultMessage: '{count} of {total} sprites'},
    empty: {id: 'cinder.sprites.empty', defaultMessage: 'No sprites match your search or filter.'},
    noSprites: {id: 'cinder.sprites.noSprites', defaultMessage: 'Choose a sprite to get started.'},
    reset: {id: 'cinder.sprites.reset', defaultMessage: 'Clear filters'},
    reorderHint: {
        id: 'cinder.sprites.reorderHint',
        defaultMessage: 'To reorder sprites, use project order and clear filters.'
    },
    addSpriteFromLibrary: {
        id: 'gui.spriteSelector.addSpriteFromLibrary',
        description: 'Button to add a sprite in the target pane from library',
        defaultMessage: 'Choose a Sprite'
    },
    addSpriteFromPaint: {
        id: 'gui.spriteSelector.addSpriteFromPaint',
        description: 'Button to add a sprite in the target pane from paint',
        defaultMessage: 'Paint'
    },
    addSpriteFromSurprise: {
        id: 'gui.spriteSelector.addSpriteFromSurprise',
        description: 'Button to add a random sprite in the target pane',
        defaultMessage: 'Surprise'
    },
    addSpriteFromFile: {
        id: 'gui.spriteSelector.addSpriteFromFile',
        description: 'Button to add a sprite in the target pane from file',
        defaultMessage: 'Upload Sprite'
    }
});

const SpriteSelectorComponent = function (props) {
    const {
        editingTarget,
        dragging,
        hoveredTarget,
        intl,
        onChangeSpriteDirection,
        onChangeSpriteName,
        onChangeSpriteRotationStyle,
        onChangeSpriteSize,
        onChangeSpriteVisibility,
        onChangeSpriteX,
        onChangeSpriteY,
        onDrop,
        onDeleteSprite,
        onDuplicateSprite,
        onExportSprite,
        onFileUploadClick,
        onNewSpriteClick,
        onPaintSpriteClick,
        onSelectSprite,
        onSpriteUpload,
        onSurpriseSpriteClick,
        raised,
        selectedId,
        spriteFileInput,
        sprites,
        stageSize,
        ...componentProps
    } = props;
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState('project');
    const [visibility, setVisibility] = useState('all');
    const options = {query, sort, visibility};
    const items = getManagedSprites(sprites, options, intl.locale);
    const allowReorder = canReorderSprites(options);
    const handleDrop = dragInfo => {
        const safeDrop = getSafeSpriteDrop(dragInfo, sprites, options);
        if (safeDrop && onDrop) onDrop(safeDrop);
    };
    const resetFilters = () => {
        setQuery('');
        setSort('project');
        setVisibility('all');
    };
    let selectedSprite = sprites[selectedId];
    let spriteInfoDisabled = false;
    if (typeof selectedSprite === 'undefined') {
        selectedSprite = {};
        spriteInfoDisabled = true;
    }
    return (
        <Box
            className={styles.spriteSelector}
            {...componentProps}
        >

            <SpriteInfo
                direction={selectedSprite.direction}
                disabled={spriteInfoDisabled}
                name={selectedSprite.name}
                rotationStyle={selectedSprite.rotationStyle}
                size={selectedSprite.size}
                stageSize={stageSize}
                visible={selectedSprite.visible}
                x={selectedSprite.x}
                y={selectedSprite.y}
                onChangeDirection={onChangeSpriteDirection}
                onChangeName={onChangeSpriteName}
                onChangeRotationStyle={onChangeSpriteRotationStyle}
                onChangeSize={onChangeSpriteSize}
                onChangeVisibility={onChangeSpriteVisibility}
                onChangeX={onChangeSpriteX}
                onChangeY={onChangeSpriteY}
            />

            <div className={styles.managementToolbar}>
                <input
                    aria-label={intl.formatMessage(messages.search)}
                    className={styles.spriteSearch}
                    disabled={dragging}
                    placeholder={intl.formatMessage(messages.search)}
                    type="search"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                />
                <div className={styles.managementOptions}>
                    <select
                        aria-label={intl.formatMessage(messages.sort)}
                        disabled={dragging}
                        value={sort}
                        onChange={event => setSort(event.target.value)}
                    >
                        <option value="project">{intl.formatMessage(messages.projectOrder)}</option>
                        <option value="name">{intl.formatMessage(messages.nameOrder)}</option>
                        <option value="name-desc">{intl.formatMessage(messages.reverseNameOrder)}</option>
                    </select>
                    <select
                        aria-label={intl.formatMessage(messages.visibility)}
                        disabled={dragging}
                        value={visibility}
                        onChange={event => setVisibility(event.target.value)}
                    >
                        <option value="all">{intl.formatMessage(messages.all)}</option>
                        <option value="visible">{intl.formatMessage(messages.visible)}</option>
                        <option value="hidden">{intl.formatMessage(messages.hidden)}</option>
                    </select>
                </div>
                <div className={styles.managementStatus}>
                    <span aria-live="polite" role="status">
                        {intl.formatMessage(messages.count, {count: items.length, total: Object.keys(sprites).length})}
                    </span>
                    {!allowReorder ? (
                        <button disabled={dragging} type="button" onClick={resetFilters}>
                            {intl.formatMessage(messages.reset)}
                        </button>
                    ) : null}
                </div>
                {!allowReorder ? (
                    <p className={styles.reorderHint}>{intl.formatMessage(messages.reorderHint)}</p>
                ) : null}
            </div>
            <SpriteList
                allowReorder={allowReorder}
                editingTarget={editingTarget}
                emptyMessage={intl.formatMessage(Object.keys(sprites).length ? messages.empty : messages.noSprites)}
                hoveredTarget={hoveredTarget}
                items={items}
                raised={raised}
                selectedId={selectedId}
                onDeleteSprite={onDeleteSprite}
                onDrop={handleDrop}
                onDuplicateSprite={onDuplicateSprite}
                onExportSprite={onExportSprite}
                onSelectSprite={onSelectSprite}
            />
            <ActionMenu
                className={styles.addButton}
                img={spriteIcon}
                moreButtons={[
                    {
                        title: intl.formatMessage(messages.addSpriteFromFile),
                        img: fileUploadIcon,
                        onClick: onFileUploadClick,
                        fileAccept: '.svg, .png, .bmp, .jpg, .jpeg, .jfif, .webp, .sprite2, .sprite3, .gif',
                        fileChange: onSpriteUpload,
                        fileInput: spriteFileInput,
                        fileMultiple: true
                    }, {
                        title: intl.formatMessage(messages.addSpriteFromSurprise),
                        img: surpriseIcon,
                        onClick: onSurpriseSpriteClick // TODO need real function for this
                    }, {
                        title: intl.formatMessage(messages.addSpriteFromPaint),
                        img: paintIcon,
                        onClick: onPaintSpriteClick // TODO need real function for this
                    }, {
                        title: intl.formatMessage(messages.addSpriteFromLibrary),
                        img: searchIcon,
                        onClick: onNewSpriteClick
                    }
                ]}
                title={intl.formatMessage(messages.addSpriteFromLibrary)}
                tooltipPlace={isRtl(intl.locale) ? 'right' : 'left'}
                onClick={onNewSpriteClick}
            />
        </Box>
    );
};

SpriteSelectorComponent.propTypes = {
    dragging: PropTypes.bool,
    editingTarget: PropTypes.string,
    hoveredTarget: PropTypes.shape({
        hoveredSprite: PropTypes.string,
        receivedBlocks: PropTypes.bool
    }),
    intl: intlShape.isRequired,
    onChangeSpriteDirection: PropTypes.func,
    onChangeSpriteName: PropTypes.func,
    onChangeSpriteRotationStyle: PropTypes.func,
    onChangeSpriteSize: PropTypes.func,
    onChangeSpriteVisibility: PropTypes.func,
    onChangeSpriteX: PropTypes.func,
    onChangeSpriteY: PropTypes.func,
    onDeleteSprite: PropTypes.func,
    onDrop: PropTypes.func,
    onDuplicateSprite: PropTypes.func,
    onExportSprite: PropTypes.func,
    onFileUploadClick: PropTypes.func,
    onNewSpriteClick: PropTypes.func,
    onPaintSpriteClick: PropTypes.func,
    onSelectSprite: PropTypes.func,
    onSpriteUpload: PropTypes.func,
    onSurpriseSpriteClick: PropTypes.func,
    raised: PropTypes.bool,
    selectedId: PropTypes.string,
    spriteFileInput: PropTypes.func,
    sprites: PropTypes.shape({
        id: PropTypes.shape({
            costume: PropTypes.shape({
                url: PropTypes.string,
                name: PropTypes.string.isRequired,
                bitmapResolution: PropTypes.number.isRequired,
                rotationCenterX: PropTypes.number.isRequired,
                rotationCenterY: PropTypes.number.isRequired
            }),
            name: PropTypes.string.isRequired,
            order: PropTypes.number.isRequired
        })
    }),
    stageSize: PropTypes.oneOf(Object.keys(STAGE_DISPLAY_SIZES)).isRequired
};

export default injectIntl(connect(state => ({dragging: state.scratchGui.assetDrag.dragging}))(SpriteSelectorComponent));
