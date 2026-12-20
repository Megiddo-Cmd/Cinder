import React from 'react';
import PropTypes from 'prop-types';
import bindAll from 'lodash.bindall';
import {defineMessages, injectIntl, intlShape} from 'react-intl';
import BackpackComponent from '../components/backpack/backpack.jsx';
import {
    getBackpackContents,
    saveBackpackObject,
    deleteBackpackObject,
    updateBackpackObject,
    soundPayload,
    costumePayload,
    spritePayload,
    codePayload,
    LOCAL_API
} from '../lib/backpack-api';
import DragConstants from '../lib/drag-constants';
import DropAreaHOC from '../lib/drop-area-hoc.jsx';

import {connect} from 'react-redux';
import storage from '../lib/storage';
import VM from 'scratch-vm';

const dragTypes = [DragConstants.COSTUME, DragConstants.SOUND, DragConstants.SPRITE];
const DroppableBackpack = DropAreaHOC(dragTypes)(BackpackComponent);

const messages = defineMessages({
    rename: {
        defaultMessage: 'New name:',
        description: 'Renaming a backpack item',
        id: 'tw.backpack.rename'
    }
});

class Backpack extends React.Component {
    constructor (props) {
        super(props);
        bindAll(this, [
            'handleDrop',
            'handleToggle',
            'handleSelectPanel',
            'handleConsoleWrite',
            'handleConsoleResizeStart',
            'handleConsoleResizeMove',
            'handleConsoleResizeEnd',
            'handleConsoleResizeBy',
            'handleDelete',
            'handleRename',
            'getBackpackAssetURL',
            'getContents',
            'handleMouseEnter',
            'handleMouseLeave',
            'handleBlockDragEnd',
            'handleBlockDragUpdate',
            'handleMore'
        ]);
        this.state = {
            // While the DroppableHOC manages drop interactions for asset tiles,
            // we still need to micromanage drops coming from the block workspace.
            // TODO this may be refactorable with the share-the-love logic in SpriteSelectorItem
            blockDragOutsideWorkspace: false,
            blockDragOverBackpack: false,
            error: false,
            itemsPerPage: 20,
            moreToLoad: false,
            loading: false,
            expanded: false,
            activePanel: props.graphicsEnabled ? 'console' : 'backpack',
            consoleHeight: 220,
            hasUnreadConsole: false,
            contents: []
        };

        // If a host is given, add it as a web source to the storage module
        // TODO remove the hacky flag that prevents double adding
        if (props.host && !storage._hasAddedBackpackSource && props.host !== LOCAL_API) {
            storage.addWebSource(
                [storage.AssetType.ImageVector, storage.AssetType.ImageBitmap, storage.AssetType.Sound],
                this.getBackpackAssetURL
            );
            storage._hasAddedBackpackSource = true;
        }
    }
    componentDidMount () {
        this.props.vm.addListener('BLOCK_DRAG_END', this.handleBlockDragEnd);
        this.props.vm.addListener('BLOCK_DRAG_UPDATE', this.handleBlockDragUpdate);
        if (this.props.vm.runtime) {
            this.props.vm.runtime.on('CINDER_CONSOLE_WRITE', this.handleConsoleWrite);
        }
    }
    componentDidUpdate (prevProps) {
        if (!prevProps.graphicsEnabled && this.props.graphicsEnabled) {
            const wasExpanded = this.state.expanded;
            this.setState({
                activePanel: 'console',
                expanded: false
            }, () => {
                if (wasExpanded) {
                    window.dispatchEvent(new Event('resize'));
                }
            });
        } else if (prevProps.graphicsEnabled && !this.props.graphicsEnabled) {
            this.setState(prevState => ({
                activePanel: 'backpack',
                expanded: prevState.activePanel === 'console' ? false : prevState.expanded,
                hasUnreadConsole: false
            }));
        }
    }
    componentWillUnmount () {
        this.handleConsoleResizeEnd();
        this.props.vm.removeListener('BLOCK_DRAG_END', this.handleBlockDragEnd);
        this.props.vm.removeListener('BLOCK_DRAG_UPDATE', this.handleBlockDragUpdate);
        if (this.props.vm.runtime) {
            this.props.vm.runtime.removeListener('CINDER_CONSOLE_WRITE', this.handleConsoleWrite);
        }
    }
    handleConsoleWrite (text) {
        if (text === '') {
            this.setState({hasUnreadConsole: false});
            return;
        }
        if (!text) return;
        const isViewingConsole = this.state.expanded && this.state.activePanel === 'console';
        if (!isViewingConsole && !this.state.hasUnreadConsole) {
            this.setState({hasUnreadConsole: true});
        }
    }
    handleConsoleResizeStart (event) {
        event.preventDefault();
        this.consoleResizeStart = {
            y: event.clientY,
            height: this.state.consoleHeight
        };
        document.addEventListener('mousemove', this.handleConsoleResizeMove);
        document.addEventListener('mouseup', this.handleConsoleResizeEnd);
    }
    handleConsoleResizeMove (event) {
        if (!this.consoleResizeStart) return;
        const maxHeight = Math.min(640, Math.floor(window.innerHeight * 0.7));
        const height = Math.max(120, Math.min(
            maxHeight,
            this.consoleResizeStart.height + this.consoleResizeStart.y - event.clientY
        ));
        this.setState({consoleHeight: height});
    }
    handleConsoleResizeEnd () {
        if (!this.consoleResizeStart) return;
        this.consoleResizeStart = null;
        document.removeEventListener('mousemove', this.handleConsoleResizeMove);
        document.removeEventListener('mouseup', this.handleConsoleResizeEnd);
        window.dispatchEvent(new Event('resize'));
    }
    handleConsoleResizeBy (amount) {
        const maxHeight = Math.min(640, Math.floor(window.innerHeight * 0.7));
        this.setState(prevState => ({
            consoleHeight: Math.max(120, Math.min(maxHeight, prevState.consoleHeight + amount))
        }), () => window.dispatchEvent(new Event('resize')));
    }
    getBackpackAssetURL (asset) {
        return `${this.props.host}/${asset.assetId}.${asset.dataFormat}`;
    }
    handleToggle () {
        const newState = !this.state.expanded;
        this.setState({expanded: newState, contents: []}, () => {
            // Emit resize on window to get blocks to resize
            window.dispatchEvent(new Event('resize'));
        });
        if (newState) {
            this.getContents();
        }
    }
    handleSelectPanel (panel) {
        if (panel === 'backpack' && !this.props.host) {
            return;
        }
        if (panel === this.state.activePanel) {
            if (panel === 'backpack') {
                this.handleToggle();
                return;
            }
            const nextExpanded = !this.state.expanded;
            this.setState(prevState => ({
                expanded: nextExpanded,
                hasUnreadConsole: nextExpanded ? false : prevState.hasUnreadConsole
            }), () => {
                window.dispatchEvent(new Event('resize'));
            });
            return;
        }
        this.setState(prevState => ({
            activePanel: panel,
            expanded: true,
            contents: panel === 'backpack' ? [] : prevState.contents,
            hasUnreadConsole: panel === 'console' ? false : prevState.hasUnreadConsole
        }), () => {
            window.dispatchEvent(new Event('resize'));
            if (panel === 'backpack') {
                this.getContents();
            }
        });
    }
    handleError (error) {
        this.setState({
            error: `${error}`,
            loading: false
        });
        // Log error to console and make the Promise reject.
        throw error;
    }
    handleDrop (dragInfo) {
        let payloader = null;
        let presaveAsset = null;
        switch (dragInfo.dragType) {
        case DragConstants.COSTUME:
            payloader = costumePayload;
            presaveAsset = dragInfo.payload.asset;
            break;
        case DragConstants.SOUND:
            payloader = soundPayload;
            presaveAsset = dragInfo.payload.asset;
            break;
        case DragConstants.SPRITE:
            payloader = spritePayload;
            break;
        case DragConstants.CODE:
            payloader = codePayload;
            break;
        }
        if (!payloader) return;

        // Creating the payload is async, so set loading before starting
        this.setState({loading: true}, async () => {
            try {
                const payload = await payloader(dragInfo.payload, this.props.vm);
                // Force the asset to save to the asset server before storing in backpack
                // Ensures any asset present in the backpack is also on the asset server
                if (presaveAsset && !presaveAsset.clean && !this.props.host === LOCAL_API) {
                    await storage.store(
                        presaveAsset.assetType,
                        presaveAsset.dataFormat,
                        presaveAsset.data,
                        presaveAsset.assetId
                    );
                }
                const item = await saveBackpackObject({
                    host: this.props.host,
                    token: this.props.token,
                    username: this.props.username,
                    ...payload
                });
                this.setState({
                    loading: false,
                    contents: [item].concat(this.state.contents)
                });
            } catch (error) {
                this.handleError(error);
            }
        });
    }
    handleDelete (id) {
        this.setState({loading: true}, () => {
            deleteBackpackObject({
                host: this.props.host,
                token: this.props.token,
                username: this.props.username,
                id: id
            })
                .then(() => {
                    this.setState({
                        loading: false,
                        contents: this.state.contents.filter(o => o.id !== id)
                    });
                })
                .catch(error => {
                    this.handleError(error);
                });
        });
    }
    findItemById (id) {
        return this.state.contents.find(i => i.id === id);
    }
    async handleRename (id) {
        const item = this.findItemById(id);
        // prompt() returns Promise in desktop app
        const newName = await prompt(this.props.intl.formatMessage(messages.rename), item.name);
        if (!newName) {
            return;
        }
        this.setState({loading: true}, () => {
            updateBackpackObject({
                host: this.props.host,
                ...item,
                name: newName
            })
                .then(newItem => {
                    this.setState({
                        loading: false,
                        contents: this.state.contents.map(i => (i === item ? newItem : i))
                    });
                })
                .catch(error => {
                    this.handleError(error);
                });
        });
    }
    getContents () {
        if ((this.props.token && this.props.username) || this.props.host === LOCAL_API) {
            this.setState({loading: true, error: false}, () => {
                getBackpackContents({
                    host: this.props.host,
                    token: this.props.token,
                    username: this.props.username,
                    offset: this.state.contents.length,
                    limit: this.state.itemsPerPage
                })
                    .then(contents => {
                        this.setState({
                            contents: this.state.contents.concat(contents),
                            moreToLoad: contents.length === this.state.itemsPerPage,
                            loading: false
                        });
                    })
                    .catch(error => {
                        this.handleError(error);
                    });
            });
        }
    }
    handleBlockDragUpdate (isOutsideWorkspace) {
        this.setState({
            blockDragOutsideWorkspace: isOutsideWorkspace
        });
    }
    handleMouseEnter () {
        if (this.state.blockDragOutsideWorkspace) {
            this.setState({
                blockDragOverBackpack: true
            });
        }
    }
    handleMouseLeave () {
        this.setState({
            blockDragOverBackpack: false
        });
    }
    handleBlockDragEnd (blocks, topBlockId) {
        if (this.state.blockDragOverBackpack) {
            this.handleDrop({
                dragType: DragConstants.CODE,
                payload: {
                    blockObjects: this.props.vm.exportStandaloneBlocks(blocks),
                    topBlockId: topBlockId
                }
            });
        }
        this.setState({
            blockDragOverBackpack: false,
            blockDragOutsideWorkspace: false
        });
    }
    handleMore () {
        this.getContents();
    }
    render () {
        return (
            <DroppableBackpack
                activePanel={this.state.activePanel}
                backpackVisible={this.props.backpackVisible}
                blockDragOver={this.state.blockDragOverBackpack}
                contents={this.state.contents}
                error={this.state.error}
                expanded={this.state.expanded}
                graphicsEnabled={this.props.graphicsEnabled}
                consoleHeight={this.state.consoleHeight}
                hasUnreadConsole={this.state.hasUnreadConsole}
                loading={this.state.loading}
                showMore={this.state.moreToLoad}
                vm={this.props.vm}
                onDelete={this.handleDelete}
                onRename={this.handleRename}
                onDrop={this.handleDrop}
                onMore={this.handleMore}
                onMouseEnter={this.handleMouseEnter}
                onMouseLeave={this.handleMouseLeave}
                onSelectPanel={this.handleSelectPanel}
                onConsoleResizeStart={this.handleConsoleResizeStart}
                onConsoleResizeBy={this.handleConsoleResizeBy}
                onToggle={this.props.host ? this.handleToggle : null}
            />
        );
    }
}

