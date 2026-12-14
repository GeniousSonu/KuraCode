import { describe, expect, it } from 'vitest';
import {
  cleanCode,
  detectLanguage,
  stripLineNumbers,
  stripPrompts,
} from '../src/shared/cleaner';

describe('stripLineNumbers (CLEAN-1)', () => {
  it('strips gutter line numbers when the majority of lines have them', () => {
    const input = '1 function foo() {\n2 return 1;\n3 }\n';
    expect(stripLineNumbers(input)).toBe('function foo() {\nreturn 1;\n}\n');
  });

  it('leaves code untouched when most lines have no gutters', () => {
    const input = 'const x = 1;\nreturn x;\n';
    expect(stripLineNumbers(input)).toBe(input);
  });
});

describe('stripPrompts (CLEAN-2)', () => {
  it('removes a $ shell prompt', () => {
    expect(stripPrompts('$ npm install')).toBe('npm install');
  });

  it('removes a Windows PowerShell prompt', () => {
    expect(stripPrompts('PS C:\\Users\\me> dir')).toBe('dir');
  });
});

describe('cleanCode', () => {
  it('normalizes CRLF, strips prompts and trailing blank lines', () => {
    const raw = '  function a() {\r\n    return 1;\r\n  }\r\n\r\n\r\n';
    expect(cleanCode(raw)).toBe('  function a() {\n    return 1;\n  }');
  });

  it('keeps prompts when keepPrompts is requested', () => {
    expect(cleanCode('$ echo hi', { keepPrompts: true })).toBe('$ echo hi');
  });
});

describe('detectLanguage (CLEAN-4)', () => {
  it('falls back to the default language with no hints', () => {
    expect(detectLanguage(null, 'some plain text')).toBe('text');
  });

  it('detects python from a text hint', () => {
    expect(detectLanguage(null, 'python example')).toBe('python');
  });

  it('detects typescript from a text hint', () => {
    expect(detectLanguage(null, 'Use typescript here')).toBe('typescript');
  });
});

describe('cleaning never rewrites ordinary code', () => {
  it('keeps Python, shell and YAML comments', () => {
    const py = '# load data\nimport json\n# parse\nx = json.loads(s)';
    expect(cleanCode(py)).toBe(py);
    const yaml = '# CI config\non: push\n# jobs\njobs: {}';
    expect(cleanCode(yaml)).toBe(yaml);
  });

  it('keeps Markdown quotes and LaTeX comments outside a terminal session', () => {
    expect(stripPrompts('> quoted line\n> another')).toBe('> quoted line\n> another');
    expect(stripPrompts('% a comment\n\\section{Intro}')).toBe('% a comment\n\\section{Intro}');
  });

  it('strips continuation prompts inside a terminal session', () => {
    expect(stripPrompts('$ cat <<EOF\n> hello\n> EOF')).toBe('cat <<EOF\nhello\nEOF');
  });

  it('keeps leading numbers that are data, not a gutter', () => {
    expect(stripLineNumbers('1 2 3\n4 5 6\n7 8 9')).toBe('1 2 3\n4 5 6\n7 8 9');
    expect(stripLineNumbers('404 Not Found\n500 Server Error')).toBe('404 Not Found\n500 Server Error');
  });
});

describe('detectLanguage content heuristics', () => {
  it('does not mistake JS control flow for CSS', () => {
    expect(detectLanguage(null, 'try {\n  run();\n} catch (e) {\n  console.error(e);\n}')).not.toBe('css');
  });

  it('does not mistake jQuery for PHP', () => {
    expect(detectLanguage(null, 'const $el = $(".item");\n$el.addClass("on");')).not.toBe('php');
  });

  it('still recognises real CSS and PHP', () => {
    expect(detectLanguage(null, '.card {\n  color: red;\n  padding: 4px;\n}')).toBe('css');
    expect(detectLanguage(null, '<?php\necho $this->name;')).toBe('php');
  });
});
