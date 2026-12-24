import { describe, expect, it } from 'vitest';
import {
  cleanCode,
  stripLineNumbers,
  stripPrompts,
} from '../src/shared/cleaner';

describe('stripLineNumbers (CLEAN-1)', () => {
  it('strips gutter line numbers when the majority of lines have them', () => {
    const input = '1 function foo() {\n2 return 1;\n3 }\n';
    expect(stripLineNumbers(input)).toBe('function foo() {\nreturn 1;\n}\n');
  });

  it('strips them when some of the numbered lines are empty', () => {
    const code = ['import time', '', 'def wait(s):', '    time.sleep(s)', '', '', 'wait(1)', '', 'print("a")', '', '', 'print("b")'];
    for (const gutter of ['  ', ': ']) expect(stripLineNumbers(code.map((line, i) => `${i + 1}${gutter}${line}`).join('\n'))).toBe(code.join('\n'));
    // Pages often drop the spaces after a number that stands alone.
    expect(stripLineNumbers(code.map((line, i) => `${i + 1}  ${line}`.trimEnd()).join('\n'))).toBe(code.join('\n'));
  });

  it('leaves a plain column of numbers alone', () => {
    expect(stripLineNumbers('1\n2\n3\n4\n5')).toBe('1\n2\n3\n4\n5');
    expect(stripLineNumbers('10\n11\n12\n13 total')).toBe('10\n11\n12\n13 total');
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
