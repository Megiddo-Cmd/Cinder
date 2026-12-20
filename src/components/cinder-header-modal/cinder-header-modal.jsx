import React, {useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {FormattedMessage} from 'react-intl';
import Modal from '../../containers/modal.jsx';
import {parseCustomHeaderSafe} from '../../lib/cinder-custom-headers';
import styles from './cinder-header-modal.css';

const CinderHeaderModal = ({
    headers,
    onClose,
    onSaveHeaders
}) => {
    const [items, setItems] = useState(headers || []);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [newName, setNewName] = useState('');

    useEffect(() => {
        setItems(headers || []);
        setSelectedIdx(0);
    }, [headers]);

    const current = items[selectedIdx] || null;
    const currentParsed = current ? parseCustomHeaderSafe(current.filename, current.content) : null;

    const handleUploadFiles = e => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        Promise.all(files.map(file => new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve({
                filename: file.name,
                content: String(reader.result || '')
            });
            reader.readAsText(file);
        }))).then(loaded => {
            setItems(prev => {
                const next = [...prev];
                for (const item of loaded) {
                    const existingIdx = next.findIndex(h => h.filename === item.filename);
                    if (existingIdx >= 0) {
                        next[existingIdx] = item;
                    } else {
                        next.push(item);
                    }
                }
                setSelectedIdx(next.length - 1);
                return next;
            });
        });
        e.target.value = '';
    };

    const handleCreate = () => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        const filename = /\.(h|hpp)$/i.test(trimmed) ? trimmed : `${trimmed}.h`;
        const guard = filename.toUpperCase().replace(/[^A-Z0-9]/g, '_');
        const template = `#ifndef ${guard}\n#define ${guard}\n\n#define CUSTOM_VAL 100\n\n#endif\n`;
        const next = [...items, {filename, content: template}];
        setItems(next);
        setSelectedIdx(next.length - 1);
        setNewName('');
    };

    const handleContentChange = e => {
        const val = e.target.value;
        setItems(prev => prev.map((item, idx) => (idx === selectedIdx ? {...item, content: val} : item)));
    };

    const handleDelete = idx => {
        setItems(prev => prev.filter((_, i) => i !== idx));
        setSelectedIdx(0);
    };

    const handleApply = () => {
        onSaveHeaders(items);
        onClose();
    };

    return (
        <Modal
            className={styles.modalContent}
            contentLabel="Custom Headers (.h)"
            id="cinderHeaderModal"
            onRequestClose={onClose}
        >
            <div className={styles.body}>
                <div className={styles.toolbar}>
                    <label className={styles.uploadLabel}>
                        <FormattedMessage
                            defaultMessage="Upload .h"
                            description="Upload C header file"
                            id="cinder.headers.upload"
                        />
                        <input
                            accept=".h,.hpp"
                            className={styles.hiddenInput}
                            multiple
                            type="file"
                            onChange={handleUploadFiles}
                        />
                    </label>
                    <input
                        className={styles.nameInput}
                        placeholder="my_header.h"
                        type="text"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                    />
                    <button
                        className={styles.actionButton}
                        type="button"
                        onClick={handleCreate}
                    >
                        <FormattedMessage
                            defaultMessage="New .h"
                            description="Create new C header file"
                            id="cinder.headers.create"
                        />
                    </button>
                </div>
                <div className={styles.split}>
                    <div className={styles.fileList}>
                        {items.length === 0 ? (
                            <div className={styles.empty}>
                                <FormattedMessage
                                    defaultMessage="No custom headers"
                                    description="Empty custom headers list"
                                    id="cinder.headers.empty"
                                />
                            </div>
                        ) : items.map((item, idx) => (
                            <div
                                className={`${styles.fileItem} ${idx === selectedIdx ? styles.fileItemActive : ''}`}
                                key={item.filename}
                                onClick={() => setSelectedIdx(idx)}
                            >
                                <span>{item.filename}</span>
                                <button
                                    className={styles.deleteButton}
                                    type="button"
                                    onClick={ev => {
                                        ev.stopPropagation();
                                        handleDelete(idx);
                                    }}
                                >
                                    {'×'}
                                </button>
                            </div>
                        ))}
                    </div>
                    <textarea
                        className={styles.editor}
                        disabled={!current}
                        spellCheck={false}
                        value={current ? current.content : ''}
                        onChange={handleContentChange}
                    />
                </div>
                <div className={styles.footer}>
                    <div className={styles.statusInfo}>
                        {currentParsed ? (
                            currentParsed.error ? (
                                <span className={styles.parseWarning}>
                                    {currentParsed.error}
                                </span>
                            ) : (
                                <span>
                                    {`#define: ${currentParsed.defines.length} · struct: ${currentParsed.structs.length} · fn: ${currentParsed.functions.length}`}
                                </span>
                            )
                        ) : null}
                    </div>
                    <button
                        className={styles.primaryButton}
                        type="button"
                        onClick={handleApply}
                    >
                        <FormattedMessage
                            defaultMessage="Save & Apply (-I/workspace)"
                            description="Save custom headers to MemFS and toolbox"
                            id="cinder.headers.apply"
                        />
                    </button>
                </div>
            </div>
        </Modal>
    );
};

CinderHeaderModal.propTypes = {
    headers: PropTypes.arrayOf(PropTypes.shape({
        filename: PropTypes.string.isRequired,
        content: PropTypes.string.isRequired
    })),
    onClose: PropTypes.func.isRequired,
    onSaveHeaders: PropTypes.func.isRequired
};

CinderHeaderModal.defaultProps = {
    headers: []
};

export default CinderHeaderModal;
