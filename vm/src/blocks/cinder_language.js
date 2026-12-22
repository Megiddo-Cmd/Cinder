// The Cinder editor's blocks are compiled by the C build path. The legacy
// Scratch runtime has no implementation for them.
const opcodes = new Set([
    'c_import', 'c_include', 'c_include_local', 'c_define', 'c_define_macro', 'c_ifdef', 'c_ifndef', 'c_pragma_once', 'c_undef',
    'c_printf', 'c_scanf', 'c_puts', 'c_gets',
    'c_var', 'c_assign', 'c_array', 'c_element', 'c_pointer', 'c_address', 'c_deref', 'c_struct', 'c_struct_var',
    'c_member', 'c_pointer_member', 'c_if', 'c_if_else', 'c_switch', 'c_case', 'c_default',
    'c_for', 'c_for_init', 'c_while', 'c_do_while', 'c_break', 'c_continue',
    'c_arithmetic', 'c_compare', 'c_logic', 'c_not', 'c_cast', 'c_sizeof',
    'c_main', 'c_function', 'c_call', 'c_call_value', 'c_return',
    'c_header_token', 'c_pow', 'c_sqrt', 'c_strlen', 'c_strcpy', 'c_escape_sequence', 'c_malloc', 'c_free', 'c_fopen', 'c_fclose'
]);

class CinderLanguageBlocks {
    getPrimitives () {
        return Object.fromEntries(Array.from(opcodes, opcode => [opcode, this.placeholder]));
    }

    placeholder () {
        return 0;
    }
}

module.exports = CinderLanguageBlocks;
module.exports.opcodes = opcodes;
