const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('cinderNativeStage', {
    onFrame(callback) {
        const listener = (_event, frame) => callback(frame);
        ipcRenderer.on('native-preview-frame', listener);
        return () => ipcRenderer.removeListener('native-preview-frame', listener);
    },
    onStatus(callback) {
        const listener = (_event, message) => callback(message);
        ipcRenderer.on('native-preview-status', listener);
        return () => ipcRenderer.removeListener('native-preview-status', listener);
    },
    notifyReady() {
        ipcRenderer.send('native-preview-ready');
    }
});
