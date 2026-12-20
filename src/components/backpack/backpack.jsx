import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import VM from 'scratch-vm';
import {FormattedMessage, defineMessages, injectIntl, intlShape} from 'react-intl';
import DragConstants from '../../lib/drag-constants';
import {ComingSoonTooltip} from '../coming-soon/coming-soon.jsx';
import SpriteSelectorItem from '../../containers/sprite-selector-item.jsx';
import CinderConsole from '../cinder-console/cinder-console.jsx';
import styles from './backpack.css';

// TODO make sprite selector item not require onClick
const noop = () => {};

const dragTypeMap = { // Keys correspond with the backpack-server item types
    costume: DragConstants.BACKPACK_COSTUME,
    sound: DragConstants.BACKPACK_SOUND,
    script: DragConstants.BACKPACK_CODE,
    sprite: DragConstants.BACKPACK_SPRITE
};

const labelMap = defineMessages({
    costume: {
        id: 'gui.backpack.costumeLabel',
        defaultMessage: 'costume',
        description: 'Label for costume backpack item'
    },
    sound: {
        id: 'gui.backpack.soundLabel',
        defaultMessage: 'sound',
        description: 'Label for sound backpack item'
    },
    script: {
        id: 'gui.backpack.scriptLabel',
        defaultMessage: 'script',
        description: 'Label for script backpack item'
    },
    sprite: {
        id: 'gui.backpack.spriteLabel',
        defaultMessage: 'sprite',
        description: 'Label for sprite backpack item'
    }
});

