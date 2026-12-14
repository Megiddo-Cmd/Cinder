const canvas = document.getElementById('stage');
const context = canvas.getContext('2d', {alpha: false});
const status = document.getElementById('status');

window.cinderNativeStage.onFrame(frame => {
    if (frame.width !== canvas.width || frame.height !== canvas.height) {
        status.textContent = `Unexpected native frame size: ${frame.width}x${frame.height}`;
        return;
    }
    const rgba = new Uint8ClampedArray(frame.rgba);
    context.putImageData(new ImageData(rgba, frame.width, frame.height), 0, 0);
    status.textContent = frame.diagnostics || 'Rendered by the native C runtime';
});

window.cinderNativeStage.onStatus(message => {
    status.textContent = message;
});
window.cinderNativeStage.notifyReady();
