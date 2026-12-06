import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Lang } from '../i18n/translations';

export interface ProjectDocEntry {
  readonly id: string;
  readonly filename: string;
  readonly code: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleEn: string;
  readonly subtitleVi: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    filename: 'docs/01-project-overview.md',
    code: '01',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    subtitleEn: 'Domain Problem, Surface Code Parity & Living World Actors',
    subtitleVi: 'Bài Toán Lượng Tử, Song Sinh Tất Định & Thế Giới 3D',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    filename: 'docs/02-user-guide.md',
    code: '02',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    subtitleEn: '3D Stage, 4-Phase Choreography, [[25,1,5]] MWPM & Workbench',
    subtitleVi: 'Điều Khiển 3D, Chuỗi 4 Pha, Giải Mã [[25,1,5]] & Bàn Kỹ Thuật',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    filename: 'docs/03-tech-architecture.md',
    code: '03',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Architecture',
    subtitleEn: 'FastAPI + React 18 WebGL2, 60 FPS SwiftShader & OWASP CSP',
    subtitleVi: 'Stack Thực Tế, Động Cơ Vật Lý, 60 FPS WebGL2 & Bảo Mật CSP',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    filename: 'docs/04-engineering-skills.md',
    code: '04',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills',
    subtitleEn: 'Solution Architect & Master Full-Stack / Graphics Competency Matrix',
    subtitleVi: 'Ma Trận Năng Lực Kiến Trúc, Thuật Toán, Đồ Họa 3D & CI/CD',
    content: skillsDoc,
  },
] as const;

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3; readonly text: string; readonly anchor: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'hr' }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'ul'; readonly items: readonly { readonly text: string; readonly nested: boolean }[] }
  | { readonly type: 'ol'; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] };

