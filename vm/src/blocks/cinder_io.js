// Placeholder primitives until Cinder's C build and I/O runtime are connected.
class CinderIOBlocks {
    constructor (runtime) {
        this.runtime = runtime;
    }

    getPrimitives () {
        return {
            c_printf: this.printf,
            c_puts: this.puts,
            c_scanf: this.scanf
        };
    }

    scanf (args, util) {
        const rawTarget = String(args.TARGET || '').trim().replace(/^&/, '');
        if (!rawTarget || typeof prompt !== 'function') return;
        const input = prompt(`scanf (${args.FORMAT || '%d'}) -> ${rawTarget}`);
        if (input === null) return;
        const target = util && util.target;
        if (target && typeof target.lookupVariableByNameAndType === 'function') {
            const variable = target.lookupVariableByNameAndType(rawTarget, '');
            if (variable) {
                const fmt = String(args.FORMAT || '%d');
                variable.value = fmt.includes('%s') ? input : (Number(input) || 0);
            }
        }
    }

    printf (args) {
        let used = false;
        const text = String(args.FORMAT || '').replace(/%%|%[dfsc]/g, token => {
            if (token === '%%') return '%';
            if (used) return token;
            used = true;
            if (token === '%d') return String(Math.trunc(Number(args.VALUE) || 0));
            if (token === '%f') return (Number(args.VALUE) || 0).toFixed(6);
            if (token === '%c') return String(args.VALUE || '').charAt(0);
            return String(args.VALUE ?? '');
        });
        this.runtime.writeCinderConsole(text);
    }

    puts (args) {
        this.runtime.writeCinderConsole(`${args.TEXT ?? ''}\n`);
    }
}

module.exports = CinderIOBlocks;
