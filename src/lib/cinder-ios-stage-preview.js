export const isIOSAppProjectConfig = config => Boolean(
    config && config.type === 'xcode' && config.xcodeTargetType === 'ios-app'
);

export const mountIOSStagePreview = (runtime, host, createPreview) => {
    let renderer;
    let active = true;
    try {
        renderer = createPreview(runtime);
    } catch {
        return () => {};
    }

    Promise.resolve().then(() => renderer.renderProject()).then(() => {
        if (!active) return;
        const canvas = renderer.surface && renderer.surface.canvas;
        if (canvas) host.appendChild(canvas);
    }).catch(() => {
        // A failed or unavailable preview should not affect the editor VM or stage.
    });

    return () => {
        active = false;
        renderer.disposePreview();
        while (host.firstChild) host.removeChild(host.firstChild);
    };
};
