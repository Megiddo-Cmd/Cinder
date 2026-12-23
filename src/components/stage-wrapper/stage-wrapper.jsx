import PropTypes from 'prop-types';
import React, {useCallback, useEffect, useState} from 'react';
import classNames from 'classnames';
import {FormattedMessage} from 'react-intl';
import VM from 'scratch-vm';

import Box from '../box/box.jsx';
import {STAGE_DISPLAY_SIZES} from '../../lib/layout-constants.js';
import StageHeader from '../../containers/stage-header.jsx';
import Stage from '../../containers/stage.jsx';
import Loader from '../loader/loader.jsx';
import IOSStageSimulator from './ios-stage-simulator.jsx';
import {useCinderGraphicsFrame} from '../../lib/use-cinder-graphics';
import {DEFAULT_STAGE_DISPLAY} from '../../lib/cinder-stage-management';
import {isIOSAppProjectConfig} from '../../lib/cinder-ios-stage-preview';
import emberMascot from '../../lib/default-project/cinder-ember.svg';

import styles from './stage-wrapper.css';

const StageWrapperComponent = function (props) {
    const {
        isEmbedded,
        isFullScreen,
        isRtl,
        isRendererSupported,
        graphicsEnabled,
        loading,
        stageSize,
        vm
    } = props;
    const hasGraphicsFrame = useCinderGraphicsFrame(vm);
    const [displaySettings, setDisplaySettings] = useState(DEFAULT_STAGE_DISPLAY);
    const [graphicsSize, setGraphicsSize] = useState(null);
    const runtime = vm.runtime;
    const [projectConfigState, setProjectConfigState] = useState(() => ({
        runtime,
        config: runtime.cinderProjectConfig
    }));
    useEffect(() => {
        const handleProjectConfigChanged = config => {
            setProjectConfigState({runtime, config: config || runtime.cinderProjectConfig});
        };
        runtime.on('CINDER_PROJECT_CONFIG_CHANGED', handleProjectConfigChanged);
        handleProjectConfigChanged(runtime.cinderProjectConfig);
        return () => runtime.removeListener('CINDER_PROJECT_CONFIG_CHANGED', handleProjectConfigChanged);
    }, [runtime]);
    const projectConfig = projectConfigState.runtime === runtime ?
        projectConfigState.config : runtime.cinderProjectConfig;
    const isIOSSimulator = isIOSAppProjectConfig(projectConfig);
    const onGraphicsSizeChange = useCallback(size => {
        setGraphicsSize(previous => (previous && size && previous.width === size.width &&
            previous.height === size.height ? previous : size));
    }, []);

    return (
        <Box
            className={classNames(
                styles.stageWrapper,
                {
                    [styles.iosSimulatorActive]: isIOSSimulator,
                    [styles.embedded]: isEmbedded,
                    [styles.fullScreen]: isFullScreen,
                    [styles.loading]: loading,
                    [styles.offsetControls]: !(isEmbedded || isFullScreen)
                }
            )}
            dir={isRtl ? 'rtl' : 'ltr'}
        >
            <Box className={styles.stageMenuWrapper}>
                <StageHeader
                    displaySettings={displaySettings}
                    graphicsSize={hasGraphicsFrame ? graphicsSize : null}
                    graphicsEnabled={graphicsEnabled}
                    stageSize={stageSize}
                    vm={vm}
                    onDisplaySettingsChange={setDisplaySettings}
                />
            </Box>
            <Box className={styles.stageCanvasWrapper}>
                {isIOSSimulator ? (
                    <IOSStageSimulator vm={vm} />
                ) : isRendererSupported ? (
                    <Stage
                        displaySettings={displaySettings}
                        graphicsSize={hasGraphicsFrame ? graphicsSize : null}
                        stageSize={stageSize}
                        vm={vm}
                        onGraphicsSizeChange={onGraphicsSizeChange}
                    />
                ) : null}
                {!isIOSSimulator && !graphicsEnabled ? (
                    <div className={styles.graphicsUnavailable}>
                        <FormattedMessage
                            defaultMessage="Graphics unavailable — load a graphics extension from the Extensions tab."
                            description="Stage status shown when no Cinder graphics extension is loaded"
                            id="cinder.graphics.unavailable"
                        />
                    </div>
                ) : null}
                {!isIOSSimulator && graphicsEnabled && !hasGraphicsFrame && !isRendererSupported ? (
                    <div className={styles.graphicsPlaceholder}>
                        <img
                            alt=""
                            className={styles.graphicsMascot}
                            draggable={false}
                            src={emberMascot}
                        />
                        <p>
                            <FormattedMessage
                                defaultMessage="Press Run to start the graphics window."
                                description="Placeholder message shown before starting a graphics project"
                                id="cinder.graphics.placeholder"
                            />
                        </p>
                    </div>
                ) : null}
            </Box>
            {loading ? (
                <Loader isFullScreen={isFullScreen} />
            ) : null}
        </Box>
    );
};

StageWrapperComponent.propTypes = {
    graphicsEnabled: PropTypes.bool,
    isEmbedded: PropTypes.bool,
    isFullScreen: PropTypes.bool,
    isRendererSupported: PropTypes.bool.isRequired,
    isRtl: PropTypes.bool.isRequired,
    loading: PropTypes.bool,
    stageSize: PropTypes.oneOf(Object.keys(STAGE_DISPLAY_SIZES)).isRequired,
    vm: PropTypes.instanceOf(VM).isRequired
};

export default StageWrapperComponent;
