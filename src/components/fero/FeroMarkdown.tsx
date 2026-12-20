import React from 'react';

interface FeroMarkdownProps {
  content: string;
  isLight?: boolean;
  isStreaming?: boolean;
}

function renderInline(text: string, isLight?: boolean): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  // Matches **bold**, `code`, or *italic*
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong
          key={`b-${keyIdx++}`}
          className={`font-semibold ${isLight ? 'text-neutral-950' : 'text-white'}`}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[0.86em] ${
            isLight
              ? 'bg-neutral-200/80 text-neutral-900'
              : 'bg-white/[0.08] text-slate-100'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      tokens.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export const FeroMarkdown: React.FC<FeroMarkdownProps> = ({
  content,
  isLight = false,
  isStreaming = false
}) => {
  const normalized = (content || '').replace(/\r\n/g, '\n');
  if (!normalized && !isStreaming) return null;

  const lines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <pre
          key={`pre-${blocks.length}`}
          className={`p-3.5 rounded-xl overflow-x-auto text-xs font-mono leading-relaxed border ${
            isLight
              ? 'bg-neutral-100 border-neutral-200 text-neutral-900'
              : 'bg-black/45 border-white/10 text-slate-200'
          }`}
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Horizontal divider
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push(
        <hr
          key={`hr-${blocks.length}`}
          className={isLight ? 'border-neutral-200 my-1' : 'border-white/[0.08] my-1'}
        />
      );
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? `text-base sm:text-lg font-bold tracking-tight ${isLight ? 'text-neutral-950' : 'text-white'}`
          : level === 2
          ? `text-[15px] sm:text-base font-semibold tracking-tight ${isLight ? 'text-neutral-950' : 'text-white'}`
          : `text-sm font-semibold ${isLight ? 'text-neutral-900' : 'text-slate-100'}`;
      blocks.push(
        <h3 key={`h-${blocks.length}`} className={`${cls} pt-1`}>
          {renderInline(text, isLight)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${blocks.length}`}
          className={`px-3.5 py-2.5 rounded-xl border text-sm leading-relaxed ${
            isLight
              ? 'bg-neutral-100/80 border-neutral-200 text-neutral-700'
              : 'bg-white/[0.03] border-white/[0.08] text-slate-300'
          }`}
        >
          {renderInline(quoteLines.join(' '), isLight)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="space-y-1.5 pl-4 list-disc marker:opacity-60">
          {listItems.map((itemText, idx) => (
            <li key={idx} className="leading-[1.65]">
              {renderInline(itemText, isLight)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const listItems: { num: string; text: string }[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^(\d+)\.\s+(.+)$/);
        if (!m) break;
        listItems.push({ num: m[1], text: m[2] });
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="space-y-2">
          {listItems.map((entry, idx) => (
            <li key={idx} className="flex items-start gap-2.5 leading-[1.65]">
              <span
                className={`font-mono text-xs font-semibold tabular-nums shrink-0 mt-1 ${
                  isLight ? 'text-neutral-500' : 'text-slate-400'
                }`}
              >
                {entry.num}.
              </span>
              <span className="min-w-0 flex-1">{renderInline(entry.text, isLight)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (combine consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const candidate = lines[i].trim();
      if (
        !candidate ||
        candidate.startsWith('```') ||
        candidate.startsWith('>') ||
        /^#{1,3}\s+/.test(candidate) ||
        /^[-*•]\s+/.test(candidate) ||
        /^\d+\.\s+/.test(candidate) ||
        /^(-{3,}|\*{3,})$/.test(candidate)
      ) {
        break;
      }
      paraLines.push(candidate);
      i += 1;
    }

    const paraText = paraLines.join(' ');
    const isLast = i >= lines.length;
    blocks.push(
      <p key={`p-${blocks.length}`} className="leading-[1.68]">
        {renderInline(paraText, isLight)}
        {isStreaming && isLast && (
          <span
            aria-hidden="true"
            className={`inline-block w-2 h-4 ml-1 align-middle animate-pulse rounded-[2px] ${
              isLight ? 'bg-neutral-800/80' : 'bg-white/85'
            }`}
          />
        )}
      </p>
    );
  }

  if (blocks.length === 0 && isStreaming) {
    return (
      <span
        aria-hidden="true"
        className={`inline-block w-2 h-4 align-middle animate-pulse rounded-[2px] ${
          isLight ? 'bg-neutral-800/80' : 'bg-white/85'
        }`}
      />
    );
  }

  return (
    <div
      className={`space-y-3 text-[14.5px] sm:text-[15px] break-words ${
        isLight ? 'text-neutral-800' : 'text-slate-100'
      }`}
    >
      {blocks}
    </div>
  );
};
