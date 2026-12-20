import React, {useEffect, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import {FormattedMessage} from 'react-intl';
import styles from './cinder-console.css';

const CinderConsole = ({docked, vm}) => {
    const [output, setOutput] = useState(vm.runtime.cinderConsoleBuffer || '');
    const [pendingInput, setPendingInput] = useState(vm.runtime.cinderPendingInput || null);
    const [inputValue, setInputValue] = useState('');
    const outputRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        const update = text => setOutput(text);
        const onInputRequest = req => {
            setPendingInput(req || null);
            if (req && inputRef.current) {
                setTimeout(() => inputRef.current && inputRef.current.focus(), 0);
            }
        };
        setOutput(vm.runtime.cinderConsoleBuffer || '');
        setPendingInput(vm.runtime.cinderPendingInput || null);
        vm.runtime.on('CINDER_CONSOLE_WRITE', update);
        vm.runtime.on('CINDER_CONSOLE_INPUT_REQUEST', onInputRequest);
        return () => {
            vm.runtime.removeListener('CINDER_CONSOLE_WRITE', update);
            vm.runtime.removeListener('CINDER_CONSOLE_INPUT_REQUEST', onInputRequest);
        };
    }, [vm]);

    useEffect(() => {
        if (outputRef.current) {
            outputRef.current.scrollTop = outputRef.current.scrollHeight;
        }
    }, [output]);

    const handleClear = () => {
        if (typeof vm.runtime.clearCinderConsole === 'function') {
            vm.runtime.clearCinderConsole();
        } else {
            vm.runtime.cinderConsoleBuffer = '';
            vm.runtime.emit('CINDER_CONSOLE_WRITE', '');
        }
    };

    const handleInputSubmit = e => {
        e.preventDefault();
        if (pendingInput && typeof vm.runtime.submitCinderInput === 'function') {
            vm.runtime.submitCinderInput(inputValue);
            setInputValue('');
        } else if (inputValue.length > 0 && typeof vm.runtime.writeCinderConsole === 'function') {
            vm.runtime.writeCinderConsole(`> ${inputValue}\n`);
            setInputValue('');
        }
    };

    return (
        <div
            className={classNames(styles.console, {
                [styles.docked]: docked
            })}
        >
            <div className={styles.title}>
                <span>
                    {docked ? (
                        <FormattedMessage
                            defaultMessage=">_ Console log"
                            description="Header for the docked Cinder output console"
                            id="cinder.console.dockedHeader"
                        />
                    ) : (
                        <FormattedMessage
                            defaultMessage=">_ Standard console mode"
                            description="Header for the Cinder output console"
                            id="cinder.console.header"
                        />
                    )}
                </span>
                <button
                    className={styles.clearButton}
                    type="button"
                    onClick={handleClear}
                >
                    <FormattedMessage
                        defaultMessage="Clear"
                        description="Button to clear the Cinder output console"
                        id="cinder.console.clear"
                    />
                </button>
            </div>
            <pre
                aria-live="polite"
                className={styles.output}
                ref={outputRef}
            >
                {output}
            </pre>
            <form
                className={styles.inputRow}
                onSubmit={handleInputSubmit}
            >
                <span className={styles.prompt}>
                    {pendingInput ? `${pendingInput.label} >` : '>'}
                </span>
                <input
                    className={styles.input}
                    placeholder={pendingInput ? 'Enter input...' : 'stdin'}
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={e => setInputValue(e.target.value)}
                />
            </form>
        </div>
    );
};

CinderConsole.propTypes = {
    docked: PropTypes.bool,
    vm: PropTypes.object.isRequired
};

CinderConsole.defaultProps = {
    docked: false
};

export default CinderConsole;
