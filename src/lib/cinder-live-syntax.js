import {generateCSourceFromVM} from './cinder-c-generator';
import {compileCToWasm, hasCinderBlocks} from './cinder-wasm-compiler';

const SYNTAX_DIAGNOSTIC = /(?:Expected .+, got |Unexpected (?:token|end of expression)|Could not find int main\(void\))/;
const IMPORT_DIAGNOSTIC = /^(?:Invalid import\/include specifier|Invalid Swift module name):/;

// The WASM parser intentionally supports only a subset of C. Only surface
// diagnostics that positively identify malformed generated syntax; missing
// headers, unsupported symbols, and parser/runtime limitations are ignored.
export const getCinderLiveSyntaxDiagnostic = vm => {
    if (!hasCinderBlocks(vm)) return null;
    const runtime = vm && vm.runtime;
    if (runtime && runtime.cinderCustomHeaders && runtime.cinderCustomHeaders.length) return null;
    try {
        const source = generateCSourceFromVM(vm, {wasm: true});
        compileCToWasm(source, (runtime && runtime.cinderMemFS) || {});
        return null;
    } catch (error) {
        const message = error && error.message ? error.message : String(error);
        if (SYNTAX_DIAGNOSTIC.test(message) || IMPORT_DIAGNOSTIC.test(message)) return message;
        return null;
    }
};
