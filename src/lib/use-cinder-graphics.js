import {useEffect, useState} from 'react';

export const useCinderGraphics = vm => {
    const [enabled, setEnabled] = useState(Boolean(vm && vm.runtime.cinderGraphicsEnabled));
    useEffect(() => {
        if (!vm) return undefined;
        const update = () => setEnabled(Boolean(vm.runtime.cinderGraphicsEnabled));
        update();
        vm.runtime.on('CINDER_EXTENSIONS_CHANGED', update);
        return () => vm.runtime.removeListener('CINDER_EXTENSIONS_CHANGED', update);
    }, [vm]);
    return enabled;
};