const Backpack = ({
    activePanel,
    backpackVisible,
    blockDragOver,
    containerRef,
    contents,
    dragOver,
    error,
    expanded,
    graphicsEnabled,
    hasUnreadConsole,
    intl,
    loading,
    consoleHeight,
    showMore,
    vm,
    onSelectPanel,
    onConsoleResizeStart,
    onConsoleResizeBy,
    onToggle,
    onDelete,
    onRename,
    onMouseEnter,
    onMouseLeave,
    onMore
}) => {
    const showConsolePanel = graphicsEnabled && activePanel === 'console';
    const handleConsoleTabClick = () => {
        if (onSelectPanel) {
            onSelectPanel('console');
        }
    };
    const handleBackpackTabClick = () => {
        if (onSelectPanel) {
            onSelectPanel('backpack');
        }
    };

    return (
        <div className={styles.backpackContainer}>
            {graphicsEnabled ? (
                <div className={styles.backpackHeaderTabs}>
                    <button
                        className={classNames(styles.backpackTab, {
                            [styles.backpackTabActive]: activePanel === 'console',
                            [styles.backpackTabExpanded]: expanded && activePanel === 'console'
                        })}
                        type="button"
                        onClick={handleConsoleTabClick}
                    >
                        <FormattedMessage
                            defaultMessage=">_ Console"
                            description="Button to open the docked console"
                            id="cinder.console.tabHeader"
                        />
                        {hasUnreadConsole ? (
                            <span className={styles.unreadDot} />
                        ) : null}
                    </button>
                    {backpackVisible ? (
                        <button
                            className={classNames(styles.backpackTab, {
                                [styles.backpackTabActive]: activePanel === 'backpack',
                                [styles.backpackTabExpanded]: expanded && activePanel === 'backpack'
                            })}
                            disabled={!onToggle}
                            type="button"
                            onClick={handleBackpackTabClick}
                        >
                            <FormattedMessage
                                defaultMessage="Backpack"
                                description="Button to open the backpack"
                                id="gui.backpack.header"
                            />
                        </button>
                    ) : null}
                </div>
            ) : (
                <div
                    className={styles.backpackHeader}
                    onClick={onToggle}
                >
                    {onToggle ? (
                        <FormattedMessage
                            defaultMessage="Backpack"
                            description="Button to open the backpack"
                            id="gui.backpack.header"
                        />
                    ) : (
                        <ComingSoonTooltip
                            place="top"
                            tooltipId="backpack-tooltip"
                        >
                            <FormattedMessage
                                defaultMessage="Backpack"
                                description="Button to open the backpack"
                                id="gui.backpack.header"
                            />
                        </ComingSoonTooltip>
                    )}
                </div>
            )}
            {expanded ? (
                showConsolePanel && vm ? (
                    <div
                        className={styles.consoleDrawer}
                        style={{height: consoleHeight}}
                    >
                        <button
                            aria-label="Resize console drawer"
                            aria-orientation="horizontal"
                            className={styles.consoleResizeHandle}
                            onKeyDown={event => {
                                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                                    event.preventDefault();
                                    onConsoleResizeBy(event.key === 'ArrowUp' ? 24 : -24);
                                }
                            }}
                            onMouseDown={onConsoleResizeStart}
                            role="separator"
                            type="button"
                        />
                        <CinderConsole
                            docked
                            vm={vm}
                        />
                    </div>
                ) : (
                    <div
                        className={classNames(styles.backpackList, {
                            [styles.dragOver]: dragOver || blockDragOver
                        })}
                        ref={containerRef}
                        onMouseEnter={onMouseEnter}
                        onMouseLeave={onMouseLeave}
                    >
                        {error !== false ? (
                            <div className={styles.statusMessage}>
                                <FormattedMessage
                                    defaultMessage="Error loading backpack"
                                    description="Error backpack message"
                                    id="gui.backpack.errorBackpack"
                                />
                                <div className={styles.errorMessage}>{error}</div>
                            </div>
                        ) : (
                            loading ? (
                                <div className={styles.statusMessage}>
                                    <FormattedMessage
                                        defaultMessage="Loading..."
                                        description="Loading backpack message"
                                        id="gui.backpack.loadingBackpack"
                                    />
                                </div>
                            ) : (
                                contents.length > 0 ? (
                                    <div className={styles.backpackListInner}>
                                        {contents.map(item => (
                                            <SpriteSelectorItem
                                                className={styles.backpackItem}
                                                costumeURL={item.thumbnailUrl}
                                                details={item.name}
                                                dragPayload={item}
                                                dragType={dragTypeMap[item.type]}
                                                id={item.id}
                                                key={item.id}
                                                name={intl.formatMessage(labelMap[item.type])}
                                                selected={false}
                                                onClick={noop}
                                                onDeleteButtonClick={onDelete}
                                                // Currently, renaming sprites is not supported.
                                                onRenameButtonClick={item.type === 'sprite' ? null : onRename}
                                            />
                                        ))}
                                        {showMore && (
                                            <button
                                                className={styles.more}
                                                onClick={onMore}
                                            >
                                                <FormattedMessage
                                                    defaultMessage="More"
                                                    description="Load more from backpack"
                                                    id="gui.backpack.more"
                                                />
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className={styles.statusMessage}>
                                        <FormattedMessage
                                            defaultMessage="Backpack is empty"
                                            description="Empty backpack message"
                                            id="gui.backpack.emptyBackpack"
                                        />
                                    </div>
                                )
                            )
                        )}
                    </div>
                )
            ) : null}
        </div>
    );
};

Backpack.propTypes = {
    activePanel: PropTypes.oneOf(['backpack', 'console']),
    backpackVisible: PropTypes.bool,
    blockDragOver: PropTypes.bool,
    containerRef: PropTypes.func,
    contents: PropTypes.arrayOf(PropTypes.shape({
        id: PropTypes.string,
        thumbnailUrl: PropTypes.string,
        type: PropTypes.string,
        name: PropTypes.string
    })),
    dragOver: PropTypes.bool,
    error: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
    expanded: PropTypes.bool,
    graphicsEnabled: PropTypes.bool,
    hasUnreadConsole: PropTypes.bool,
    consoleHeight: PropTypes.number,
    intl: intlShape,
    loading: PropTypes.bool,
    onDelete: PropTypes.func,
    onRename: PropTypes.func,
    onMore: PropTypes.func,
    onMouseEnter: PropTypes.func,
    onMouseLeave: PropTypes.func,
    onConsoleResizeBy: PropTypes.func,
    onConsoleResizeStart: PropTypes.func,
    onSelectPanel: PropTypes.func,
    onToggle: PropTypes.func,
    showMore: PropTypes.bool,
    vm: PropTypes.instanceOf(VM)
};

Backpack.defaultProps = {
    activePanel: 'backpack',
    backpackVisible: true,
    blockDragOver: false,
    contents: [],
    dragOver: false,
    expanded: false,
    graphicsEnabled: false,
    hasUnreadConsole: false,
    consoleHeight: 220,
    loading: false,
    showMore: false,
    onMore: null,
    onSelectPanel: null,
    onToggle: null,
    vm: null
};

export default injectIntl(Backpack);
