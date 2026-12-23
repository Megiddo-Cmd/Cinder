import bindAll from 'lodash.bindall';
import PropTypes from 'prop-types';
import React from 'react';
import VM from 'scratch-vm';
import {defineMessages, injectIntl, intlShape} from 'react-intl';
import log from '../lib/log';

import extensionLibraryContent from '../lib/libraries/extensions/index.jsx';
import {filterExtensionsByLanguage} from '../lib/cinder-extension-compatibility';

import LibraryComponent from '../components/library/library.jsx';
import extensionIcon from '../components/action-menu/icon--sprite.svg';

const messages = defineMessages({
    extensionTitle: {
        defaultMessage: 'Choose an Extension',
        description: 'Heading for the extension library',
        id: 'gui.extensionLibrary.chooseAnExtension'
    }
});

const toLibraryItem = extension => {
    if (typeof extension === 'object') {
        return ({
            rawURL: extension.iconURL || extensionIcon,
            ...extension
        });
    }
    return extension;
};

class ExtensionLibrary extends React.PureComponent {
    constructor (props) {
        super(props);
        this.state = {
            language: (props.vm.runtime.cinderProjectConfig && props.vm.runtime.cinderProjectConfig.sourceLanguage) ||
                (props.vm.runtime.cinderXcodePreferences && props.vm.runtime.cinderXcodePreferences.language) || 'c'
        };
        bindAll(this, [
            'handleItemSelect',
            'handleXcodePreferencesChanged',
            'handleProjectConfigChanged'
        ]);
    }
    componentDidMount () {
        this.props.vm.runtime.on('CINDER_XCODE_PREFERENCES_CHANGED', this.handleXcodePreferencesChanged);
        this.props.vm.runtime.on('CINDER_PROJECT_CONFIG_CHANGED', this.handleProjectConfigChanged);
    }
    componentWillUnmount () {
        this.props.vm.runtime.removeListener('CINDER_XCODE_PREFERENCES_CHANGED', this.handleXcodePreferencesChanged);
        this.props.vm.runtime.removeListener('CINDER_PROJECT_CONFIG_CHANGED', this.handleProjectConfigChanged);
    }
    handleXcodePreferencesChanged (preferences) {
        const config = this.props.vm.runtime.cinderProjectConfig;
        const language = (config && config.sourceLanguage) || (preferences && preferences.language) || 'c';
        if (language !== this.state.language) this.setState({language});
    }
    handleProjectConfigChanged (projectConfig) {
        const config = projectConfig || this.props.vm.runtime.cinderProjectConfig;
        const language = (config && config.sourceLanguage) || 'c';
        if (language !== this.state.language) this.setState({language});
    }
    handleItemSelect (item) {
        if (item.href) {
            return;
        }

        const extensionId = item.extensionId;

        if (extensionId === 'custom_extension') {
            this.props.onOpenCustomExtensionModal();
            return;
        }

        if (extensionId === 'procedures_enable_return') {
            this.props.onEnableProcedureReturns();
            this.props.onCategorySelected('myBlocks');
            return;
        }

        const url = item.extensionURL ? item.extensionURL : extensionId;
        if (!item.disabled) {
            if (this.props.vm.extensionManager.isExtensionLoaded(extensionId)) {
                this.props.onCategorySelected(extensionId);
            } else {
                this.props.vm.extensionManager.loadExtensionURL(url)
                    .then(() => {
                        this.props.onCategorySelected(extensionId);
                    })
                    .catch(err => {
                        log.error(err);
                        alert(err);
                    });
            }
        }
    }
    render () {
        const library = filterExtensionsByLanguage(extensionLibraryContent, this.state.language).map(toLibraryItem);

        return (
            <LibraryComponent
                data={library}
                filterable
                persistableKey="extensionId"
                id="extensionLibrary"
                title={this.props.intl.formatMessage(messages.extensionTitle)}
                visible={this.props.visible}
                onItemSelected={this.handleItemSelect}
                onRequestClose={this.props.onRequestClose}
            />
        );
    }
}

ExtensionLibrary.propTypes = {
    intl: intlShape.isRequired,
    onCategorySelected: PropTypes.func,
    onEnableProcedureReturns: PropTypes.func,
    onOpenCustomExtensionModal: PropTypes.func,
    onRequestClose: PropTypes.func,
    visible: PropTypes.bool,
    vm: PropTypes.instanceOf(VM).isRequired
};

export default injectIntl(ExtensionLibrary);
