import React, {useEffect, useRef} from 'react';
import CinderGLExtension from '../../../vm/src/extensions/cinder_cindergl/index.js';
import {mountIOSStagePreview} from '../../lib/cinder-ios-stage-preview';

import styles from './stage-wrapper.css';

const IOSStageSimulator = ({vm}) => {
    const canvasHost = useRef(null);

    useEffect(() => {
        const host = canvasHost.current;
        if (!host) return undefined;
        return mountIOSStagePreview(vm.runtime, host, CinderGLExtension.createPreview);
    }, [vm]);

    return (
        <div className={styles.iosSimulator}>
            <div className={styles.iosDeviceFrame} role="img" aria-label="iOS app stage preview">
                <div className={styles.iosDeviceScreen} ref={canvasHost} />
            </div>
        </div>
    );
};

export default IOSStageSimulator;
