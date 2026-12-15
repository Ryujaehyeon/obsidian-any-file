import type { StreamParser, StringStream } from "@codemirror/language";

/** reStructuredText tokens for syntax highlighting in source mode. */
interface RstState {
	inLiteral: boolean;
	literalIndent: number;
}

export const rst: StreamParser<RstState> = {
	name: "rst",
	startState: () => ({ inLiteral: false, literalIndent: 0 }),
	token(stream: StringStream, state: RstState): string | null {
		if (stream.sol()) {
			// Indented block after "::" stays monospace until the indent ends.
			if (state.inLiteral) {
				if (stream.indentation() > 0 || stream.match(/^\s*$/, false)) {
					stream.skipToEnd();
					return "string";
				}
				state.inLiteral = false;
			}
			if (stream.match(/^([=\-`:'"~^_*+#<>])\1{2,}\s*$/)) return "heading";
			if (stream.match(/^\.\.\s+[\w:-]+::/)) return "keyword";
			if (stream.match(/^\.\.\s+(\[[^\]]+\]|_[^:]+:)/)) return "link";
			if (stream.match(/^\.\.(\s|$)/)) {
				stream.skipToEnd();
				return "comment";
			}
			if (stream.match(/^\s*:[\w -]+:(\s|$)/)) return "attribute";
			if (stream.match(/^\s*([-*+]|\d+\.|#\.)\s/)) return "keyword";
		}
		if (stream.match(/^``[^`]+``/)) return "string";
		if (stream.match(/^:[\w:-]+:`[^`]+`/)) return "variableName.special";
		if (stream.match(/^`[^`]+`_{1,2}/)) return "link";
		if (stream.match(/^`[^`]+`/)) return "string";
		if (stream.match(/^\*\*[^*]+\*\*/)) return "strong";
		if (stream.match(/^\*[^*\s][^*]*\*/)) return "emphasis";
		if (stream.match(/^https?:\/\/\S+/)) return "link";
		if (stream.match(/^\[[\w#*-]+\]_/)) return "link";
		if (stream.match(/^::\s*$/)) {
			state.inLiteral = true;
			return "meta";
		}
		stream.next();
		return null;
	},
};
