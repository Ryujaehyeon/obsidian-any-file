import type { StreamParser } from "@codemirror/language";

/** Small stream parsers for formats @codemirror/legacy-modes does not cover. */

export const makefile: StreamParser<{ recipe: boolean }> = {
	name: "makefile",
	startState: () => ({ recipe: false }),
	token(stream, state) {
		if (stream.sol()) {
			state.recipe = stream.peek() === "\t";
			if (!state.recipe) {
				if (
					stream.match(
						/^\s*(ifeq|ifneq|ifdef|ifndef|else|endif|include|-include|define|endef|export|override)\b/,
					)
				)
					return "keyword";
				if (stream.match(/^\.[A-Z_]+(?=\s*:)/)) return "keyword";
				if (stream.match(/^[^\s:#=]+(?=\s*::?(?!=))/)) return "def";
				if (stream.match(/^[\w.-]+(?=\s*(\?|\+|:{1,2})?=)/)) return "propertyName";
			}
		}
		if (stream.peek() === "#") {
			stream.skipToEnd();
			return "comment";
		}
		if (stream.match(/^\$\([^)]*\)|^\$\{[^}]*\}|^\$[@<^?*%+]/)) return "variableName.special";
		if (stream.match(/^"(?:[^"\\]|\\.)*"|^'[^']*'/)) return "string";
		if (stream.match(/^(\?|\+|:{1,2})?=/)) return "operator";
		if (!state.recipe && stream.match(/^:/)) return "operator";
		stream.next();
		return null;
	},
};

export const batch: StreamParser<null> = {
	name: "batch",
	startState: () => null,
	token(stream) {
		if (stream.sol() && stream.match(/^\s*(@?rem\b|::)/i)) {
			stream.skipToEnd();
			return "comment";
		}
		if (stream.sol() && stream.match(/^\s*:\w+/)) return "def";
		if (stream.match(/^%~?\w*%?|^!\w+!/)) return "variableName.special";
		if (stream.match(/^"[^"]*"?/)) return "string";
		if (
			stream.match(
				/^@?(echo|set|setlocal|endlocal|if|else|for|in|do|goto|call|exit|not|exist|defined|errorlevel|shift|pause|cd|pushd|popd|start|copy|del|mkdir|md|rmdir|rd|move|type|cls)\b/i,
			)
		)
			return "keyword";
		if (stream.match(/^\d+/)) return "number";
		stream.next();
		return null;
	},
};

export const gettext: StreamParser<null> = {
	name: "gettext",
	startState: () => null,
	token(stream) {
		if (stream.sol() && stream.peek() === "#") {
			stream.skipToEnd();
			return "comment";
		}
		if (stream.match(/^(msgctxt|msgid_plural|msgid|msgstr)(\[\d+\])?/)) return "keyword";
		if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return "string";
		stream.next();
		return null;
	},
};
