import PropTypes from 'prop-types';
import React from 'react';
import classNames from 'classnames';
import {FormattedMessage} from 'react-intl';
import VM from 'scratch-vm';

import Box from '../box/box.jsx';
import {STAGE_DISPLAY_SIZES} from '../../lib/layout-constants.js';
import StageHeader from '../../containers/stage-header.jsx';
import Stage from '../../containers/stage.jsx';
import Loader from '../loader/loader.jsx';
import CinderConsole from '../cinder-console/cinder-console.jsx';
import {useCinderGraphicsFrame} from '../../lib/use-cinder-graphics';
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

    return (
        <Box
            className={classNames(
                styles.stageWrapper,
                {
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
                    stageSize={stageSize}
                    vm={vm}
                />
            </Box>
            <Box className={styles.stageCanvasWrapper}>
                {!graphicsEnabled ? <CinderConsole vm={vm} /> : (
                    <React.Fragment>
                        {isRendererSupported ? (
                            <Stage
                                stageSize={stageSize}
                                vm={vm}
                            />
                        ) : null}
                        {!hasGraphicsFrame && !isRendererSupported ? (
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
                    </React.Fragment>
                )}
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