function slugifyHeading(raw: string, index: number): string {
  const cleaned = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `doc-sec-${index}-${cleaned || 'section'}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === '') {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      blocks.push({
        type: 'heading',
        level,
        text,
        anchor: slugifyHeading(text, headingCounter),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines.filter((l) => l.length > 0) });
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list (supports 2-space nested bullets)
    if (/^(\s*)[-*]\s+/.test(rawLine)) {
      const items: Array<{ text: string; nested: boolean }> = [];
      while (i < lines.length && /^(\s*)[-*]\s+/.test(lines[i])) {
        const match = /^(\s*)[-*]\s+(.+)$/.exec(lines[i]);
        if (match) {
          items.push({
            nested: match[1].length >= 2,
            text: match[2].trim(),
          });
        }
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        const match = /^\d+\.\s+(.+)$/.exec(t);
        if (match) {
          items.push(match[1].trim());
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(lines[i]) && items.length > 0) {
          // Attach indented sub-bullet cleanly to previous ordered item text
          items[items.length - 1] = `${items[items.length - 1]} — ${lines[i].trim().replace(/^[-*]\s+/, '')}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join contiguous plain text lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === '' ||
        curTrim.startsWith('```') ||
        curTrim.startsWith('>') ||
        /^(#{1,3})\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^(\s*)[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(curTrim) ||
        (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

const INLINE_TOKEN_RE =
  /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;

function renderInlineNodes(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={key} className="docs-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} className="docs-strong">
          {renderInlineNodes(part.slice(2, -2), `${key}-b`)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
      if (linkMatch) {
        return (
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="docs-link"
          >
            {linkMatch[1]}
          </a>
        );
      }
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export interface ProjectDocsDrawerProps {
  open?: boolean;
  onClose?: () => void;
  lang?: Lang;
  showLauncher?: boolean;
}

const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  open,
  onClose,
  lang = 'en',
  showLauncher = false,
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(false);
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const articleRef = useRef<HTMLDivElement | null>(null);

  const isControlled = typeof open === 'boolean';
  const isOpen = isControlled ? open : internalOpen;

  const handleClose = useCallback(() => {
    if (isControlled) {
      onClose?.();
    } else {
      setInternalOpen(false);
    }
  }, [isControlled, onClose]);

  const handleOpen = useCallback(() => {
    if (!isControlled) {
      setInternalOpen(true);
    }
  }, [isControlled]);

  // Pause background WebGL at 0% GPU while reading documentation
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, [isOpen]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  // Scroll reader article back to top when switching doc tabs
  useEffect(() => {
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTabIdx]);

  const activeDoc = PROJECT_DOCS[activeTabIdx] ?? PROJECT_DOCS[0];
  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);
  const sectionHeadings = useMemo(
    () => blocks.filter((b): b is Extract<MarkdownBlock, { type: 'heading' }> => b.type === 'heading' && b.level === 2),
    [blocks],
  );

  const handleCopyMarkdown = useCallback(async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(activeDoc.content);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }, [activeDoc.content]);

  const handleJumpSection = useCallback((anchor: string) => {
    const container = articleRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-doc-anchor="${anchor}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const isVi = lang === 'vi';

  return (
    <>
      {showLauncher && (
        <button
          type="button"
          className={`docs-launcher-btn ${isOpen ? 'active' : ''}`}
          data-testid="project-docs-launcher"
          onClick={handleOpen}
          aria-expanded={isOpen}
        >
          {isVi ? 'Tài Liệu Dự Án' : 'Docs & Tech'}
        </button>
      )}

      {isOpen && (
        <div
          className="docs-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <section
            className="docs-drawer"
            data-testid="project-docs-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={isVi ? 'Tài Liệu Kỹ Thuật Dự Án' : 'Project Engineering Documentation'}
          >
            {/* Top Drawer Header */}
            <header className="docs-header">
              <div className="docs-header-title-wrap">
                <div className="docs-header-eyebrow">
                  <span className="pill pill-gold">ENGINEERING DOSSIER</span>
                  <span className="pill pill-cyan">{activeDoc.filename}</span>
                  <span className="pill pill-emerald">WEBGL PAUSED (0% GPU)</span>
                </div>
                <h2 className="docs-header-title">
                  {isVi
                    ? 'Quanta QEC Surface v4.0 — Hồ Sơ Kỹ Thuật & Kiến Trúc'
                    : 'Quanta QEC Surface v4.0 — Engineering Dossier & Architecture'}
                </h2>
              </div>

              <div className="docs-header-actions">
                <button
                  type="button"
                  className={`docs-action-btn ${copied ? 'copied' : ''}`}
                  onClick={handleCopyMarkdown}
                >
                  {copied
                    ? isVi
                      ? 'Đã Sao Chép .md'
                      : 'Copied .md'
                    : isVi
                      ? 'Sao Chép Markdown'
                      : 'Copy Markdown'}
                </button>
                <button
                  type="button"
                  className="docs-close-btn"
                  data-testid="project-docs-close"
                  onClick={handleClose}
                  aria-label={isVi ? 'Đóng tài liệu' : 'Close documentation'}
                >
                  {isVi ? 'Đóng (ESC)' : 'Close (ESC)'}
                </button>
              </div>
            </header>

            {/* 4 Standalone Document Tabs */}
            <nav className="docs-tabs" role="tablist" aria-label="Documentation chapters">
              {PROJECT_DOCS.map((doc, idx) => {
                const isActive = idx === activeTabIdx;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`project-docs-tab-${idx}`}
                    className={`docs-tab-btn ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveTabIdx(idx)}
                  >
                    <span className="docs-tab-main">
                      {isVi ? doc.tabLabelVi : doc.tabLabelEn}
                    </span>
                    <span className="docs-tab-sub">
                      {isVi ? doc.subtitleVi : doc.subtitleEn}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Quick Section Jump Bar */}
            {sectionHeadings.length > 0 && (
              <div className="docs-jump-bar" aria-label="Section quick jump">
                <span className="docs-jump-label">
                  {isVi ? 'MỤC NHANH:' : 'JUMP TO:'}
                </span>
                <div className="docs-jump-list">
                  {sectionHeadings.map((sec) => (
                    <button
                      key={sec.anchor}
                      type="button"
                      className="docs-jump-chip"
                      onClick={() => handleJumpSection(sec.anchor)}
                    >
                      {sec.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pure React JSX Markdown Content Pane */}
            <div ref={articleRef} className="docs-article-scroll">
              <article className="docs-markdown">
                {blocks.map((block, bIdx) => {
                  const bKey = `${activeDoc.id}-b-${bIdx}`;
                  if (block.type === 'heading') {
                    if (block.level === 1) {
                      return (
                        <h1 key={bKey} data-doc-anchor={block.anchor} className="docs-h1">
                          {renderInlineNodes(block.text, bKey)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2 key={bKey} data-doc-anchor={block.anchor} className="docs-h2">
                          {renderInlineNodes(block.text, bKey)}
                        </h2>
                      );
                    }
                    return (
                      <h3 key={bKey} data-doc-anchor={block.anchor} className="docs-h3">
                        {renderInlineNodes(block.text, bKey)}
                      </h3>
                    );
                  }

                  if (block.type === 'hr') {
                    return <hr key={bKey} className="docs-hr" />;
                  }

                  if (block.type === 'blockquote') {
                    return (
                      <blockquote key={bKey} className="docs-blockquote">
                        {block.lines.map((line, lIdx) => (
                          <p key={`${bKey}-q-${lIdx}`}>{renderInlineNodes(line, `${bKey}-q-${lIdx}`)}</p>
                        ))}
                      </blockquote>
                    );
                  }

                  if (block.type === 'code') {
                    return (
                      <div key={bKey} className="docs-code-block">
                        {block.lang && <div className="docs-code-lang">{block.lang}</div>}
                        <pre className="docs-pre">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );
                  }

                  if (block.type === 'ul') {
                    return (
                      <ul key={bKey} className="docs-ul">
                        {block.items.map((item, iIdx) => (
                          <li
                            key={`${bKey}-li-${iIdx}`}
                            className={item.nested ? 'docs-li-nested' : 'docs-li'}
                          >
                            {renderInlineNodes(item.text, `${bKey}-li-${iIdx}`)}
                          </li>
                        ))}
                      </ul>
                    );
                  }

                  if (block.type === 'ol') {
                    return (
                      <ol key={bKey} className="docs-ol">
                        {block.items.map((item, iIdx) => (
                          <li key={`${bKey}-oli-${iIdx}`} className="docs-li">
                            {renderInlineNodes(item, `${bKey}-oli-${iIdx}`)}
                          </li>
                        ))}
                      </ol>
                    );
                  }

                  if (block.type === 'table') {
                    return (
                      <div key={bKey} className="docs-table-wrap">
                        <table className="docs-table">
                          <thead>
                            <tr>
                              {block.headers.map((h, hIdx) => (
                                <th key={`${bKey}-th-${hIdx}`}>
                                  {renderInlineNodes(h, `${bKey}-th-${hIdx}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((row, rIdx) => (
                              <tr key={`${bKey}-tr-${rIdx}`}>
                                {row.map((cell, cIdx) => (
                                  <td key={`${bKey}-td-${rIdx}-${cIdx}`}>
                                    {renderInlineNodes(cell, `${bKey}-td-${rIdx}-${cIdx}`)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  return (
                    <p key={bKey} className="docs-p">
                      {renderInlineNodes(block.text, bKey)}
                    </p>
                  );
                })}
              </article>
            </div>
          </section>
        </div>
      )}
    </>
  );
};

export default ProjectDocsDrawer;
