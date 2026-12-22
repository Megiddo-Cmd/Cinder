// Directives are collected by the Cinder build process. They have no runtime action.
class CinderPreprocessorBlocks {
    getPrimitives () {
        return {
            c_import: this.directive,
            c_include: this.directive,
            c_include_local: this.directive,
            c_define: this.directive,
            c_define_macro: this.directive,
            c_ifdef: this.directive,
            c_pragma_once: this.directive,
            c_undef: this.directive
        };
    }

    directive () {}
}

module.exports = CinderPreprocessorBlocks;