Backpack.propTypes = {
    backpackVisible: PropTypes.bool,
    graphicsEnabled: PropTypes.bool,
    intl: intlShape,
    host: PropTypes.string,
    token: PropTypes.string,
    username: PropTypes.string,
    vm: PropTypes.instanceOf(VM)
};

Backpack.defaultProps = {
    backpackVisible: true,
    graphicsEnabled: false
};

const getTokenAndUsername = state => {
    // Look for the session state provided by scratch-www
    if (state.session && state.session.session && state.session.session.user) {
        return {
            token: state.session.session.user.token,
            username: state.session.session.user.username
        };
    }
    // Otherwise try to pull testing params out of the URL, or return nulls
    // TODO a hack for testing the backpack
    const tokenMatches = window.location.href.match(/[?&]token=([^&]*)&?/);
    const usernameMatches = window.location.href.match(/[?&]username=([^&]*)&?/);
    return {
        token: tokenMatches ? tokenMatches[1] : null,
        username: usernameMatches ? usernameMatches[1] : null
    };
};

const mapStateToProps = state => Object.assign(
    {
        dragInfo: state.scratchGui.assetDrag,
        vm: state.scratchGui.vm,
        blockDrag: state.scratchGui.blockDrag
    },
    getTokenAndUsername(state)
);

const mapDispatchToProps = () => ({});

export default injectIntl(connect(mapStateToProps, mapDispatchToProps)(Backpack));
