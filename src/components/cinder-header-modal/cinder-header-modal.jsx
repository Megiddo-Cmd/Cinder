import React, {useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {FormattedMessage} from 'react-intl';
import Modal from '../../containers/modal.jsx';
import {parseCustomHeaderSafe} from '../../lib/cinder-custom-headers';
import styles from './cinder-header-modal.css';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 50;
const isHeaderFile = filename => /\.(h|hpp)$/i.test(filename);
const isObjCSourceFile = filename => /\.m$/i.test(filename);
const safeFilename = (filename, language) => (
    /^[A-Za-z0-9_.-]+\.(?:h|hpp|m)$/i.test(filename) &&
    filename !== '.' && filename !== '..' &&
    (!isObjCSourceFile(filename) || language === 'objc')
);

const CinderHeaderModal = ({headers, language, onClose, onSaveHeaders}) => {
    const isSwift = language === 'swift';
    const isObjectiveC = language === 'objc';
    const title = isSwift ? 'Swift 모듈' : isObjectiveC ? 'Objective-C 헤더 및 소스' : 'C/C++ 헤더';
    const [items, setItems] = useState(headers || []);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [newName, setNewName] = useState('');
    const [fileError, setFileError] = useState('');

    useEffect(() => {
        setItems(headers || []);
        setSelectedIdx(0);
        setFileError('');
    }, [headers]);

    const current = items[selectedIdx] || null;
    const currentParsed = current && isHeaderFile(current.filename) ?
        parseCustomHeaderSafe(current.filename, current.content) : null;

    const handleUploadFiles = event => {
        const files = Array.from(event.target.files || []);
        event.target.value = '';
        if (!files.length) return;
        const invalid = files.find(file => !safeFilename(file.name, language));
        if (invalid) {
            setFileError(`지원하지 않는 파일 형식입니다: ${invalid.name}`);
            return;
        }
        if (files.some(file => file.size > MAX_FILE_BYTES)) {
            setFileError('파일 하나당 최대 크기는 2 MB입니다.');
            return;
        }
        if (items.length + files.length > MAX_FILES) {
            setFileError(`파일은 최대 ${MAX_FILES}개까지 관리할 수 있습니다.`);
            return;
        }
        setFileError('');
        Promise.all(files.map(file => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve({filename: file.name, content: String(reader.result || '')});
            reader.onerror = () => reject(new Error(`파일을 읽을 수 없습니다: ${file.name}`));
            reader.readAsText(file);
        }))).then(loaded => {
            const totalSize = [...items, ...loaded].reduce((sum, file) => sum + file.content.length * 2, 0);
            if (totalSize > MAX_TOTAL_BYTES) {
                setFileError('관리 중인 파일의 총 크기는 20 MB를 넘을 수 없습니다.');
                return;
            }
            setItems(previous => {
                const next = [...previous];
                for (const item of loaded) {
                    const existingIdx = next.findIndex(file => file.filename.toLowerCase() === item.filename.toLowerCase());
                    if (existingIdx >= 0) next[existingIdx] = item;
                    else next.push(item);
                }
                setSelectedIdx(next.findIndex(file => file.filename.toLowerCase() === loaded[loaded.length - 1].filename.toLowerCase()));
                return next;
            });
        }).catch(error => setFileError(error.message || '파일을 읽는 중 오류가 발생했습니다.'));
    };

    const handleCreate = () => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        const filename = /\.(h|hpp|m)$/i.test(trimmed) ? trimmed : `${trimmed}${isObjectiveC ? '.m' : '.h'}`;
        if (!safeFilename(filename, language)) {
            setFileError('파일명은 영문자·숫자·점·하이픈·밑줄과 .h/.hpp 또는 Objective-C의 .m만 사용할 수 있습니다.');
            return;
        }
        if (items.some(file => file.filename.toLowerCase() === filename.toLowerCase())) {
            setFileError(`이미 존재하는 파일입니다: ${filename}`);
            return;
        }
        if (items.length >= MAX_FILES) {
            setFileError(`파일은 최대 ${MAX_FILES}개까지 관리할 수 있습니다.`);
            return;
        }
        const content = isObjCSourceFile(filename) ?
            '#import <Foundation/Foundation.h>\n\n// Add Objective-C implementation code here.\n' :
            `#ifndef ${filename.toUpperCase().replace(/[^A-Z0-9]/g, '_')}\n#define ${filename.toUpperCase().replace(/[^A-Z0-9]/g, '_')}\n\n#define CUSTOM_VAL 100\n\n#endif\n`;
        const next = [...items, {filename, content}];
        setItems(next);
        setSelectedIdx(next.length - 1);
        setNewName('');
        setFileError('');
    };

    const handleContentChange = event => {
        const content = event.target.value;
        if (content.length * 2 > MAX_FILE_BYTES) {
            setFileError('파일 내용은 2 MB를 넘을 수 없습니다.');
            return;
        }
        const previousSize = current ? current.content.length * 2 : 0;
        const totalSize = items.reduce((sum, file) => sum + file.content.length * 2, 0) - previousSize + content.length * 2;
        if (totalSize > MAX_TOTAL_BYTES) {
            setFileError('관리 중인 파일의 총 크기는 20 MB를 넘을 수 없습니다.');
            return;
        }
        setFileError('');
        setItems(previous => previous.map((item, index) => (index === selectedIdx ? {...item, content} : item)));
    };

    const handleDelete = index => {
        setItems(previous => previous.filter((_, itemIndex) => itemIndex !== index));
        setSelectedIdx(Math.max(0, Math.min(selectedIdx, items.length - 2)));
        setFileError('');
    };

    const handleApply = () => {
        if (items.length > MAX_FILES || items.reduce((sum, file) => sum + file.content.length * 2, 0) > MAX_TOTAL_BYTES) {
            setFileError('파일 수 또는 총 크기 제한을 초과했습니다. 파일은 최대 50개, 총 20 MB까지 적용할 수 있습니다.');
            return;
        }
        if (items.some(file => !safeFilename(file.filename, language))) {
            setFileError('현재 언어와 호환되지 않는 파일이 있습니다. Objective-C .m 파일은 Objective-C 모드에서만 적용할 수 있습니다.');
            return;
        }
        onSaveHeaders(items);
        onClose();
    };

    return (
        <Modal
            className={styles.modalContent}
            contentLabel={title}
            id="cinderHeaderModal"
            onRequestClose={onClose}
        >
            <div className={styles.body}>
                <div className={styles.toolbar}>
                    {isSwift ? (
                        <div className={styles.swiftNotice}>
                            {'SwiftUI, UIKit, Foundation 등의 모듈은 기본 “불러오기” 블록에서 지정하세요. 이 파일 관리자는 C/Objective-C 호환 파일용입니다.'}
                        </div>
                    ) : (
                        <>
                            <label className={styles.uploadLabel}>
                                {isObjectiveC ? '파일 업로드 (.h, .hpp, .m)' : '헤더 업로드 (.h, .hpp)'}
                                <input
                                    accept={isObjectiveC ? '.h,.hpp,.m' : '.h,.hpp'}
                                    className={styles.hiddenInput}
                                    multiple
                                    type="file"
                                    onChange={handleUploadFiles}
                                />
                            </label>
                            <input
                                className={styles.nameInput}
                                placeholder={isObjectiveC ? 'MyClass.m 또는 MyHeader.h' : 'my_header.h'}
                                type="text"
                                value={newName}
                                onChange={event => setNewName(event.target.value)}
                            />
                            <button
                                className={styles.actionButton}
                                type="button"
                                onClick={handleCreate}
                            >
                                {isObjectiveC ? '새 .m 만들기' : '새 .h 만들기'}
                            </button>
                        </>
                    )}
                </div>
                <div className={styles.split}>
                    <div className={styles.fileList}>
                        {items.length === 0 ? (
                            <div className={styles.empty}>{'관리 중인 파일이 없습니다.'}</div>
                        ) : items.map((item, index) => (
                            <div className={styles.fileRow} key={item.filename}>
                                <button
                                    aria-pressed={index === selectedIdx}
                                    className={`${styles.fileItem} ${index === selectedIdx ? styles.fileItemActive : ''}`}
                                    type="button"
                                    onClick={() => setSelectedIdx(index)}
                                >
                                    <span className={styles.fileName}>{item.filename}</span>
                                    <span className={styles.fileType}>{isObjCSourceFile(item.filename) ? 'Objective-C source' : 'Header'}</span>
                                </button>
                                <button
                                    aria-label={`${item.filename} 삭제`}
                                    className={styles.deleteButton}
                                    type="button"
                                    onClick={() => handleDelete(index)}
                                >
                                    {'×'}
                                </button>
                            </div>
                        ))}
                    </div>
                    <textarea
                        aria-label={current ? `편집: ${current.filename}` : '파일 편집기'}
                        className={styles.editor}
                        disabled={!current}
                        spellCheck={false}
                        value={current ? current.content : ''}
                        onChange={handleContentChange}
                    />
                </div>
                <div className={styles.footer}>
                    <div className={styles.statusInfo}>
                        {fileError ? <span className={styles.parseWarning}>{fileError}</span> : null}
                        {!fileError && currentParsed ? (
                            currentParsed.error ? (
                                <span className={styles.parseWarning}>{currentParsed.error}</span>
                            ) : (
                                <span>{`#define: ${currentParsed.defines.length} · struct: ${currentParsed.structs.length} · fn: ${currentParsed.functions.length}`}</span>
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
                            description="Save custom headers and Objective-C sources"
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
    language: PropTypes.oneOf(['c', 'cpp', 'objc', 'swift']),
    onClose: PropTypes.func.isRequired,
    onSaveHeaders: PropTypes.func.isRequired
};

CinderHeaderModal.defaultProps = {
    headers: [],
    language: 'c'
};

export default CinderHeaderModal;
