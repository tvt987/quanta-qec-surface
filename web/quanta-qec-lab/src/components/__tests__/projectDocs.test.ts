import { describe, expect, it } from 'vitest';
import overviewDoc from '../../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../../docs/02-user-guide.md?raw';
import techArchDoc from '../../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../../docs/04-engineering-skills.md?raw';
import { PROJECT_DOCS, parseMarkdownBlocks } from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed|style|svg)\b|javascript\s*:|on(error|load|click)\s*=/i;

describe('Quanta QEC Surface 4-file Engineering Documentation Dossier', () => {
  const rawDocs = [
    { name: '01-project-overview.md', content: overviewDoc },
    { name: '02-user-guide.md', content: userGuideDoc },
    { name: '03-tech-architecture.md', content: techArchDoc },
    { name: '04-engineering-skills.md', content: skillsDoc },
  ] as const;

  it('registers all 4 standalone markdown docs matching direct ?raw imports', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    rawDocs.forEach((doc, idx) => {
      expect(PROJECT_DOCS[idx].filename).toBe(`docs/${doc.name}`);
      expect(PROJECT_DOCS[idx].content).toBe(doc.content);
      expect(doc.content.trim().length).toBeGreaterThan(1500);
    });
  });

  it('contains structured headings, tables, and zero emojis, dingbats, or HTML injection tags', () => {
    for (const doc of rawDocs) {
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.content), `Emoji found in ${doc.name}`).toBe(false);
      expect(FORBIDDEN_HTML_INJECTION_RE.test(doc.content), `HTML tag found in ${doc.name}`).toBe(false);

      const blocks = parseMarkdownBlocks(doc.content);
      const h1s = blocks.filter((b) => b.type === 'heading' && b.level === 1);
      const h2s = blocks.filter((b) => b.type === 'heading' && b.level === 2);
      const tables = blocks.filter((b) => b.type === 'table');

      expect(h1s.length, `Missing H1 in ${doc.name}`).toBe(1);
      expect(h2s.length, `Insufficient H2 sections in ${doc.name}`).toBeGreaterThanOrEqual(4);
      expect(tables.length, `Expected at least 1 structured table in ${doc.name}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('grounds all 4 docs in real Quanta QEC Surface architecture and non-human Cryogenic Hardware workflows', () => {
    // 01 Overview
    expect(overviewDoc).toContain('[[25, 1, 5]]');
    expect(overviewDoc).toContain('cryo-microwave-probe-arm');
    expect(overviewDoc).toContain('qec-flux-stabilizer-ring');
    expect(overviewDoc).toContain('Mulberry32');
    expect(overviewDoc).not.toMatch(/Chief Quantum Physicist/i);

    // 02 User Guide
    expect(userGuideDoc).toContain('Cryo Microwave Probe');
    expect(userGuideDoc).toContain('Dilution Stages');
    expect(userGuideDoc).toContain('Cryo RF Probe');
    expect(userGuideDoc).toContain('QEC Emitter');
    expect(userGuideDoc).toContain('15 mK Chandelier');
    expect(userGuideDoc).toContain('[[25, 1, 5]]');
    expect(userGuideDoc).toContain('Willow Lambda');
    expect(userGuideDoc).not.toMatch(/Chief Quantum Physicist/i);

    // 03 Tech Architecture
    expect(techArchDoc).toContain('react ^18.3.1');
    expect(techArchDoc).toContain('three ^0.170.0');
    expect(techArchDoc).toContain('fastapi');
    expect(techArchDoc).toContain('SwiftShader');
    expect(techArchDoc).toContain('0 PointLight');
    expect(techArchDoc).toContain('Content-Security-Policy');
    expect(techArchDoc).toContain('tvt:pause-bg-webgl');

    // 04 Engineering Skills
    expect(skillsDoc).toContain('Bitmask Dynamic Programming');
    expect(skillsDoc).toContain('QuantumCryoShimmerGLSL');
    expect(skillsDoc).toContain('fenceSync');
    expect(skillsDoc).toContain('OpenAPI 3.1.0');
  });

  it('parses fenced code blocks, tables, lists, and blockquotes cleanly in pure data form', () => {
    const archBlocks = parseMarkdownBlocks(techArchDoc);
    expect(archBlocks.some((b) => b.type === 'code')).toBe(true);
    expect(archBlocks.some((b) => b.type === 'table')).toBe(true);
    expect(archBlocks.some((b) => b.type === 'blockquote')).toBe(true);
    expect(archBlocks.some((b) => b.type === 'ol' || b.type === 'ul')).toBe(true);
  });
});
