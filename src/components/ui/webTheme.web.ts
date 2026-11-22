/**
 * Loads the web-only half of the theme stylesheet.
 *
 * `web-theme.css` holds the `:root.dark` / `:root.light` rules the web toggle
 * keys off (see `apply` in `./theme`). They can't sit in `global.css`: that file
 * is also compiled for native, and react-native-css (3.1+) rejects
 * class-qualified `:root` selectors there outright — the whole bundle fails, not
 * just the rule. Metro resolves this `.web.ts` sibling only for web, so native
 * never sees the file.
 */
import '../../../web-theme.css';
